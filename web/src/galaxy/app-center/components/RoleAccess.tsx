import { useRequest } from 'ahooks';
import { Alert, App, Button, Drawer, Select, Space, Table, Tag, Typography } from 'antd';
import { useState } from 'react';
import { LoadError } from '@/components/LoadError';
import { getRoles } from '@/organization/services/roles';
import type { OrgRole } from '@/organization/types';
import { HttpError } from '@/utils/request';
import { updateGrants } from '../../../form-apps/services';
import type { AppGrant, FormApp } from '../../../form-apps/types';

const levels = [
  { value: 'none', label: '无权访问' },
  { value: 'read', label: '仅查看' },
  { value: 'write', label: '查看和填写' },
];
const isManager = (role: OrgRole) =>
  role.protected && (role.id === 1 || role.grants.some((grant) => grant.code === 'roles.update'));

export function RoleAccess({
  app,
  onClose,
  onSaved,
}: {
  app: FormApp;
  onClose: () => void;
  onSaved: () => void;
}) {
  const { data, error, loading, refresh } = useRequest(getRoles);
  const { message } = App.useApp();
  const [base] = useState(app);
  const [grants, setGrants] = useState<AppGrant[]>(app.grants ?? []);
  const [saving, setSaving] = useState(false);
  const [conflict, setConflict] = useState(false);
  const stale = base.revision !== app.revision || conflict;
  async function save() {
    setSaving(true);
    try {
      await updateGrants(base, grants);
      onSaved();
      onClose();
      message.success('角色授权已保存');
    } catch (error) {
      if (error instanceof HttpError && error.status === 409) {
        setConflict(true);
        onSaved();
      }
      message.error((error as Error).message);
    } finally {
      setSaving(false);
    }
  }
  return (
    <Drawer
      title={`角色授权 · ${app.name}`}
      placement="right"
      size={520}
      open
      onClose={() => !saving && onClose()}
      extra={
        <Button type="primary" disabled={stale || !data || !!error} loading={saving} onClick={save}>
          保存授权
        </Button>
      }
    >
      <Space orientation="vertical" size={12} style={{ display: 'flex' }}>
        <Alert
          showIcon
          type="info"
          title="权限属于应用，与菜单位置无关。"
          description="没有授权的角色既看不见入口，也无法读取接口。第一版授权覆盖该应用全部记录；填写权限包含编辑与查看，不包含管理权限。"
        />
        {stale && <Alert type="warning" showIcon title="应用在别处更新了，请重新打开授权面板。" />}
        {error ? (
          <LoadError error={error} retry={refresh} />
        ) : (
          <Table<OrgRole>
            size="small"
            rowKey="id"
            pagination={false}
            dataSource={data}
            loading={loading}
            columns={[
              {
                title: '角色',
                dataIndex: 'name',
                render: (value: string, role) => (
                  <Space wrap>
                    <Typography.Text strong>{value}</Typography.Text>
                    {role.protected && <Tag>内置</Tag>}
                  </Space>
                ),
              },
              {
                title: '应用权限',
                key: 'access',
                width: 160,
                render: (_, role) =>
                  isManager(role) ? (
                    <Tag color="processing">默认管理</Tag>
                  ) : (
                    <Select
                      aria-label={`${role.name}应用权限`}
                      style={{ width: '100%' }}
                      options={levels}
                      value={grants.find((grant) => grant.roleId === role.id)?.access ?? 'none'}
                      disabled={saving || stale}
                      onChange={(access: 'none' | AppGrant['access']) =>
                        setGrants((last) => [
                          ...last.filter((grant) => grant.roleId !== role.id),
                          ...(access === 'none' ? [] : [{ roleId: role.id, access }]),
                        ])
                      }
                    />
                  ),
              },
            ]}
          />
        )}
      </Space>
    </Drawer>
  );
}
