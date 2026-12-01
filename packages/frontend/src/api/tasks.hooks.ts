import useSWR, { useSWRConfig } from 'swr';
import useSWRMutation from 'swr/mutation';
import {
  createTask,
  deleteTask,
  fetchTask,
  fetchTasks,
  type Task,
  type TaskInput,
  type TaskUpdate,
  updateTask,
} from './tasks';

/** SWR cache keys for task resources. */
export const taskKeys = {
  list: '/tasks',
  detail: (id: string) => `/tasks/${id}`,
} as const;

export function useTasks() {
  return useSWR(taskKeys.list, fetchTasks);
}

export function useTask(id: string | undefined) {
  return useSWR(
    id ? taskKeys.detail(id) : null,
    id ? () => fetchTask(id) : null,
  );
}

/** Creates a task and prepends it to the cached task list. */
export function useCreateTask() {
  const { mutate } = useSWRConfig();
  const { trigger, isMutating } = useSWRMutation(
    taskKeys.list,
    (_key: string, { arg }: { arg: TaskInput }) => createTask(arg),
    { populateCache: false, revalidate: false },
  );

  async function create(input: TaskInput) {
    const task = await trigger(input);
    await mutate<Task[]>(
      taskKeys.list,
      (tasks) => [
        task,
        ...(tasks?.filter((item) => item.id !== task.id) ?? []),
      ],
      { revalidate: false },
    );
    await mutate(taskKeys.detail(task.id), task, { revalidate: false });
    return task;
  }

  return { createTask: create, isCreating: isMutating };
}

/** Updates a task and refreshes both its detail and list cache entries. */
export function useUpdateTask(id: string) {
  const { mutate } = useSWRConfig();
  const { trigger, isMutating } = useSWRMutation(
    taskKeys.detail(id),
    (_key: string, { arg }: { arg: TaskUpdate }) => updateTask(id, arg),
    { populateCache: true, revalidate: false },
  );

  async function update(input: TaskUpdate) {
    const task = await trigger(input);
    await mutate<Task[]>(
      taskKeys.list,
      (tasks) => tasks?.map((item) => (item.id === task.id ? task : item)),
      { revalidate: false },
    );
    return task;
  }

  return { updateTask: update, isUpdating: isMutating };
}

/** Deletes a task and removes it from the list and detail caches. */
export function useDeleteTask() {
  const { cache, mutate } = useSWRConfig();
  const { trigger, isMutating } = useSWRMutation(
    taskKeys.list,
    (_key: string, { arg }: { arg: string }) => deleteTask(arg),
    { populateCache: false, revalidate: false },
  );

  async function remove(id: string) {
    await trigger(id);
    await mutate<Task[]>(
      taskKeys.list,
      (tasks) => tasks?.filter((item) => item.id !== id),
      { revalidate: false },
    );
    // Drop the detail entry without notifying a mounted detail view, which
    // would otherwise re-render as "not found" before navigating away.
    cache.delete(taskKeys.detail(id));
  }

  return { deleteTask: remove, isDeleting: isMutating };
}
