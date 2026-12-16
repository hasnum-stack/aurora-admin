import { AppstoreOutlined, ReloadOutlined } from '@ant-design/icons';
import { Avatar, Button, Card, Result, Spin } from 'antd';
import type { ReactNode } from 'react';
import styles from './Shared.module.css';

export function Brand({ compact = false }: { compact?: boolean }) {
  return (
    <div className={styles.brand}>
      <span className={styles.symbol} aria-hidden>
        <i />
        <i />
        <i />
      </span>
      {!compact && (
        <div>
          <strong>AURORA</strong>
          <small>OPERATIONS STUDIO</small>
        </div>
      )}
    </div>
  );
}

export function PageHeader({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle?: string;
  children?: ReactNode;
}) {
  return (
    <div className={styles.pageHeader}>
      <div>
        <h1>{title}</h1>
        {subtitle && <p>{subtitle}</p>}
      </div>
      {children}
    </div>
  );
}

export function Panel({
  title,
  extra,
  children,
}: {
  title: ReactNode;
  extra?: ReactNode;
  children: ReactNode;
}) {
  return (
    <Card
      title={title}
      extra={extra}
      styles={{
        root: { minWidth: 0, boxShadow: '0 2px 5px #152b5705' },
        header: { paddingInline: 'var(--panel-padding)' },
        body: { padding: 'var(--panel-padding)' },
      }}
    >
      {children}
    </Card>
  );
}
export function Person({
  name,
  color,
  size = 28,
}: {
  name: string;
  color?: string;
  size?: number;
}) {
  return (
    <Avatar
      size={size}
      style={{ background: color ?? '#68819c', fontWeight: 600, fontSize: size < 32 ? 11 : 14 }}
    >
      {name.slice(0, 1)}
    </Avatar>
  );
}
export function ProjectMark({ color }: { color: string }) {
  return (
    <span className={styles.projectMark} style={{ background: `${color}16`, color }}>
      <AppstoreOutlined />
    </span>
  );
}
export function Loading() {
  return (
    <div role="status" className={styles.loading}>
      <Spin />
      正在加载…
    </div>
  );
}
export function LoadError({ error, retry }: { error: Error; retry: () => void }) {
  return (
    <Result
      status="warning"
      title="加载失败"
      subTitle={error.message}
      extra={
        <Button icon={<ReloadOutlined />} onClick={retry}>
          重试
        </Button>
      }
    />
  );
}
