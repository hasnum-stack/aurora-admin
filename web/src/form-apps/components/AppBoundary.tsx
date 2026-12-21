import { Button, Result } from 'antd';
import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { LoadError } from '@/components/LoadError';
import { Loading } from '@/components/Loading';
import { useAppCatalog } from '@/form-apps/store';
import type { FormApp } from '../types';

export function AppBoundary({
  appId,
  requireManage,
  children,
}: {
  appId: number;
  requireManage?: boolean;
  children: (app: FormApp, refresh: () => void) => ReactNode;
}) {
  const { data, error, loading, refresh } = useAppCatalog();
  const entry = data?.apps.find((app) => app.id === appId);
  if (error) return <LoadError error={error} retry={refresh} />;
  if (!data || (!entry && loading)) return <Loading />;
  if (!entry || (requireManage && entry.access !== 'manage')) {
    return (
      <Result
        status="403"
        title="应用不可访问"
        subTitle="请确认该应用已发布，且当前角色有应用权限。"
        extra={<Link to="/apps">返回应用中心</Link>}
      />
    );
  }
  if (!requireManage && !entry.version) {
    return (
      <Result
        status="info"
        title="应用尚未发布"
        subTitle="请先发布动态表单，再开始填写记录。"
        extra={
          <Link to={`/apps/${appId}/design`}>
            <Button type="primary">继续设计</Button>
          </Link>
        }
      />
    );
  }
  return children(entry, refresh);
}
