import type { Preview } from '@storybook/react-vite';
import { mswLoader } from 'msw-storybook-addon/csf3';
import '../src/index.css';

const preview: Preview = {
  // Starts the MSW worker; stories add handlers with `msw.use()` in `beforeEach`.
  // Handlers are reset between stories.
  loaders: [mswLoader()],
  parameters: {
    chromatic: {
      // Chromatic resets CSS animations to their first frame by default, which
      // would capture enter animations (tw-animate-css `animate-in`) at opacity 0.
      pauseAnimationAtEnd: true,
    },
  },
};

export default preview;
