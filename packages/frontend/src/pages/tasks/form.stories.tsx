import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, userEvent, within } from 'storybook/test';
import { createTaskResponseMock } from '@/api/tasks.fixtures';
import { getTasksMockHandlers } from '@/api/tasks.msw';
import { TaskCreate, TaskEdit } from './form';
import { withPageProviders } from './story-providers';

const meta = {
  title: 'Pages/Tasks/Form',
  parameters: { layout: 'fullscreen' },
} satisfies Meta;

export default meta;

type Story = StoryObj<typeof meta>;

export const Create: Story = {
  decorators: [withPageProviders('/tasks/new')],
  render: () => <TaskCreate />,
};

export const CreateValidationError: Story = {
  decorators: [withPageProviders('/tasks/new')],
  render: () => <TaskCreate />,
  // A whitespace-only title passes the native `required` check (whose tooltip
  // is browser-specific) and is rejected by the shared schema after trimming.
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.type(canvas.getByLabelText(/Task name/), '   ');
    await userEvent.click(canvas.getByRole('button', { name: 'Create task' }));
    await expect(await canvas.findByText('Title is required')).toBeVisible();
  },
};

export const Edit: Story = {
  decorators: [withPageProviders('/tasks/task-1/edit')],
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
  render: () => <TaskEdit taskId="task-1" />,
  play: async ({ canvasElement }) => {
    await within(canvasElement).findByDisplayValue('Prepare project proposal');
  },
};
