import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { HTTPException } from 'hono/http-exception';
import type { AppDeps } from './deps';
import { taskRoutes } from './handlers/tasks';
import type { AuthEnv } from './middleware/auth';
import { requestLogger } from './middleware/request-logger';

/**
 * Builds the Hono application with the given dependencies.
 *
 * Do not import runtime singletons such as `lib/prisma` or
 * `authz/authorization` from this module or the modules it imports; wire them
 * up in `index.ts` so tests can pass fakes instead.
 */
export function createApp(deps: AppDeps) {
  const app = new Hono<AuthEnv>();

  app.use('/*', async (c, next) => {
    c.set('deps', deps);
    await next();
  });

  app.use('/*', requestLogger);

  app.use(
    '/*',
    cors({
      origin: ['http://localhost:5173'],
      credentials: true,
      exposeHeaders: ['X-Request-ID'],
    }),
  );

  app.onError((error, c) => {
    const status = error instanceof HTTPException ? error.status : 500;
    const log = c.get('logger');
    const logFields = {
      errorType: error.name,
      method: c.req.method,
      path: new URL(c.req.url).pathname,
      status,
    };

    if (status >= 500) {
      log.error(logFields, 'Request failed');
      return c.json({ error: 'Internal Server Error' }, 500);
    }

    log.warn(logFields, 'Request failed');
    return c.json({ error: error.message }, status);
  });

  app.notFound((c) => c.json({ error: 'Not Found' }, 404));

  app.get('/api/health', (c) => {
    return c.json({ status: 'ok' });
  });

  app.route('/api/tasks', taskRoutes);

  return app;
}
