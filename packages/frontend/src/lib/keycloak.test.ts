import { describe, expect, it, mock } from 'bun:test';
import { ApiError, SESSION_EXPIRED_MESSAGE } from './errors';
import { createAuthClient } from './keycloak';
import { onSessionExpired } from './session';

type FakeKeycloak = Parameters<typeof createAuthClient>[0];

function createFakeKeycloak(overrides: Partial<FakeKeycloak> = {}) {
  return {
    init: mock(async () => true),
    login: mock(async () => {}),
    logout: mock(async () => {}),
    updateToken: mock(async () => true),
    authenticated: true,
    token: 'access-token',
    tokenParsed: { preferred_username: 'alice' },
    ...overrides,
  } as unknown as FakeKeycloak;
}

describe('createAuthClient', () => {
  it('returns no token for unauthenticated users', async () => {
    const keycloak = createFakeKeycloak({ authenticated: false });
    const client = createAuthClient(keycloak);

    expect(await client.getAccessToken()).toBeUndefined();
    expect(keycloak.updateToken).not.toHaveBeenCalled();
  });

  it('refreshes the token before returning it', async () => {
    const keycloak = createFakeKeycloak();
    const client = createAuthClient(keycloak);

    expect(await client.getAccessToken()).toBe('access-token');
    expect(keycloak.updateToken).toHaveBeenCalledWith(30);
    expect(client.getUsername()).toBe('alice');
  });

  it('reports an expired session when the token cannot be refreshed', async () => {
    const keycloak = createFakeKeycloak({
      updateToken: mock(async () => {
        throw new Error('Refresh token expired');
      }),
    });
    const client = createAuthClient(keycloak);
    const listener = mock(() => {});
    const unsubscribe = onSessionExpired(listener);

    try {
      const error = await client.getAccessToken().catch((caught) => caught);

      expect(error).toBeInstanceOf(ApiError);
      expect(error).toMatchObject({
        status: 401,
        message: SESSION_EXPIRED_MESSAGE,
      });
      expect(listener).toHaveBeenCalledTimes(1);
    } finally {
      unsubscribe();
    }
  });

  it('initializes once and retries after a failed initialization', async () => {
    const init = mock(async () => true);
    init.mockRejectedValueOnce(new Error('Keycloak unavailable'));
    const client = createAuthClient(createFakeKeycloak({ init }));

    await expect(client.initialize()).rejects.toThrow('Keycloak unavailable');
    expect(await client.initialize()).toBe(true);
    expect(await client.initialize()).toBe(true);
    expect(init).toHaveBeenCalledTimes(2);
  });
});
