import { HistoryOutlined } from '@ant-design/icons';
import { Button, Empty, Modal } from 'antd';
import dayjs from 'dayjs';
import { useState } from 'react';
import { Link } from 'react-router';
import { Panel } from '@/components/Panel';
import { readRecentVisits } from '@/layouts/utils/recentVisits';
import { navigation } from '@/router/navigation';
import { isVisiblePage, visibleNavigation } from '@/router/utils/navigation';
import { isMock } from '@/services/client';
import type { User } from '@/store';
import styles from './index.module.css';

function relativeTime(date: string) {
  const mins = dayjs().diff(dayjs(date), 'minute');
  if (mins < 1) return '刚刚';
  if (mins < 60) return `${mins} 分钟前`;
  if (mins < 24 * 60) return `${Math.floor(mins / 60)} 小时前`;
  return dayjs(date).format('MM-DD HH:mm');
}
export function RecentVisits({ user }: { user: User }) {
  const [open, setOpen] = useState(false);
  const items = readRecentVisits(isMock ? 'mock' : 'api', user.id).filter((item) =>
    isVisiblePage(visibleNavigation(navigation, user), item.path),
  );
  const render = (limit: number) =>
    items.length ? (
      <div className={styles.list}>
        {items.slice(0, limit).map((item) => (
          <Link
            to={item.path}
            key={item.path}
            className={styles.item}
            onClick={() => setOpen(false)}
          >
            <span className={styles.icon}>
              <HistoryOutlined />
            </span>
            <strong>{item.label}</strong>
            <small>{relativeTime(item.visitedAt)}</small>
          </Link>
        ))}
      </div>
    ) : (
      <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="暂无访问记录" />
    );
  return (
    <Panel
      title="最近访问"
      extra={
        <Button type="link" onClick={() => setOpen(true)}>
          全部记录
        </Button>
      }
    >
      {render(5)}
      <Modal open={open} title="最近访问" footer={null} onCancel={() => setOpen(false)}>
        {render(20)}
      </Modal>
    </Panel>
  );
}
