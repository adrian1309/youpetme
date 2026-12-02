import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';

import { AppModule } from '../../app/app.module';
import { configureApp } from '../../app/configure-app';

const ENDPOINT = '/api/v1/health';

/**
 * Liveness probe for the hosting platform (SCRUM-57). Boots the whole application; the endpoint
 * never touches the database (Prisma connects lazily), so the URL below is never dialled.
 */
describe(`GET ${ENDPOINT}`, () => {
  let app: INestApplication;

  beforeAll(async () => {
    Object.assign(process.env, {
      DATABASE_URL: 'postgresql://unused:unused@localhost:1/unused',
      WEB_ORIGIN: 'http://localhost:5173',
      JWT_ACCESS_SECRET: 'test-access-secret-0123456789abcdef-test',
      JWT_REFRESH_SECRET: 'test-refresh-secret-0123456789abcdef-test',
      JWT_ACCESS_EXPIRATION: '15m',
      JWT_REFRESH_EXPIRATION: '7d',
      TERMS_VERSION: '2026-01',
      ASSISTANT_RATE_LIMIT_PER_MINUTE: '1',
    });
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    configureApp(app, { webOrigin: 'http://localhost:5173' });
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it('answers 200 with {"status":"ok"} and no cookie', async () => {
    const response = await request(app.getHttpServer()).get(ENDPOINT).expect(200);

    expect(response.body).toEqual({ status: 'ok' });
    expect(response.headers['set-cookie']).toBeUndefined();
  });

  it('is public and not rate-limited', async () => {
    for (let attempt = 0; attempt < 5; attempt += 1) {
      await request(app.getHttpServer()).get(ENDPOINT).expect(200);
    }
  });
});
