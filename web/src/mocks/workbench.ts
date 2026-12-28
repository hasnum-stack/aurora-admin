import dayjs from 'dayjs';
import { can, type User, useWorkspace } from '@/store';

type Status = 'pending' | 'active' | 'done';
type Input = { title: string; status: Status; dueDate: string | null };
type Todo = Input & { id: number; createdAt: string; completedAt: string | null };
type State = { todos: Todo[]; shortcuts: string[] | null; nextId: number };
const values = new Map<number, State>();
const key = (id: number) => `aurora-workbench-v1:${id}`;
const allowed: Record<string, string> = {
  list: 'menu.projects',
  apps: '',
  team: 'menu.team',
  dashboard: 'menu.dashboard',
  activity: 'menu.activity',
  audit: 'audit.read',
  settings: 'menu.settings',
};
const isAllowed = (user: User, item: string) =>
  Object.hasOwn(allowed, item) && (!allowed[item] || can(user, allowed[item]));
const fail = (message: string, status: number) => Response.json({ message }, { status });
function seed(): State {
  const today = dayjs();
  const todos: Todo[] = [
    ['企业运营平台升级 · 需求确认', 'pending', 0],
    ['整理本周工作总结', 'pending', 1],
    ['合同管理 · 需求梳理', 'active', 2],
    ['权限中心重构 · 代码审查', 'pending', 3],
    ['完成项目文档更新', 'done', -1],
  ].map(([title, status, days], i) => ({
    id: i + 1,
    title: String(title),
    status: status as Status,
    dueDate: today.add(Number(days), 'day').format('YYYY-MM-DD'),
    createdAt: today.subtract(2, 'day').toISOString(),
    completedAt: status === 'done' ? today.toISOString() : null,
  }));
  return { todos, shortcuts: null, nextId: todos.length + 1 };
}
function read(userId: number) {
  if (values.has(userId)) return values.get(userId) as State;
  let data: State = seed();
  try {
    const stored: State = JSON.parse(localStorage.getItem(key(userId)) ?? 'null');
    if (
      stored &&
      Array.isArray(stored.todos) &&
      Number.isSafeInteger(stored.nextId) &&
      (stored.shortcuts === null || Array.isArray(stored.shortcuts))
    )
      data = stored;
  } catch {
    /* Simulated data remains usable without storage. */
  }
  values.set(userId, data);
  return data;
}
function persist(userId: number, state: State) {
  values.set(userId, state);
  try {
    localStorage.setItem(key(userId), JSON.stringify(state));
  } catch {
    /* Memory fallback. */
  }
}
function parseTodo(raw: unknown): Input | null {
  if (!raw || typeof raw !== 'object') return null;
  const input = raw as Input;
  if (
    Object.keys(raw).some((key) => !['title', 'status', 'dueDate'].includes(key)) ||
    typeof input.title !== 'string' ||
    !input.title.trim() ||
    [...input.title.trim()].length > 160 ||
    input.title.includes('\0') ||
    !['pending', 'active', 'done'].includes(input.status)
  )
    return null;
  if (
    input.dueDate !== null &&
    (typeof input.dueDate !== 'string' ||
      !/^\d{4}-\d{2}-\d{2}$/.test(input.dueDate) ||
      !dayjs(input.dueDate).isValid() ||
      dayjs(input.dueDate).format('YYYY-MM-DD') !== input.dueDate)
  )
    return null;
  return { ...input, title: input.title.trim() };
}
export async function mockWorkbench(
  req: Request,
  path: string,
  user: User,
): Promise<Response | undefined> {
  if (path !== 'workbench' && !path.startsWith('workbench/')) return undefined;
  const state = read(user.id);
  const { method } = req;
  if (path === 'workbench' && method === 'GET') {
    return Response.json({
      todos: state.todos,
      shortcuts: state.shortcuts?.filter((item) => isAllowed(user, item)) ?? null,
    });
  }
  if (path === 'workbench/shortcuts' && method === 'PUT') {
    const raw = await req.json().catch(() => null);
    const shortcuts: unknown = raw?.shortcuts;
    if (
      !raw ||
      Object.keys(raw).some((key) => key !== 'shortcuts') ||
      !Array.isArray(shortcuts) ||
      shortcuts.length > 8 ||
      new Set(shortcuts).size !== shortcuts.length ||
      shortcuts.some((item) => typeof item !== 'string' || !isAllowed(user, item))
    )
      return fail('快捷入口无效或无权访问', 400);
    req.signal.throwIfAborted();
    if (useWorkspace.getState().user?.id !== user.id) return fail('用户已切换', 401);
    persist(user.id, { ...read(user.id), shortcuts });
    return Response.json({ shortcuts });
  }
  const match = /^workbench\/todos\/(\d+)$/.exec(path);
  const create = path === 'workbench/todos' && method === 'POST';
  const id = match ? Number(match[1]) : 0;
  if (create || (id && ['PUT', 'DELETE'].includes(method))) {
    const input = method === 'DELETE' ? null : parseTodo(await req.json().catch(() => null));
    req.signal.throwIfAborted();
    if (useWorkspace.getState().user?.id !== user.id) return fail('用户已切换', 401);
    const current = read(user.id);
    const old = current.todos.find((todo) => todo.id === id);
    if (!create && !old) return fail('未找到任务', 404);
    if (method === 'DELETE') {
      persist(user.id, { ...current, todos: current.todos.filter((todo) => todo.id !== id) });
      return new Response(null, { status: 204 });
    }
    if (!input) return fail('请填写有效的任务名称、状态和截止日期', 400);
    if (create && current.todos.length >= 200)
      return fail('最多保存 200 条个人待办，请清理已完成任务', 409);
    const now = new Date().toISOString();
    const todo: Todo = {
      ...input,
      id: create ? current.nextId : id,
      createdAt: old?.createdAt ?? now,
      completedAt: input.status === 'done' ? (old?.completedAt ?? now) : null,
    };
    persist(user.id, {
      ...current,
      nextId: create ? current.nextId + 1 : current.nextId,
      todos: [todo, ...current.todos.filter((item) => item.id !== id)],
    });
    return Response.json(todo, { status: create ? 201 : 200 });
  }
  return fail('未找到接口', 404);
}
