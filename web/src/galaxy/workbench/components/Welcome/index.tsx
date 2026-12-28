import { Avatar, Card } from 'antd';
import dayjs from 'dayjs';
import type { Todo } from '../../types';
import styles from './index.module.css';

export function Welcome({ name, avatar, todos }: { name: string; avatar?: string; todos: Todo[] }) {
  const now = dayjs();
  const weekday = (now.day() + 6) % 7;
  const start = now.startOf('day').subtract(weekday, 'day');
  const pending = todos.filter((item) => item.status === 'pending').length;
  const active = todos.filter((item) => item.status === 'active').length;
  const done = todos.filter(
    (item) =>
      item.status === 'done' && item.completedAt && !dayjs(item.completedAt).isBefore(start),
  ).length;
  const greeting = now.hour() < 12 ? '上午好' : now.hour() < 18 ? '下午好' : '晚上好';
  const stats = [
    { label: '待处理', count: pending },
    { label: '进行中', count: active },
    { label: '本周已完成', count: done },
  ];
  return (
    <Card className={styles.card} styles={{ body: { padding: 'var(--panel-padding)' } }}>
      <div className={styles.row}>
        <div className={styles.greeting}>
          <Avatar
            src={avatar || undefined}
            size={58}
            style={{ background: 'var(--primary)', flexShrink: 0 }}
          >
            {name.slice(0, 1)}
          </Avatar>
          <div>
            <h2>
              {greeting}，{name}
            </h2>
            <p>
              你还有 {pending} 项待办{active > 0 ? `，${active} 项进行中` : ''}。
            </p>
          </div>
        </div>
        <div className={styles.stats}>
          {stats.map((item, i) => (
            <div key={item.label} className={styles.metric}>
              <strong
                style={{ color: i === 0 ? 'var(--primary)' : i === 2 ? '#249e83' : 'var(--ink)' }}
              >
                {String(item.count).padStart(2, '0')}
              </strong>
              <span>{item.label}</span>
            </div>
          ))}
        </div>
      </div>
    </Card>
  );
}
