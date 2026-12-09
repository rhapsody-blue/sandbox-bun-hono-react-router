import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, screen, userEvent, within } from 'storybook/test';
import { createTaskResponseMock } from '@/api/tasks.fixtures';
import { getTasksMockHandlers } from '@/api/tasks.msw';
import { TaskList } from './list';
import { withPageProviders } from './story-providers';

const tasks = [
  createTaskResponseMock(),
  createTaskResponseMock({
    id: 'task-2',
    title: 'Review design notes',
    description: 'Share feedback with the team.',
    status: 'IN_PROGRESS',
  }),
  createTaskResponseMock({
    id: 'task-3',
    title: 'Publish release notes',
    description: null,
    status: 'DONE',
  }),
];

const meta = {
  title: 'Pages/Tasks/List',
  component: TaskList,
  parameters: { layout: 'fullscreen' },
  decorators: [withPageProviders('/')],
} satisfies Meta<typeof TaskList>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {
  beforeEach({ msw }) {
    msw.use(...getTasksMockHandlers({ list: { status: 200, body: tasks } }));
  },
  play: async ({ canvasElement }) => {
    await within(canvasElement).findByText('Review design notes');
  },
};

export const Empty: Story = {
  beforeEach({ msw }) {
    msw.use(...getTasksMockHandlers({ list: { status: 200, body: [] } }));
  },
  play: async ({ canvasElement }) => {
    await within(canvasElement).findByText('No tasks yet');
  },
};

export const ServerError: Story = {
  beforeEach({ msw }) {
    msw.use(
      ...getTasksMockHandlers({
        list: { status: 500, body: { error: 'Internal server error' } },
      }),
    );
  },
  play: async ({ canvasElement }) => {
    await within(canvasElement).findByText('Internal server error');
  },
};

export const DeleteConfirmation: Story = {
  beforeEach({ msw }) {
    msw.use(...getTasksMockHandlers({ list: { status: 200, body: tasks } }));
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(
      await canvas.findByRole('button', {
        name: 'Delete Prepare project proposal',
      }),
    );
    await expect(await screen.findByRole('alertdialog')).toBeVisible();
  },
};
