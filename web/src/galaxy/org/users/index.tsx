import { PlusOutlined, UserOutlined } from '@ant-design/icons';
import { useRequest } from 'ahooks';
import { App, Button, Form, Input, Modal, Select, Space, Switch, Table, Tag } from 'antd';
import { useState } from 'react';
import { LoadError } from '@/components/LoadError';
import { PageHeader } from '@/components/PageHeader';
import { Panel } from '@/components/Panel';
import { MockOrganizationNotice } from '@/organization/components/MockOrganizationNotice';
import { departmentOptions } from '@/organization/utils/departments';
import { can, useWorkspace } from '@/store';
import { getRoles } from '../../../organization/services/roles';
import type { OrgUser, UserInput } from '../../../organization/types';
import { getDepartments } from '../departments/services';
import { getUsers, saveUser } from './services';

export default function Users() {
  const current = useWorkspace((s) => s.user);
  const query = useRequest(getUsers);
  const departmentQuery = useRequest(getDepartments, { ready: can(current, 'departments.read') });
  const roleQuery = useRequest(getRoles, { ready: can(current, 'roles.read') });
  const { message } = App.useApp();
  const [edit, setEdit] = useState<{ user?: OrgUser } | null>(null);
  const [saving, setSaving] = useState(false);
  const [search, setSearch] = useState('');
  const selected = edit?.user;
  const options = departmentOptions(departmentQuery.data ?? []);
  const roles = roleQuery.data ?? [];
  const users = query.data?.filter((row) =>
    `${row.name} ${row.username}`.toLowerCase().includes(search.trim().toLowerCase()),
  );
  async function save(values: UserInput) {
    setSaving(true);
    try {
      await saveUser(values, selected?.id);
      query.refresh();
      setEdit(null);
      message.success('已保存用户');
    } catch (error) {
      message.error((error as Error).message);
    } finally {
      setSaving(false);
    }
  }
  return (
    <>
      <PageHeader title="用户管理" subtitle="新增账号、调整所属部门、分配多个角色或停用登录。">
        {can(current, 'users.create') && (
          <Button type="primary" icon={<PlusOutlined />} onClick={() => setEdit({})}>
            新建用户
          </Button>
        )}
      </PageHeader>
      <MockOrganizationNotice />
      <Panel
        title={
          <Space>
            <UserOutlined />
            用户列表
          </Space>
        }
        extra={
          <Input.Search
            aria-label="搜索用户"
            placeholder="姓名或账号"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            allowClear
          />
        }
      >
        {query.error ? (
          <LoadError error={query.error} retry={query.refresh} />
        ) : (
          <Table<OrgUser>
            rowKey="id"
            loading={query.loading}
            dataSource={users}
            scroll={{ x: 770 }}
            columns={[
              { title: '姓名', dataIndex: 'name' },
              { title: '登录账号', dataIndex: 'username' },
              {
                title: '所属部门',
                dataIndex: 'departmentId',
                render: (id: number) => options.find((d) => d.value === id)?.label ?? id,
              },
              {
                title: '角色',
                dataIndex: 'roleIds',
                render: (ids: number[]) =>
                  ids.length
                    ? ids.map((id) => (
                        <Tag key={id}>{roles.find((r) => r.id === id)?.name ?? id}</Tag>
                      ))
                    : '无',
              },
              {
                title: '账号状态',
                key: 'status',
                render: (_, row) => (
                  <Tag color={row.enabled && row.hasPassword ? 'green' : 'default'}>
                    {!row.enabled ? '已停用' : row.hasPassword ? '已启用' : '未设密码'}
                  </Tag>
                ),
              },
              {
                title: '操作',
                key: 'action',
                render: (_, row) =>
                  can(current, 'users.update') && (
                    <Button type="link" onClick={() => setEdit({ user: row })}>
                      编辑用户
                    </Button>
                  ),
              },
            ]}
          />
        )}
      </Panel>
      <Modal
        open={!!edit}
        destroyOnHidden
        title={selected ? '编辑用户' : '新建用户'}
        footer={null}
        onCancel={() => setEdit(null)}
      >
        {edit && (
          <Form<UserInput>
            layout="vertical"
            initialValues={selected ?? { enabled: true, roleIds: [] }}
            onFinish={save}
          >
            <Form.Item name="name" label="姓名" rules={[{ required: true, whitespace: true }]}>
              <Input maxLength={60} />
            </Form.Item>
            <Form.Item
              name="username"
              label="登录账号"
              rules={[
                {
                  required: true,
                  pattern: /^[a-z][a-z0-9._-]{2,39}$/,
                  message: '以小写字母开头，可用数字、点、下划线或中杠，3 至 40 位',
                },
              ]}
            >
              <Input autoComplete="off" />
            </Form.Item>
            <Form.Item
              name="password"
              label={selected ? '新密码（留空不修改）' : '初始密码'}
              rules={[{ required: !selected }, { min: 10, max: 72 }]}
            >
              <Input.Password autoComplete="new-password" />
            </Form.Item>
            <Form.Item name="departmentId" label="所属部门" rules={[{ required: true }]}>
              <Select options={options} />
            </Form.Item>
            <Form.Item name="roleIds" label="分配角色">
              <Select
                mode="multiple"
                options={roles.map((r) => ({ value: r.id, label: r.name }))}
              />
            </Form.Item>
            <Form.Item name="enabled" label="允许登录" valuePropName="checked">
              <Switch />
            </Form.Item>
            <Button
              type="primary"
              htmlType="submit"
              loading={saving}
              disabled={!departmentQuery.data || !roleQuery.data}
            >
              保存用户
            </Button>
          </Form>
        )}
      </Modal>
    </>
  );
}
