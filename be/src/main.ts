import { NestFactory } from '@nestjs/core';
import { ConfigService } from '@nestjs/config';
import { AppModule } from './app.module';
import { toList } from './config/env.util';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  const configService = app.get(ConfigService);

  // The global pipe, interceptor, filter and throttler guard are registered as
  // APP_* providers in AppModule so that tests build the same app as prod.

  // `credentials: false` — the SPA sends the JWT in an Authorization header,
  // not a cookie. Default keeps the Vite dev server working with no .env entry.
  app.enableCors({
    origin: toList(configService.get('CORS_ORIGINS'), [
      'http://localhost:5173',
    ]),
    credentials: false,
  });

  await app.listen(process.env.PORT ?? 3000);
}
void bootstrap();
