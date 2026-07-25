import { readFileSync } from 'fs';
import { Module, ValidationPipe } from '@nestjs/common';
import { APP_FILTER, APP_GUARD, APP_INTERCEPTOR, APP_PIPE } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { ThrottlerStorageRedisService } from '@nest-lab/throttler-storage-redis';
import type Redis from 'ioredis';
import { RedisModule, REDIS_CLIENT } from './redis/redis.module';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { ResponseInterceptor } from './common/interceptors/response.interceptor';
import { HttpExceptionFilter } from './common/filters/http-exception.filter';
import { toBool } from './config/env.util';
import { TypeOrmModule } from '@nestjs/typeorm';
import { UserModule } from './user/user.module';
import { User } from './user/entities/user.entity';
import { AuthModule } from './auth/auth.module';
import { CategoryModule } from './category/category.module';
import { Category } from './category/entities/category.entity';
import { ReviewModule } from './review/review.module';
import { Review } from './review/entities/review.entity';
import { Comment } from './review/entities/comment.entity';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { MailerModule } from '@nestjs-modules/mailer';
import { PugAdapter } from '@nestjs-modules/mailer/dist/adapters/pug.adapter';

/**
 * TLS for the database connection. Off by default so a local Docker Postgres
 * (no TLS) works untouched; when enabled the certificate is actually verified.
 * `DB_SSL_CA` points at a CA PEM for self-signed servers — a missing file
 * throws at bootstrap, which is the correct failure mode for a security
 * control.
 */
function buildDbSsl(
  configService: ConfigService,
): false | { rejectUnauthorized: true; ca?: string } {
  if (!toBool(configService.get('DB_SSL'), false)) {
    return false;
  }

  const caPath = configService.get<string>('DB_SSL_CA');
  return {
    rejectUnauthorized: true,
    ...(caPath ? { ca: readFileSync(caPath, 'utf8') } : {}),
  };
}

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
    }),
    RedisModule,
    // Baseline per-IP ceiling; per-route limits live on the controllers.
    // TTLs are milliseconds in throttler v6. Counters live in Redis when it is
    // configured, so limits hold across replicas; otherwise in memory, which
    // is per-process.
    ThrottlerModule.forRootAsync({
      inject: [REDIS_CLIENT],
      useFactory: (redis: Redis | null) => ({
        throttlers: [{ ttl: 60_000, limit: 60 }],
        ...(redis
          ? { storage: new ThrottlerStorageRedisService(redis) }
          : undefined),
      }),
    }),
    // nodemailer
    MailerModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (configService: ConfigService) => ({
        transport: {
          host: configService.get<string>('MAIL_HOST'),
          port: 587,
          secure: false, // true for 465, false for other ports
          auth: {
            user: configService.get<string>('MAIL_USER'),
            pass: configService.get<string>('MAIL_PASSWORD'),
          },
        },
        defaults: {
          from: configService.get<string>('MAIL_FROM'),
        },
        template: {
          dir: process.cwd() + '/src/templates/',
          adapter: new PugAdapter(),
          options: {
            strict: true,
          },
        },
      }),
    }),
    TypeOrmModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (configService: ConfigService) => ({
        type: 'postgres',
        host: configService.get<string>('DB_HOST'),
        port: configService.get<number>('DB_PORT'),
        username: configService.get<string>('DB_USER'),
        password: configService.get<string>('DB_PASSWORD'),
        database: configService.get<string>('DB_NAME'),
        // `configService.get<boolean>` casts, it does not parse — the string
        // 'false' is truthy. Parse instead, and default to the safe value.
        synchronize: toBool(configService.get('DB_SYNCHRONIZE'), false),
        logging: toBool(configService.get('DB_LOGGING'), false),
        ssl: buildDbSsl(configService),
        entities: [User, Category, Review, Comment],
        // Applied by `npm run migration:run`, never automatically on boot.
        migrations: [__dirname + '/migrations/*{.ts,.js}'],
        subscribers: [],
        // Ten retries is right for a server waiting on a database that is
        // still starting; it is wrong for a test run, where an unreachable
        // host should fail in seconds with the actual error rather than after
        // half a minute of retries.
        retryAttempts: Number(configService.get('DB_RETRY_ATTEMPTS') ?? 10),
      }),
    }),
    UserModule,
    AuthModule,
    CategoryModule,
    ReviewModule,
  ],
  controllers: [AppController],
  providers: [
    AppService,
    // Registered here rather than in `main.ts` so that an app built by
    // `Test.createTestingModule` behaves exactly like the running server.
    { provide: APP_PIPE, useValue: new ValidationPipe({ transform: true }) },
    { provide: APP_INTERCEPTOR, useClass: ResponseInterceptor },
    { provide: APP_FILTER, useClass: HttpExceptionFilter },
    { provide: APP_GUARD, useClass: ThrottlerGuard },
  ],
})
export class AppModule {}
