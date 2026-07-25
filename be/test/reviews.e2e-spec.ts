import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import * as request from 'supertest';
import { App } from 'supertest/types';
import { AppModule } from './../src/app.module';

/**
 * Exercises the read paths against a real database: the seeded categories, the
 * review feed with its filters, and the guard on the write path. Requires a
 * reachable Postgres with migrations applied — see CLAUDE.md.
 */
describe('Reviews (e2e)', () => {
  let app: INestApplication<App>;

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it('serves the seeded categories inside the envelope', async () => {
    const response = await request(app.getHttpServer())
      .get('/categories')
      .expect(200);

    expect(response.body).toMatchObject({
      statusCode: 200,
      status: 'success',
      message: 'Request successful',
    });
    expect(Array.isArray(response.body.data)).toBe(true);
    expect(response.body.data.length).toBeGreaterThan(0);
  });

  it('serves the review feed', async () => {
    const response = await request(app.getHttpServer())
      .get('/reviews')
      .expect(200);

    expect(Array.isArray(response.body.data)).toBe(true);
  });

  it('rejects an unparseable query parameter with a 400 envelope', async () => {
    const response = await request(app.getHttpServer())
      .get('/reviews?categoryId=not-a-number')
      .expect(400);

    expect(response.body).toMatchObject({
      statusCode: 400,
      status: 'error',
      data: null,
      path: '/reviews?categoryId=not-a-number',
    });
  });

  it('returns 404 for a review that does not exist', async () => {
    await request(app.getHttpServer()).get('/reviews/999999').expect(404);
  });

  it('refuses an unauthenticated write', async () => {
    await request(app.getHttpServer())
      .post('/reviews')
      .send({ title: 'nope', content: 'nope', rating: 5 })
      .expect(401);
  });
});
