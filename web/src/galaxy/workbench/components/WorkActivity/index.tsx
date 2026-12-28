import { useRequest } from 'ahooks';
import { Button, Empty, Spin } from 'antd';
import { Link } from 'react-router';
import { Panel } from '@/components/Panel';
import { Person } from '@/components/Person';
import { getWorkActivity } from '../../services';
import styles from './index.module.css';

export function WorkActivity() {
  const { data, loading, error, refresh } = useRequest(getWorkActivity);
  return (
    <Panel title="工作动态" extra={<Link to="/activity">更多动态 ›</Link>}>
      {error ? (
        <div className={styles.error}>
          加载失败{' '}
          <Button onClick={refresh} size="small">
            重试
          </Button>
        </div>
      ) : loading ? (
        <Spin />
      ) : data?.length ? (
        <div className={styles.list}>
          {Array.from(new Map(data.map((item) => [JSON.stringify(item), item])).values())
            .slice(0, 3)
            .map((item) => (
              <div key={JSON.stringify(item)} className={styles.row}>
                <Person name={item.name} color={item.color} size={32} />
                <span className={styles.text}>
                  <strong>{item.name}</strong> {item.action}
                </span>
                <small>{item.time}</small>
              </div>
            ))}
        </div>
      ) : (
        <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="暂无工作动态" />
      )}
    </Panel>
  );
}
