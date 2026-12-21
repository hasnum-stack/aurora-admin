import { PlusOutlined, SafetyCertificateOutlined } from '@ant-design/icons';
import { useRequest } from 'ahooks';
import {
  App,
  Button,
  Card,
  Checkbox,
  Form,
  Input,
  Modal,
  Select,
  Space,
  Table,
  Tag,
  Typography,
} from 'antd';
import { useState } from 'react';
import { LoadError } from '@/components/LoadError';
import { PageHeader } from '@/components/PageHeader';
import { Panel } from '@/components/Panel';
import { MockOrganizationNotice } from '@/organization/components/MockOrganizationNotice';
import { scopes } from '@/organization/constants';
import { departmentOptions } from '@/organization/utils/departments';
import { can, useWorkspace } from '@/store';
import {
  deleteRole,
  getPermissions,
  getRoles,
  saveRole,
} from '../../../organization/services/roles';
import type { Grant, OrgRole, Permission, Scope } from '../../../organization/types';
import { getDepartments } from '../departments/services';

export default function Roles() {
  const query = useRequest(getRoles);
  const user = useWorkspace((s) => s.user);
  const [edit, setEdit] = useState<{ role?: OrgRole } | null>(null);
  const [grants, setGrants] = useState<Record<string, Grant>>({});
  const [saving, setSaving] = useState(false);
  const { message, modal } = App.useApp();
  const permissions = useRequest(getPermissions, { ready: !!edit });
  const departments = useRequest(getDepartments, { ready: !!edit });
  const options = departmentOptions(departments.data ?? []);
  function open(role?: OrgRole) {
    setGrants(Object.fromEntries((role?.grants ?? []).map((g) => [g.code, g])));
    setEdit({ role });
  }
  function toggle(p: Permission, checked: boolean) {
    setGrants((last) => {
      const next = { ...last };
      if (checked)
        next[p.code] = { code: p.code, scope: p.scoped ? 'own' : 'all', departmentIds: [] };
      else delete next[p.code];
      return next;
    });
  }
  function setGrant(code: string, scope: Scope, departmentIds: number[] = []) {
    setGrants((last) => ({ ...last, [code]: { code, scope, departmentIds } }));
  }
  async function save(values: { name: string; note?: string }) {
    if (Object.values(grants).some((g) => g.scope === 'custom' && !g.departmentIds.length)) {
      message.warning('请为指定部门范围选择至少一个部门');
      return;
    }
    setSaving(true);
    try {
      await saveRole(
        { name: values.name, note: values.note ?? '', grants: Object.values(grants) },
        edit?.role?.id,
      );
      query.refresh();
      setEdit(null);
      message.success('角色权限已保存');
    } catch (error) {
      message.error((error as Error).message);
    } finally {
      setSaving(false);
    }
  }
  function remove(role: OrgRole) {
    modal.confirm({
      title: `删除「${role.name}」？`,
      content: '已分配给用户的角色不能删除。',
      okText: '删除',
      okButtonProps: { danger: true },
      async onOk() {
        try {
          await deleteRole(role.id);
          query.refresh();
          message.success('已删除角色');
        } catch (error) {
          message.error((error as Error).message);
        }
      },
    });
  }
  return (
    <>
      <PageHeader title="角色管理" subtitle="分别配置可见菜单、可执行动作和每个动作的数据范围。">
        {can(user, 'roles.create') && (
          <Button type="primary" icon={<PlusOutlined />} onClick={() => open()}>
            新建角色
          </Button>
        )}
      </PageHeader>
      <MockOrganizationNotice />
      <Panel
        title={
          <Space>
            <SafetyCertificateOutlined />
            角色列表
          </Space>
        }
      >
        {query.error ? (
          <LoadError error={query.error} retry={query.refresh} />
        ) : (
          <Table<OrgRole>
            rowKey="id"
            loading={query.loading}
            dataSource={query.data}
            scroll={{ x: 630 }}
            columns={[
              {
                title: '角色',
                dataIndex: 'name',
                render: (name, row) => (
                  <Space>
                    {name}
                    {row.protected && <Tag color="blue">内置</Tag>}
                  </Space>
                ),
              },
              { title: '说明', dataIndex: 'note' },
              { title: '授权', key: 'grants', render: (_, row) => `${row.grants.length} 项` },
              {
                title: '操作',
                key: 'actions',
                render: (_, row) => (
                  <Space>
                    {!row.protected && can(user, 'roles.update') && (
                      <Button type="link" onClick={() => open(row)}>
                        编辑授权
                      </Button>
                    )}
                    {!row.protected && can(user, 'roles.delete') && (
                      <Button type="link" danger onClick={() => remove(row)}>
                        删除
                      </Button>
                    )}
                  </Space>
                ),
              },
            ]}
          />
        )}
      </Panel>
      <Modal
        open={!!edit}
        destroyOnHidden
        title={edit?.role ? '编辑角色授权' : '新建角色'}
        width={720}
        footer={null}
        onCancel={() => setEdit(null)}
      >
        {edit && (
          <Form
            layout="vertical"
            initialValues={{ name: edit.role?.name, note: edit.role?.note }}
            onFinish={save}
          >
            <Form.Item name="name" label="角色名称" rules={[{ required: true, whitespace: true }]}>
              <Input maxLength={60} />
            </Form.Item>
            <Form.Item name="note" label="角色说明">
              <Input maxLength={240} />
            </Form.Item>
            {permissions.error && (
              <LoadError error={permissions.error} retry={permissions.refresh} />
            )}
            {departments.error && (
              <LoadError error={departments.error} retry={departments.refresh} />
            )}
            <Space orientation="vertical" size={12} style={{ display: 'flex', marginBottom: 16 }}>
              {(['menu', 'action'] as const).map((kind) => (
                <Card
                  key={kind}
                  size="small"
                  title={kind === 'menu' ? '菜单可见' : '动作与数据范围'}
                >
                  <Space orientation="vertical" size={10} style={{ display: 'flex' }}>
                    {permissions.data
                      ?.filter((p) => p.category === kind && !p.adminOnly)
                      .map((p) => {
                        const grant = grants[p.code];
                        return (
                          <Space key={p.code} wrap>
                            <Checkbox
                              checked={!!grant}
                              onChange={(e) => toggle(p, e.target.checked)}
                            >
                              {p.title}
                            </Checkbox>
                            {grant && p.scoped && (
                              <Select
                                aria-label={`${p.title}范围`}
                                value={grant.scope}
                                style={{ minWidth: 145 }}
                                options={Object.entries(scopes).map(([value, label]) => ({
                                  value,
                                  label,
                                }))}
                                onChange={(scope: Scope) => setGrant(p.code, scope)}
                              />
                            )}
                            {grant?.scope === 'custom' && (
                              <Select
                                mode="multiple"
                                aria-label={`${p.title}指定部门`}
                                value={grant.departmentIds}
                                style={{ minWidth: 180 }}
                                options={options}
                                onChange={(ids) => setGrant(p.code, 'custom', ids)}
                              />
                            )}
                          </Space>
                        );
                      })}
                  </Space>
                </Card>
              ))}
              <Typography.Text type="secondary">
                权限管理操作仅能由内置管理员执行；项目权限按每项动作分别合并多个角色。
              </Typography.Text>
            </Space>
            <Button
              type="primary"
              htmlType="submit"
              loading={saving}
              disabled={!permissions.data || !departments.data}
            >
              保存角色
            </Button>
          </Form>
        )}
      </Modal>
    </>
  );
}
