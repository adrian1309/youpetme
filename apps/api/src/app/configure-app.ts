import type { INestApplication } from '@nestjs/common';

/** Every REST endpoint is versioned under this prefix (ARCH-001). */
export const API_GLOBAL_PREFIX = 'api/v1';

export interface ConfigureAppOptions {
  /** The only browser origin allowed to call the API (WEB_ORIGIN, ARCH-002). */
  webOrigin?: string;
  /**
   * Proxy hops in front of the API (TRUST_PROXY, SCRUM-57). When set, Express takes req.ip from
   * X-Forwarded-For; left unset, that header is ignored because any client could forge it.
   */
  trustProxy?: number;
}

export function configureApp(app: INestApplication, options: ConfigureAppOptions = {}): void {
  app.setGlobalPrefix(API_GLOBAL_PREFIX);
  // Do not advertise the framework to clients.
  const express = app.getHttpAdapter().getInstance() as {
    disable(setting: string): void;
    set(setting: string, value: unknown): void;
  };
  express.disable('x-powered-by');
  if (options.trustProxy !== undefined) {
    express.set('trust proxy', options.trustProxy);
  }
  if (options.webOrigin) {
    app.enableCors({ origin: options.webOrigin, credentials: true });
  }
}
