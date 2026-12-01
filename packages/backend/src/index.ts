import { createRemoteJWKSet } from 'jose';
import { createApp } from './app';
import { canAccess } from './authz/authorization';
import { prisma } from './lib/prisma';

const issuer =
  process.env.KEYCLOAK_ISSUER ?? 'http://localhost:8080/realms/task-app';
const audience = process.env.KEYCLOAK_AUDIENCE ?? 'task-api';
const jwksUrl =
  process.env.KEYCLOAK_JWKS_URL ??
  'http://keycloak:8080/realms/task-app/protocol/openid-connect/certs';

const app = createApp({
  prisma,
  canAccess,
  jwks: createRemoteJWKSet(new URL(jwksUrl)),
  issuer,
  audience,
});

const port = Number(process.env.PORT) || 3000;

export { app };

export default {
  port,
  fetch: app.fetch,
};
