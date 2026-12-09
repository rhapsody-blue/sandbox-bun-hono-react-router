import type { Meta, StoryObj } from '@storybook/react-vite';
import { within } from 'storybook/test';
import { createTaskResponseMock } from '@/api/tasks.fixtures';
import { getTasksMockHandlers } from '@/api/tasks.msw';
import { TaskDetail } from './detail';
import { withPageProviders } from './story-providers';

const meta = {
  title: 'Pages/Tasks/Detail',
  component: TaskDetail,
  args: { taskId: 'task-1' },
  parameters: { layout: 'fullscreen' },
  decorators: [withPageProviders('/tasks/task-1')],
} satisfies Meta<typeof TaskDetail>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {
  beforeEach({ msw }) {
    msw.use(
      ...getTasksMockHandlers({
        task: {
          status: 200,
          body: createTaskResponseMock({ status: 'IN_PROGRESS' }),
        },
      }),
    );
  },
  play: async ({ canvasElement }) => {
    await within(canvasElement).findByRole('heading', {
      name: 'Prepare project proposal',
    });
  },
};

export const NotFound: Story = {
  beforeEach({ msw }) {
    msw.use(
      ...getTasksMockHandlers({
        task: { status: 404, body: { error: 'Task not found' } },
      }),
    );
  },
  play: async ({ canvasElement }) => {
    await within(canvasElement).findByText(/not found/i);
  },
};
