import { Controller, Get, type INestApplication, Req, UseGuards } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import type { Request } from 'express';
import request from 'supertest';

import { AssistantRateLimitGuard } from '../modules/ai/presentation/http/assistant-rate-limit.guard';
import { APP_CONFIG } from '../platform/configuration/configuration.tokens';
import { configureApp } from './configure-app';

@Controller('probe')
class ProbeController {
  @Get('ip')
  ip(@Req() req: Request): { ip: string | undefined } {
    return { ip: req.ip };
  }

  @Get('limited')
  @UseGuards(AssistantRateLimitGuard)
  limited(): { ok: true } {
    return { ok: true };
  }
}

/**
 * Behind Railway's proxy every request reaches the API from the proxy's address: TRUST_PROXY
 * (SCRUM-57) makes Express take the client IP from X-Forwarded-For, which the assistant and
 * matching rate limit keys on. Real HTTP stack, no database.
 */
async function startApp(trustProxy?: number): Promise<INestApplication> {
  const moduleRef = await Test.createTestingModule({
    controllers: [ProbeController],
    providers: [
      AssistantRateLimitGuard,
      { provide: APP_CONFIG, useValue: { assistant: { rateLimitPerMinute: 1 } } },
    ],
  }).compile();
  const app = moduleRef.createNestApplication();
  configureApp(app, { trustProxy });
  await app.init();
  return app;
}

describe('TRUST_PROXY (SCRUM-57)', () => {
  let app: INestApplication;

  afterEach(async () => {
    await app.close();
  });

  describe('when not set (local development)', () => {
    beforeEach(async () => {
      app = await startApp();
    });

    it('ignores X-Forwarded-For, which any client could forge', async () => {
      const response = await request(app.getHttpServer())
        .get('/api/v1/probe/ip')
        .set('X-Forwarded-For', '203.0.113.7')
        .expect(200);

      expect(response.body).not.toEqual({ ip: '203.0.113.7' });
    });

    it('rate-limits by the connecting address, whatever X-Forwarded-For says', async () => {
      const server = app.getHttpServer();
      await request(server)
        .get('/api/v1/probe/limited')
        .set('X-Forwarded-For', '203.0.113.7')
        .expect(200);
      await request(server)
        .get('/api/v1/probe/limited')
        .set('X-Forwarded-For', '198.51.100.9')
        .expect(429);
    });
  });

  describe('when set to one hop (behind the Railway proxy)', () => {
    beforeEach(async () => {
      app = await startApp(1);
    });

    it('takes the client IP from X-Forwarded-For', async () => {
      const response = await request(app.getHttpServer())
        .get('/api/v1/probe/ip')
        .set('X-Forwarded-For', '203.0.113.7')
        .expect(200);

      expect(response.body).toEqual({ ip: '203.0.113.7' });
    });

    it('trusts only the last hop when the client sends its own X-Forwarded-For', async () => {
      const response = await request(app.getHttpServer())
        .get('/api/v1/probe/ip')
        .set('X-Forwarded-For', '10.0.0.1, 203.0.113.7')
        .expect(200);

      expect(response.body).toEqual({ ip: '203.0.113.7' });
    });

    it('falls back to the connecting address without X-Forwarded-For', async () => {
      const response = await request(app.getHttpServer()).get('/api/v1/probe/ip').expect(200);

      expect((response.body as { ip: string }).ip).toMatch(/127\.0\.0\.1|::1/);
    });

    it('rate-limits each client IP separately', async () => {
      const server = app.getHttpServer();
      await request(server)
        .get('/api/v1/probe/limited')
        .set('X-Forwarded-For', '203.0.113.7')
        .expect(200);
      await request(server)
        .get('/api/v1/probe/limited')
        .set('X-Forwarded-For', '203.0.113.7')
        .expect(429);
      await request(server)
        .get('/api/v1/probe/limited')
        .set('X-Forwarded-For', '198.51.100.9')
        .expect(200);
    });
  });
});
