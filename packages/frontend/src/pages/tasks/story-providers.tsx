import type { Decorator } from '@storybook/react-vite';
import { MemoryRouter } from 'react-router';
import { SWRConfig } from 'swr';

/**
 * Wraps a page story in the providers that `main.tsx` supplies in the app:
 * a router at `path` and an isolated SWR cache. Error retries are disabled so
 * error states render once and snapshots stay deterministic.
 */
export function withPageProviders(path: string): Decorator {
  return (Story) => (
    <MemoryRouter initialEntries={[path]}>
      <SWRConfig
        value={{
          provider: () => new Map(),
          dedupingInterval: 0,
          revalidateOnFocus: false,
          shouldRetryOnError: false,
        }}
      >
        <Story />
      </SWRConfig>
    </MemoryRouter>
  );
}
