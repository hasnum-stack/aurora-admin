import { Card } from 'antd';
import type { ReactNode } from 'react';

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
