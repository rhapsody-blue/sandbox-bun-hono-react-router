import { describe, expect, it, mock } from 'bun:test';
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { SESSION_EXPIRED_MESSAGE } from '@/lib/errors';
import type { AuthClient } from '@/lib/keycloak';
import { notifySessionExpired } from '@/lib/session';
import { AuthProvider, useOptionalAuth } from './auth-provider';

function createFakeAuthClient(overrides: Partial<AuthClient> = {}) {
  return {
    initialize: mock(async () => true),
    login: mock(async () => {}),
    logout: mock(async () => {}),
    getAccessToken: mock(async () => 'access-token'),
    getUsername: mock(() => 'alice'),
    ...overrides,
  } satisfies AuthClient;
}

function SignedInUser() {
  const auth = useOptionalAuth();
  return <p>Signed in as {auth?.username}</p>;
}

describe('AuthProvider', () => {
  it('renders the app for authenticated users', async () => {
    render(
      <AuthProvider client={createFakeAuthClient()}>
        <SignedInUser />
      </AuthProvider>,
    );

    expect(await screen.findByText('Signed in as alice')).toBeTruthy();
  });

  it('shows the login prompt and starts sign-in for unauthenticated users', async () => {
    const user = userEvent.setup();
    const client = createFakeAuthClient({
      initialize: mock(async () => false),
    });
    render(
      <AuthProvider client={client}>
        <SignedInUser />
      </AuthProvider>,
    );

    await user.click(await screen.findByRole('button', { name: 'Log in' }));

    expect(client.login).toHaveBeenCalledTimes(1);
    expect(screen.queryByText(/Signed in as/)).toBeNull();
  });

  it('returns to the login prompt when the session expires', async () => {
    render(
      <AuthProvider client={createFakeAuthClient()}>
        <SignedInUser />
      </AuthProvider>,
    );
    await screen.findByText('Signed in as alice');

    act(() => {
      notifySessionExpired();
    });

    expect(await screen.findByText(SESSION_EXPIRED_MESSAGE)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Log in' })).toBeTruthy();
    expect(screen.queryByText('Signed in as alice')).toBeNull();
  });

  it('shows an error when Keycloak cannot be initialized', async () => {
    const client = createFakeAuthClient({
      initialize: mock(async () => {
        throw new Error('Keycloak unavailable');
      }),
    });
    render(
      <AuthProvider client={client}>
        <SignedInUser />
      </AuthProvider>,
    );

    expect(
      await screen.findByRole('heading', { name: 'Sign-in failed' }),
    ).toBeTruthy();
    expect(screen.getByText('Keycloak unavailable')).toBeTruthy();
  });
});
