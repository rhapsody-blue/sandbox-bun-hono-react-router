type SessionExpiredListener = () => void;

const listeners = new Set<SessionExpiredListener>();

/**
 * Subscribes to session expiry notifications raised when the access token
 * cannot be refreshed or the API rejects the request with 401.
 * Returns a function that removes the listener.
 */
export function onSessionExpired(listener: SessionExpiredListener) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function notifySessionExpired() {
  for (const listener of listeners) {
    listener();
  }
}
