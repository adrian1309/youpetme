import { loadAppConfig } from './app-config';

const validEnv = {
  DATABASE_URL: 'postgresql://user:pass@localhost:5432/db?schema=public',
  API_PORT: '3000',
  WEB_ORIGIN: 'http://localhost:5173',
  JWT_ACCESS_SECRET: 'a'.repeat(32),
  JWT_REFRESH_SECRET: 'b'.repeat(32),
  JWT_ACCESS_EXPIRATION: '15m',
  JWT_REFRESH_EXPIRATION: '7d',
  TERMS_VERSION: '2026-01',
  COOKIE_SECURE: 'false',
  COOKIE_SAMESITE: 'Strict',
};

describe('loadAppConfig', () => {
  it('maps the environment into typed configuration, converting durations to milliseconds', () => {
    expect(loadAppConfig(validEnv)).toEqual({
      databaseUrl: validEnv.DATABASE_URL,
      apiPort: 3000,
      webOrigin: 'http://localhost:5173',
      auth: {
        accessSecret: 'a'.repeat(32),
        refreshSecret: 'b'.repeat(32),
        accessTtlMs: 15 * 60 * 1000,
        refreshTtlMs: 7 * 24 * 60 * 60 * 1000,
        sessionMaxAgeMs: 30 * 24 * 60 * 60 * 1000,
      },
      termsVersion: '2026-01',
      refreshCookie: { secure: false, sameSite: 'Strict' },
      email: { delivery: 'console' },
      passwordReset: { ttlMs: 2 * 60 * 60 * 1000 },
      ai: { provider: 'fake' },
      assistant: { rateLimitPerMinute: 10 },
    });
  });

  it('takes the lifetimes from the environment instead of fixed values', () => {
    const config = loadAppConfig({
      ...validEnv,
      JWT_ACCESS_EXPIRATION: '5m',
      JWT_REFRESH_EXPIRATION: '1d',
    });

    expect(config.auth.accessTtlMs).toBe(5 * 60 * 1000);
    expect(config.auth.refreshTtlMs).toBe(24 * 60 * 60 * 1000);
  });

  it.each([
    'DATABASE_URL',
    'WEB_ORIGIN',
    'JWT_ACCESS_SECRET',
    'JWT_REFRESH_SECRET',
    'JWT_ACCESS_EXPIRATION',
    'JWT_REFRESH_EXPIRATION',
    'TERMS_VERSION',
  ])('fails at startup when %s is missing', (name) => {
    const env: Record<string, string | undefined> = { ...validEnv };
    delete env[name];

    expect(() => loadAppConfig(env)).toThrow(name);
  });

  it('rejects secrets shorter than 32 characters without echoing them', () => {
    const attempt = () => loadAppConfig({ ...validEnv, JWT_ACCESS_SECRET: 'too-short-secret' });

    expect(attempt).toThrow('JWT_ACCESS_SECRET');
    expect(attempt).not.toThrow('too-short-secret');
  });

  it('rejects an invalid expiration', () => {
    expect(() => loadAppConfig({ ...validEnv, JWT_REFRESH_EXPIRATION: 'soon' })).toThrow(
      'JWT_REFRESH_EXPIRATION',
    );
  });

  describe('SESSION_ABSOLUTE_EXPIRATION (SCRUM-54)', () => {
    const DAY = 24 * 60 * 60 * 1000;

    it('defaults the absolute session lifetime to 30 days', () => {
      expect(loadAppConfig(validEnv).auth.sessionMaxAgeMs).toBe(30 * DAY);
    });

    it('takes it from the environment', () => {
      const config = loadAppConfig({ ...validEnv, SESSION_ABSOLUTE_EXPIRATION: '14d' });

      expect(config.auth.sessionMaxAgeMs).toBe(14 * DAY);
    });

    it('rejects an invalid duration, naming the variable', () => {
      expect(() => loadAppConfig({ ...validEnv, SESSION_ABSOLUTE_EXPIRATION: 'a month' })).toThrow(
        'SESSION_ABSOLUTE_EXPIRATION',
      );
    });

    it('rejects a cap shorter than the refresh window, which would cancel it out', () => {
      expect(() =>
        loadAppConfig({
          ...validEnv,
          JWT_REFRESH_EXPIRATION: '7d',
          SESSION_ABSOLUTE_EXPIRATION: '6d',
        }),
      ).toThrow('SESSION_ABSOLUTE_EXPIRATION');
    });

    it('accepts a cap equal to the refresh window', () => {
      const config = loadAppConfig({
        ...validEnv,
        JWT_REFRESH_EXPIRATION: '7d',
        SESSION_ABSOLUTE_EXPIRATION: '7d',
      });

      expect(config.auth.sessionMaxAgeMs).toBe(7 * DAY);
    });
  });

  it('defaults the cookie to Secure + Strict when not configured', () => {
    const env: Record<string, string | undefined> = { ...validEnv };
    delete env.COOKIE_SECURE;
    delete env.COOKIE_SAMESITE;

    expect(loadAppConfig(env).refreshCookie).toEqual({ secure: true, sameSite: 'Strict' });
  });

  it('requires Secure when SameSite=None', () => {
    expect(() =>
      loadAppConfig({ ...validEnv, COOKIE_SAMESITE: 'None', COOKIE_SECURE: 'false' }),
    ).toThrow('COOKIE_SAMESITE');
    expect(
      loadAppConfig({ ...validEnv, COOKIE_SAMESITE: 'None', COOKIE_SECURE: 'true' }).refreshCookie,
    ).toEqual({ secure: true, sameSite: 'None' });
  });

  it('rejects an unknown SameSite value', () => {
    expect(() => loadAppConfig({ ...validEnv, COOKIE_SAMESITE: 'Whatever' })).toThrow(
      'COOKIE_SAMESITE',
    );
  });

  it('rejects using the same secret for access and refresh tokens', () => {
    const attempt = () =>
      loadAppConfig({ ...validEnv, JWT_REFRESH_SECRET: validEnv.JWT_ACCESS_SECRET });

    expect(attempt).toThrow('JWT_REFRESH_SECRET');
    expect(attempt).not.toThrow(validEnv.JWT_ACCESS_SECRET);
  });

  describe('email delivery and password reset (TS-IAM-004, ADR-014)', () => {
    const resend = {
      ...validEnv,
      EMAIL_DELIVERY: 'resend',
      RESEND_API_KEY: 're_test_0123456789',
      EMAIL_FROM: 'YouPetMe <no-reply@example.com>',
    };

    it('takes the reset link lifetime from PASSWORD_RESET_EXPIRATION', () => {
      expect(
        loadAppConfig({ ...validEnv, PASSWORD_RESET_EXPIRATION: '30m' }).passwordReset.ttlMs,
      ).toBe(30 * 60 * 1000);
    });

    it('rejects an invalid PASSWORD_RESET_EXPIRATION, naming the variable', () => {
      expect(() => loadAppConfig({ ...validEnv, PASSWORD_RESET_EXPIRATION: 'soon' })).toThrow(
        'PASSWORD_RESET_EXPIRATION',
      );
    });

    it('configures Resend with its key and sender', () => {
      expect(loadAppConfig(resend).email).toEqual({
        delivery: 'resend',
        resendApiKey: 're_test_0123456789',
        from: 'YouPetMe <no-reply@example.com>',
      });
    });

    it.each(['RESEND_API_KEY', 'EMAIL_FROM'])(
      'requires %s when delivering through Resend, without echoing the key',
      (name) => {
        const env: Record<string, string | undefined> = { ...resend };
        delete env[name];

        const attempt = () => loadAppConfig(env);
        expect(attempt).toThrow(name);
        expect(attempt).not.toThrow('re_test_0123456789');
      },
    );

    it('writes emails to EMAIL_OUTBOX_DIR in file mode, and requires it', () => {
      expect(
        loadAppConfig({ ...validEnv, EMAIL_DELIVERY: 'file', EMAIL_OUTBOX_DIR: '/tmp/outbox' })
          .email,
      ).toEqual({ delivery: 'file', outboxDir: '/tmp/outbox' });
      expect(() => loadAppConfig({ ...validEnv, EMAIL_DELIVERY: 'file' })).toThrow(
        'EMAIL_OUTBOX_DIR',
      );
    });

    it('rejects an unknown EMAIL_DELIVERY', () => {
      expect(() => loadAppConfig({ ...validEnv, EMAIL_DELIVERY: 'smtp' })).toThrow(
        'EMAIL_DELIVERY',
      );
    });
  });

  describe('AI provider (ADR-011)', () => {
    it('configures Anthropic with its key and the cheapest model by default', () => {
      const config = loadAppConfig({
        ...validEnv,
        AI_PROVIDER: 'anthropic',
        ANTHROPIC_API_KEY: 'sk-ant-test-key',
      });

      expect(config.ai).toEqual({
        provider: 'anthropic',
        apiKey: 'sk-ant-test-key',
        model: 'claude-haiku-5-5',
      });
    });

    it('takes the model from AI_MODEL', () => {
      const config = loadAppConfig({
        ...validEnv,
        AI_PROVIDER: 'anthropic',
        ANTHROPIC_API_KEY: 'sk-ant-test-key',
        AI_MODEL: 'claude-sonnet-5-5',
      });

      expect(config.ai).toMatchObject({ model: 'claude-sonnet-5-5' });
    });

    it('requires ANTHROPIC_API_KEY with AI_PROVIDER=anthropic, without echoing values', () => {
      expect(() => loadAppConfig({ ...validEnv, AI_PROVIDER: 'anthropic' })).toThrow(
        'ANTHROPIC_API_KEY',
      );
    });

    it('rejects an unknown AI_PROVIDER', () => {
      expect(() => loadAppConfig({ ...validEnv, AI_PROVIDER: 'openai' })).toThrow('AI_PROVIDER');
    });

    it('takes the assistant rate limit from ASSISTANT_RATE_LIMIT_PER_MINUTE', () => {
      const config = loadAppConfig({ ...validEnv, ASSISTANT_RATE_LIMIT_PER_MINUTE: '3' });

      expect(config.assistant.rateLimitPerMinute).toBe(3);
    });
  });

  describe('deployment (SCRUM-57)', () => {
    it('listens on PORT, injected by the hosting platform, before API_PORT', () => {
      expect(loadAppConfig({ ...validEnv, PORT: '8080' }).apiPort).toBe(8080);
    });

    it('falls back to API_PORT, then to 3000', () => {
      const withoutPort: Record<string, string | undefined> = { ...validEnv };
      delete withoutPort.API_PORT;

      expect(loadAppConfig(validEnv).apiPort).toBe(3000);
      expect(loadAppConfig({ ...validEnv, API_PORT: '4000' }).apiPort).toBe(4000);
      expect(loadAppConfig(withoutPort).apiPort).toBe(3000);
    });

    it('rejects an invalid PORT, naming the variable', () => {
      expect(() => loadAppConfig({ ...validEnv, PORT: 'eighty' })).toThrow('PORT');
    });

    it('does not trust any proxy unless TRUST_PROXY is set', () => {
      expect(loadAppConfig(validEnv).trustProxy).toBeUndefined();
    });

    it('takes the number of trusted proxy hops from TRUST_PROXY', () => {
      expect(loadAppConfig({ ...validEnv, TRUST_PROXY: '1' }).trustProxy).toBe(1);
    });

    it.each(['yes', '-1', '1.5'])('rejects TRUST_PROXY=%s, naming the variable', (value) => {
      expect(() => loadAppConfig({ ...validEnv, TRUST_PROXY: value })).toThrow('TRUST_PROXY');
    });
  });

  describe('in production', () => {
    const production = {
      ...validEnv,
      NODE_ENV: 'production',
      COOKIE_SECURE: 'true',
      EMAIL_DELIVERY: 'resend',
      RESEND_API_KEY: 're_live_0123456789',
      EMAIL_FROM: 'YouPetMe <no-reply@example.com>',
      AI_PROVIDER: 'anthropic',
      ANTHROPIC_API_KEY: 'sk-ant-live-0123456789',
    };

    it('accepts a real configuration', () => {
      expect(() => loadAppConfig(production)).not.toThrow();
    });

    it('rejects the placeholder secrets shipped in .env.example', () => {
      expect(() =>
        loadAppConfig({
          ...production,
          JWT_ACCESS_SECRET: 'change-me-access-secret-at-least-32-characters',
        }),
      ).toThrow('JWT_ACCESS_SECRET');
      expect(() =>
        loadAppConfig({
          ...production,
          JWT_REFRESH_SECRET: 'change-me-refresh-secret-at-least-32-characters',
        }),
      ).toThrow('JWT_REFRESH_SECRET');
    });

    it('rejects a refresh cookie without Secure', () => {
      expect(() => loadAppConfig({ ...production, COOKIE_SECURE: 'false' })).toThrow(
        'COOKIE_SECURE',
      );
    });

    it('rejects the example TERMS_VERSION shipped in .env.example', () => {
      expect(() =>
        loadAppConfig({ ...production, TERMS_VERSION: 'example-version-replace-me' }),
      ).toThrow('TERMS_VERSION');
    });

    it.each(['console', 'file', undefined])(
      'never captures or prints emails (EMAIL_DELIVERY=%s): only Resend delivers',
      (delivery) => {
        expect(() =>
          loadAppConfig({
            ...production,
            EMAIL_DELIVERY: delivery,
            EMAIL_OUTBOX_DIR: '/tmp/outbox',
          }),
        ).toThrow('EMAIL_DELIVERY');
      },
    );

    it('rejects the fake AI provider', () => {
      expect(() => loadAppConfig({ ...production, AI_PROVIDER: 'fake' })).toThrow('AI_PROVIDER');
    });

    it('rejects the fake AI provider when AI_PROVIDER is left out', () => {
      const env: Record<string, string | undefined> = { ...production };
      delete env.AI_PROVIDER;

      expect(() => loadAppConfig(env)).toThrow('AI_PROVIDER');
    });

    it('keeps the same values valid for local development', () => {
      expect(() =>
        loadAppConfig({
          ...validEnv,
          NODE_ENV: 'development',
          JWT_ACCESS_SECRET: 'change-me-access-secret-at-least-32-characters',
          COOKIE_SECURE: 'false',
          TERMS_VERSION: 'example-version-replace-me',
        }),
      ).not.toThrow();
    });
  });
});
