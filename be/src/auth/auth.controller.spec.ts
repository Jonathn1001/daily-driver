import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, UnauthorizedException } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import * as request from 'supertest';
import { App } from 'supertest/types';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';

/**
 * Verifies the rate-limit wiring — the global guard plus the per-route
 * @Throttle overrides — without touching a database: AuthService is mocked and
 * only the controller layer is built.
 */
describe('AuthController rate limiting', () => {
  let app: INestApplication<App>;
  let authService: {
    login: jest.Mock;
    register: jest.Mock;
    sendRegistrationOtp: jest.Mock;
  };

  beforeEach(async () => {
    authService = {
      login: jest.fn().mockRejectedValue(new UnauthorizedException()),
      register: jest.fn().mockResolvedValue({}),
      sendRegistrationOtp: jest.fn().mockResolvedValue({ message: 'sent' }),
    };

    const module: TestingModule = await Test.createTestingModule({
      imports: [ThrottlerModule.forRoot([{ ttl: 60_000, limit: 60 }])],
      controllers: [AuthController],
      providers: [
        { provide: AuthService, useValue: authService },
        { provide: APP_GUARD, useClass: ThrottlerGuard },
      ],
    }).compile();

    app = module.createNestApplication();
    await app.init();
  });

  afterEach(async () => {
    await app.close();
  });

  it('allows five login attempts, then returns 429', async () => {
    const attempt = () =>
      request(app.getHttpServer())
        .post('/auth/login')
        .send({ username: 'owner', password: 'wrong-password' });

    for (let i = 0; i < 5; i++) {
      // Rejected by auth, not by the limiter.
      await expect(attempt().then((r) => r.status)).resolves.toBe(401);
    }

    await expect(attempt().then((r) => r.status)).resolves.toBe(429);
    expect(authService.login).toHaveBeenCalledTimes(5);
  });

  it('allows three send-otp calls, then returns 429', async () => {
    const attempt = () =>
      request(app.getHttpServer())
        .post('/auth/send-otp')
        .send({ email: 'owner@example.test' });

    for (let i = 0; i < 3; i++) {
      await expect(attempt().then((r) => r.status)).resolves.toBe(200);
    }

    await expect(attempt().then((r) => r.status)).resolves.toBe(429);
    expect(authService.sendRegistrationOtp).toHaveBeenCalledTimes(3);
  });

  it('applies a looser limit to register than to send-otp', async () => {
    const attempt = () =>
      request(app.getHttpServer())
        .post('/auth/register')
        .send({ email: 'owner@example.test', otp: '123456' });

    for (let i = 0; i < 10; i++) {
      await expect(attempt().then((r) => r.status)).resolves.toBe(201);
    }

    await expect(attempt().then((r) => r.status)).resolves.toBe(429);
  });
});
