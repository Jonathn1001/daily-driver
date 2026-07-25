import {
  Global,
  Inject,
  Logger,
  Module,
  OnApplicationShutdown,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import Redis from 'ioredis';

export const REDIS_CLIENT = 'REDIS_CLIENT';

/**
 * Redis is optional. With `REDIS_URL` set, stores that need to survive a
 * restart or be shared across instances use it; without it, the client is
 * `null` and those stores fall back to process-local implementations, which
 * keeps local development and CI free of another service.
 */
@Global()
@Module({
  providers: [
    {
      provide: REDIS_CLIENT,
      inject: [ConfigService],
      useFactory: (configService: ConfigService): Redis | null => {
        const url = configService.get<string>('REDIS_URL');
        const logger = new Logger('RedisModule');

        if (!url) {
          logger.warn(
            'REDIS_URL is not set — OTP and rate-limit state stay in memory. ' +
              'Single instance only; both reset on restart.',
          );
          return null;
        }

        const client = new Redis(url, { lazyConnect: false });
        client.on('error', (error: Error) => {
          // Do not log the URL: it can carry credentials.
          logger.error(`Redis connection error: ${error.message}`);
        });
        return client;
      },
    },
  ],
  exports: [REDIS_CLIENT],
})
export class RedisModule implements OnApplicationShutdown {
  constructor(@Inject(REDIS_CLIENT) private readonly client: Redis | null) {}

  async onApplicationShutdown(): Promise<void> {
    await this.client?.quit();
  }
}
