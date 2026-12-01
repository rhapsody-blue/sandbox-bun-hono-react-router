import type { JWTVerifyGetKey } from 'jose';
import type { PrismaClient } from '../node_modules/.prisma/client';
import type {
  AuthorizationAction,
  AuthorizationResource,
} from './authz/authorization';

/**
 * External dependencies injected into the application by `createApp`.
 *
 * Keep this file type-only so importing it never loads the Prisma client or
 * the Casbin enforcer at runtime.
 */
export type AppDeps = {
  prisma: Pick<PrismaClient, 'task'>;
  canAccess: (
    subject: string,
    resource: AuthorizationResource,
    action: AuthorizationAction,
  ) => Promise<boolean>;
  jwks: JWTVerifyGetKey;
  issuer: string;
  audience: string;
};

export type DepsVariables = {
  deps: AppDeps;
};
