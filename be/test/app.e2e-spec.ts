import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import * as request from 'supertest';
import { App } from 'supertest/types';
import { AppModule } from './../src/app.module';

// Requires a reachable Postgres (see .env) — AppModule opens a real connection.
describe('AppController (e2e)', () => {
  let app: INestApplication<App>;

  beforeEach(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    await app.init();
  });

  afterEach(async () => {
    await app.close();
  });

  // ResponseInterceptor is an APP_INTERCEPTOR provider, so the test app wraps
  // responses exactly as the running server does.
  it('/ (GET) returns the standard envelope', () => {
    return request(app.getHttpServer()).get('/').expect(200).expect({
      statusCode: 200,
      status: 'success',
      message: 'Request successful',
      data: 'Hello World!',
    });
  });
});
