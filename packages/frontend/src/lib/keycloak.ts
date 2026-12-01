import Keycloak from 'keycloak-js';
import { ApiError, SESSION_EXPIRED_MESSAGE } from './errors';
import { notifySessionExpired } from './session';

type KeycloakClient = Pick<
  Keycloak,
  | 'init'
  | 'login'
  | 'logout'
  | 'updateToken'
  | 'authenticated'
  | 'token'
  | 'tokenParsed'
>;

export type AuthClient = {
  initialize: () => Promise<boolean>;
  login: () => Promise<void>;
  logout: () => Promise<void>;
  getAccessToken: () => Promise<string | undefined>;
  getUsername: () => string | undefined;
};

/**
 * Wraps a Keycloak instance with the operations the app needs. Tests pass a
 * fake `KeycloakClient` instead of contacting a Keycloak server.
 */
export function createAuthClient(keycloak: KeycloakClient): AuthClient {
  let initialization: Promise<boolean> | undefined;

  return {
    initialize() {
      if (!initialization) {
        initialization = keycloak
          .init({
            pkceMethod: 'S256',
            checkLoginIframe: false,
          })
          .catch((error: unknown) => {
            initialization = undefined;
            throw error;
          });
      }
      return initialization;
    },

    login() {
      return keycloak.login({ redirectUri: window.location.href });
    },

    logout() {
      return keycloak.logout({ redirectUri: window.location.origin });
    },

    async getAccessToken() {
      if (!keycloak.authenticated) {
        return undefined;
      }

      try {
        await keycloak.updateToken(30);
      } catch {
        // The refresh token has expired or the session ended in Keycloak.
        notifySessionExpired();
        throw new ApiError(SESSION_EXPIRED_MESSAGE, 401);
      }
      return keycloak.token ?? undefined;
    },

    getUsername() {
      return (
        keycloak.tokenParsed?.preferred_username ?? keycloak.tokenParsed?.name
      );
    },
  };
}

export const authClient = createAuthClient(
  new Keycloak({
    url: import.meta.env.VITE_KEYCLOAK_URL ?? 'http://localhost:8080',
    realm: import.meta.env.VITE_KEYCLOAK_REALM ?? 'task-app',
    clientId: import.meta.env.VITE_KEYCLOAK_CLIENT_ID ?? 'task-web',
  }),
);
