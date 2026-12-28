import { DeleteOutlined, EditOutlined, PlusOutlined } from '@ant-design/icons';
import {
  App,
  Button,
  Checkbox,
  DatePicker,
  Empty,
  Form,
  Input,
  Modal,
  Pagination,
  Popconfirm,
  Select,
  Space,
  Tabs,
  Tag,
} from 'antd';
import dayjs, { type Dayjs } from 'dayjs';
import { useState } from 'react';
import { Panel } from '@/components/Panel';
import { useWorkspace } from '@/store';
import { removeTodo, saveTodo } from '../../services';
import type { Todo, TodoInput, TodoStatus } from '../../types';
import styles from './index.module.css';

const statuses: { label: string; value: TodoStatus }[] = [
  { label: '待处理', value: 'pending' },
  { label: '进行中', value: 'active' },
  { label: '已完成', value: 'done' },
];
type FormValues = { title: string; status: TodoStatus; dueDate?: Dayjs | null };
const pageSize = 5;

export function TodoList({
  todos,
  onChanged,
  userId,
}: {
  todos: Todo[];
  onChanged: () => void;
  userId: number;
}) {
  const { message } = App.useApp();
  const [tab, setTab] = useState<TodoStatus>('pending');
  const [page, setPage] = useState(1);
  const [editing, setEditing] = useState<Todo | null>(null);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [form] = Form.useForm<FormValues>();
  const filtered = todos
    .filter((item) => item.status === tab)
    .sort((a, b) => {
      const aDate = a.dueDate ?? '9999-12-31';
      const bDate = b.dueDate ?? '9999-12-31';
      return aDate.localeCompare(bDate) || b.id - a.id;
    });
  const currentPage = Math.min(page, Math.max(1, Math.ceil(filtered.length / pageSize)));
  const perform = async (action: () => Promise<unknown>, onSuccess?: () => void) => {
    if (busy || useWorkspace.getState().user?.id !== userId) return;
    setBusy(true);
    try {
      await action();
      onSuccess?.();
      onChanged();
    } catch (error) {
      message.error(error instanceof Error ? error.message : '操作失败');
    } finally {
      setBusy(false);
    }
  };
  function start(item?: Todo) {
    setEditing(item ?? null);
    form.setFieldsValue({
      title: item?.title ?? '',
      status: item?.status ?? 'pending',
      dueDate: item?.dueDate ? dayjs(item.dueDate) : null,
    });
    setOpen(true);
  }
  const submit = async () => {
    const val = await form.validateFields().catch(() => undefined);
    if (!val) return;
    const input: TodoInput = {
      title: val.title.trim(),
      status: val.status,
      dueDate: val.dueDate?.format('YYYY-MM-DD') ?? null,
    };
    await perform(
      () => saveTodo(input, editing?.id),
      () => {
        setOpen(false);
        setTab(input.status);
        setPage(1);
      },
    );
  };
  return (
    <Panel
      title="我的待办"
      extra={
        <Button icon={<PlusOutlined />} onClick={() => start()} disabled={busy}>
          新建待办
        </Button>
      }
    >
      <Tabs
        activeKey={tab}
        onChange={(key) => {
          setTab(key as TodoStatus);
          setPage(1);
        }}
        items={statuses.map(({ label, value }) => ({
          key: value,
          label: `${label} ${todos.filter((todo) => todo.status === value).length}`,
        }))}
      />
      {filtered.length ? (
        <div className={styles.list}>
          {filtered.slice((currentPage - 1) * pageSize, currentPage * pageSize).map((todo) => {
            const today = dayjs().format('YYYY-MM-DD');
            const overdue = todo.status !== 'done' && todo.dueDate !== null && todo.dueDate < today;
            const dueToday = todo.status !== 'done' && todo.dueDate === today;
            return (
              <div className={styles.row} key={todo.id}>
                <Checkbox
                  aria-label={todo.status === 'done' ? '重新打开任务' : '完成任务'}
                  checked={todo.status === 'done'}
                  disabled={busy}
                  onChange={(event) =>
                    void perform(() =>
                      saveTodo(
                        {
                          title: todo.title,
                          status: event.target.checked ? 'done' : 'pending',
                          dueDate: todo.dueDate,
                        },
                        todo.id,
                      ),
                    )
                  }
                />
                <button
                  type="button"
                  className={styles.task}
                  disabled={busy}
                  onClick={() => start(todo)}
                >
                  <strong>{todo.title}</strong>
                  <small>{todo.dueDate ? `截止 ${todo.dueDate}` : '未设置截止日期'}</small>
                </button>
                {(overdue || dueToday) && (
                  <Tag color={overdue ? 'error' : 'warning'}>{overdue ? '已逾期' : '今天到期'}</Tag>
                )}
                <Space size={0} className={styles.actions}>
                  <Button
                    aria-label="编辑任务"
                    type="text"
                    icon={<EditOutlined />}
                    disabled={busy}
                    onClick={() => start(todo)}
                  />
                  <Popconfirm
                    title="删除这条个人待办？"
                    okText="删除"
                    cancelText="取消"
                    onConfirm={() => perform(() => removeTodo(todo.id))}
                  >
                    <Button
                      aria-label="删除任务"
                      danger
                      type="text"
                      icon={<DeleteOutlined />}
                      disabled={busy}
                    />
                  </Popconfirm>
                </Space>
              </div>
            );
          })}
        </div>
      ) : (
        <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="暂无任务" />
      )}
      {filtered.length > pageSize && (
        <Pagination
          className={styles.pagination}
          size="small"
          total={filtered.length}
          current={currentPage}
          pageSize={pageSize}
          showSizeChanger={false}
          onChange={setPage}
        />
      )}
      <Modal
        open={open}
        title={editing ? '编辑待办' : '新建待办'}
        okText="保存"
        cancelText="取消"
        confirmLoading={busy}
        onOk={submit}
        onCancel={() => {
          if (!busy) setOpen(false);
        }}
      >
        <Form layout="vertical" form={form}>
          <Form.Item
            label="任务名称"
            name="title"
            rules={[
              { required: true, whitespace: true, message: '请输入任务名称' },
              { max: 160, message: '最多 160 个字符' },
            ]}
          >
            <Input maxLength={160} placeholder="输入需要完成的事项" />
          </Form.Item>
          <Form.Item label="任务状态" name="status" rules={[{ required: true }]}>
            <Select options={statuses} />
          </Form.Item>
          <Form.Item label="截止日期" name="dueDate">
            <DatePicker style={{ width: '100%' }} format="YYYY-MM-DD" />
          </Form.Item>
        </Form>
      </Modal>
    </Panel>
  );
}
