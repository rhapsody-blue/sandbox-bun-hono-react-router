import type { ReactNode } from 'react';
import { createContext, useContext, useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { SESSION_EXPIRED_MESSAGE } from '@/lib/errors';
import { type AuthClient, authClient } from '@/lib/keycloak';
import { onSessionExpired } from '@/lib/session';

type AuthContextValue = {
  username: string | undefined;
  logout: () => Promise<void>;
};

type AuthState =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'unauthenticated'; message?: string; isRedirecting?: boolean }
  | { status: 'authenticated'; username: string | undefined };

const AuthContext = createContext<AuthContextValue | null>(null);

function AuthProvider({
  children,
  client = authClient,
}: {
  children: ReactNode;
  client?: AuthClient;
}) {
  const [authState, setAuthState] = useState<AuthState>({ status: 'loading' });

  useEffect(() => {
    let active = true;

    client
      .initialize()
      .then((authenticated) => {
        if (active) {
          setAuthState(
            authenticated
              ? {
                  status: 'authenticated',
                  username: client.getUsername(),
                }
              : { status: 'unauthenticated' },
          );
        }
      })
      .catch((error: unknown) => {
        if (active) {
          setAuthState({
            status: 'error',
            message:
              error instanceof Error
                ? error.message
                : 'Unable to connect to Keycloak.',
          });
        }
      });

    return () => {
      active = false;
    };
  }, [client]);

  // Return to the login prompt when the token can no longer be refreshed or
  // the API rejects it, instead of leaving the user on an error message.
  useEffect(
    () =>
      onSessionExpired(() => {
        setAuthState({
          status: 'unauthenticated',
          message: SESSION_EXPIRED_MESSAGE,
        });
      }),
    [],
  );

  async function handleLogin() {
    setAuthState({ status: 'unauthenticated', isRedirecting: true });
    try {
      await client.login();
    } catch (error: unknown) {
      setAuthState({
        status: 'unauthenticated',
        message:
          error instanceof Error ? error.message : 'Unable to start sign-in.',
      });
    }
  }

  if (authState.status === 'loading') {
    return (
      <main className="grid min-h-screen place-items-center" role="status">
        <p className="text-sm text-muted-foreground">Connecting to Keycloak…</p>
      </main>
    );
  }

  if (authState.status === 'error') {
    return (
      <main
        className="mx-auto grid min-h-screen max-w-lg content-center gap-4 px-6"
        role="alert"
      >
        <div>
          <h1 className="text-xl font-semibold">Sign-in failed</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            {authState.message}
          </p>
        </div>
        <Button
          className="w-fit"
          onClick={() => window.location.reload()}
          type="button"
        >
          Try again
        </Button>
      </main>
    );
  }

  if (authState.status === 'unauthenticated') {
    return (
      <main className="grid min-h-screen place-items-center px-6 py-12">
        <section className="w-full max-w-sm rounded-xl border bg-card p-8 text-card-foreground shadow-sm">
          <div className="mb-6 grid size-11 place-items-center rounded-xl bg-brand text-brand-foreground">
            <span className="text-xl font-bold">T</span>
          </div>
          <h1 className="text-2xl font-bold">Welcome to Task Manager</h1>
          <p className="mt-2 text-sm leading-6 text-muted-foreground">
            Sign in to create and manage your tasks. You will be redirected to
            Keycloak to securely authenticate.
          </p>
          {authState.message && (
            <p className="mt-4 text-sm text-destructive" role="alert">
              {authState.message}
            </p>
          )}
          <Button
            className="mt-6 w-full"
            disabled={authState.isRedirecting}
            onClick={() => void handleLogin()}
            type="button"
          >
            {authState.isRedirecting ? 'Redirecting to Keycloak…' : 'Log in'}
          </Button>
        </section>
      </main>
    );
  }

  return (
    <AuthContext.Provider
      value={{ username: authState.username, logout: client.logout }}
    >
      {children}
    </AuthContext.Provider>
  );
}

function useOptionalAuth() {
  return useContext(AuthContext);
}

export { AuthProvider, useOptionalAuth };
