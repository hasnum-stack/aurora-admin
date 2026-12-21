import { ApartmentOutlined, PlusOutlined } from '@ant-design/icons';
import { useRequest } from 'ahooks';
import { App, Button, Form, Input, InputNumber, Modal, Select, Space, Table } from 'antd';
import { useState } from 'react';
import { LoadError } from '@/components/LoadError';
import { Loading } from '@/components/Loading';
import { PageHeader } from '@/components/PageHeader';
import { Panel } from '@/components/Panel';
import { MockOrganizationNotice } from '@/organization/components/MockOrganizationNotice';
import { departmentOptions } from '@/organization/utils/departments';
import { can, useWorkspace } from '@/store';
import type { Department, DepartmentInput } from '../../../organization/types';
import { deleteDepartment, getDepartments, saveDepartment } from './services';

type Row = Department & { children?: Row[] };
function tree(items: Department[], parentId: number | null = null): Row[] {
  return items
    .filter((item) => item.parentId === parentId)
    .sort((a, b) => a.position - b.position || a.id - b.id)
    .map((item) => {
      const children = tree(items, item.id);
      return { ...item, ...(children.length ? { children } : {}) };
    });
}

export default function Departments() {
  const query = useRequest(getDepartments);
  const user = useWorkspace((s) => s.user);
  const { modal, message } = App.useApp();
  const [edit, setEdit] = useState<{ department?: Department; parentId?: number } | null>(null);
  const [saving, setSaving] = useState(false);
  const items = query.data ?? [];
  const fields = edit?.department;
  async function save(input: DepartmentInput) {
    setSaving(true);
    try {
      await saveDepartment({ ...input, parentId: input.parentId ?? null }, fields?.id);
      query.refresh();
      setEdit(null);
      message.success('已保存部门');
    } catch (error) {
      message.error((error as Error).message);
    } finally {
      setSaving(false);
    }
  }
  function remove(row: Department) {
    modal.confirm({
      title: `删除「${row.name}」？`,
      content: '仍有关联的部门不能删除。',
      okText: '删除',
      okButtonProps: { danger: true },
      async onOk() {
        try {
          await deleteDepartment(row.id);
          query.refresh();
          message.success('已删除部门');
        } catch (error) {
          message.error((error as Error).message);
        }
      },
    });
  }
  return (
    <>
      <PageHeader title="部门管理" subtitle="维护组织层级、下属部门和显示顺序。">
        {can(user, 'departments.create') && (
          <Button type="primary" icon={<PlusOutlined />} onClick={() => setEdit({})}>
            新建部门
          </Button>
        )}
      </PageHeader>
      <MockOrganizationNotice />
      <Panel
        title={
          <Space>
            <ApartmentOutlined />
            组织结构
          </Space>
        }
      >
        {query.error ? (
          <LoadError error={query.error} retry={query.refresh} />
        ) : query.loading && !query.data ? (
          <Loading />
        ) : (
          <Table<Row>
            rowKey="id"
            pagination={false}
            loading={query.loading}
            dataSource={tree(items)}
            expandable={{ defaultExpandAllRows: true }}
            scroll={{ x: 600 }}
            columns={[
              { title: '部门名称', dataIndex: 'name', width: 250 },
              { title: '排序', dataIndex: 'position', width: 110 },
              {
                title: '操作',
                key: 'actions',
                render: (_, row) => (
                  <Space wrap>
                    {can(user, 'departments.create') && (
                      <Button type="link" onClick={() => setEdit({ parentId: row.id })}>
                        新建下级
                      </Button>
                    )}
                    {can(user, 'departments.update') && (
                      <Button type="link" onClick={() => setEdit({ department: row })}>
                        编辑
                      </Button>
                    )}
                    {can(user, 'departments.delete') && (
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
        title={fields ? '编辑部门' : '新建部门'}
        footer={null}
        onCancel={() => setEdit(null)}
      >
        {edit && (
          <Form<DepartmentInput>
            layout="vertical"
            onFinish={save}
            initialValues={{
              name: fields?.name,
              parentId: fields?.parentId ?? edit.parentId ?? undefined,
              position: fields?.position ?? 0,
            }}
          >
            <Form.Item name="name" label="部门名称" rules={[{ required: true, whitespace: true }]}>
              <Input maxLength={60} />
            </Form.Item>
            <Form.Item name="parentId" label="上级部门">
              <Select
                allowClear
                placeholder="留空表示顶级"
                options={departmentOptions(items).filter((d) => d.value !== fields?.id)}
              />
            </Form.Item>
            <Form.Item name="position" label="排序（数字小的靠前）" rules={[{ required: true }]}>
              <InputNumber min={0} max={100000} precision={0} />
            </Form.Item>
            <Button type="primary" htmlType="submit" loading={saving}>
              保存部门
            </Button>
          </Form>
        )}
      </Modal>
    </>
  );
}
