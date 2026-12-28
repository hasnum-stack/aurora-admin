export type TodoStatus = 'pending' | 'active' | 'done';
export type TodoInput = {
  title: string;
  status: TodoStatus;
  dueDate: string | null;
};
export type Todo = TodoInput & {
  id: number;
  createdAt: string;
  completedAt: string | null;
};
export type WorkbenchData = { todos: Todo[]; shortcuts: string[] | null };
export type WorkActivity = { name: string; action: string; color: string; time: string };
