import { Alert, Button, Empty, Spin, Table } from 'antd';
import dayjs from 'dayjs';
import { useCallback, useEffect, useRef, useState } from 'react';
import { isMock } from '@/services/client';
import { readLoginHistory } from '../../services';
import type { LoginRecord } from '../../types';
import { deviceLabel } from '../../utils/device';
import styles from './index.module.css';

export function LoginHistory() {
  const [rows, setRows] = useState<LoginRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const scope = useRef<AbortController | undefined>(undefined);
  const reload = useCallback(() => {
    scope.current?.abort();
    const controller = new AbortController();
    scope.current = controller;
    setLoading(true);
    setError('');
    void readLoginHistory(controller.signal)
      .then((value) => {
        if (!controller.signal.aborted) setRows(value);
      })
      .catch((err: unknown) => {
        if (!controller.signal.aborted) setError(err instanceof Error ? err.message : '读取失败');
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
  }, []);
  useEffect(() => {
    reload();
    return () => scope.current?.abort();
  }, [reload]);
  return (
    <>
      <div className={styles.header}>
        <div>
          <h2>登录记录</h2>
          <p>最多保留最近 50 次成功登录记录。</p>
        </div>
        <Button disabled={loading} onClick={reload}>
          刷新
        </Button>
      </div>
      {isMock && (
        <Alert
          type="info"
          showIcon
          title="只显示此浏览器中的演示登录记录，不是真实账号安全日志。"
          className={styles.notice}
        />
      )}
      {error ? (
        <Alert title={error} type="error" showIcon />
      ) : loading ? (
        <Spin />
      ) : (
        <Table<LoginRecord>
          rowKey="id"
          dataSource={rows}
          size="middle"
          pagination={{ pageSize: 10, hideOnSinglePage: true }}
          scroll={{ x: 340 }}
          locale={{ emptyText: <Empty description="暂无登录记录" /> }}
          columns={[
            {
              title: '登录时间',
              dataIndex: 'loggedAt',
              render: (value: string) => dayjs(value).format('YYYY-MM-DD HH:mm:ss'),
            },
            {
              title: '浏览器与系统',
              dataIndex: 'userAgent',
              render: (value: string) => deviceLabel(value),
            },
          ]}
        />
      )}
    </>
  );
}
