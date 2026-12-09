import type { Preview } from '@storybook/react-vite';
import '../src/index.css';

const preview: Preview = {
  parameters: {
    chromatic: {
      // Chromatic resets CSS animations to their first frame by default, which
      // would capture enter animations (tw-animate-css `animate-in`) at opacity 0.
      pauseAnimationAtEnd: true,
    },
  },
};

export default preview;
