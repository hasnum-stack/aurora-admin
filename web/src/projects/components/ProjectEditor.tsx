import { PlusOutlined } from '@ant-design/icons';
import { App, Button, DatePicker, Form, Input, InputNumber, Modal, Select } from 'antd';
import dayjs, { type Dayjs } from 'dayjs';
import { useState } from 'react';
import type { Department, Member } from '@/organization/types';
import { departmentOptions } from '@/organization/utils/departments';
import { statuses } from '@/projects/constants';
import { can, useWorkspace } from '@/store';
import { saveProject } from '../services';
import type { Project, ProjectInput } from '../types';
import styles from './ProjectEditor.module.css';

type EditorProps = {
  project?: Project;
  members: Member[];
  departments: Department[];
  onSaved: () => void;
};
type Fields = Omit<ProjectInput, 'deadline' | 'owner' | 'team'> & { deadline: Dayjs };
const options = (values: readonly string[]) => values.map((value) => ({ label: value, value }));

export function ProjectEditor({ project, members, departments, onSaved }: EditorProps) {
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const { message } = App.useApp();
  const user = useWorkspace((s) => s.user);
  const [form] = Form.useForm<Fields>();
  if (!can(user, project ? 'projects.update' : 'projects.create')) return null;
  const first = members.find((m) => m.id === user?.id) || members[0];
  const defaults: Fields = {
    name: project?.name ?? '',
    departmentId: project?.departmentId ?? first?.departmentId ?? 0,
    ownerId: project?.ownerId ?? first?.id ?? 0,
    status: project?.status ?? '待启动',
    progress: project?.progress ?? 0,
    deadline: project ? dayjs(project.deadline) : dayjs().add(14, 'day'),
  };
  async function submit(values: Fields) {
    if (saving) return;
    setSaving(true);
    try {
      await saveProject(
        {
          ...values,
          name: values.name.trim(),
          deadline: values.deadline.format('YYYY-MM-DD'),
          owner: members.find((m) => m.id === values.ownerId)?.name ?? '',
          team: departments.find((d) => d.id === values.departmentId)?.name ?? '',
        },
        project?.id,
      );
      message.success(project ? '项目已更新' : '项目已创建');
      setOpen(false);
      onSaved();
    } catch (err) {
      message.error(err instanceof Error ? err.message : '保存失败');
    } finally {
      setSaving(false);
    }
  }
  return (
    <>
      {project ? (
        <Button type="link" size="small" onClick={() => setOpen(true)}>
          编辑
        </Button>
      ) : (
        <Button
          type="primary"
          icon={<PlusOutlined />}
          disabled={!members.length}
          onClick={() => setOpen(true)}
        >
          新建项目
        </Button>
      )}
      <Modal
        title={project ? '编辑项目' : '新建项目'}
        open={open}
        destroyOnHidden
        okText={project ? '保存修改' : '创建项目'}
        cancelText="取消"
        confirmLoading={saving}
        onCancel={() => {
          if (!saving) setOpen(false);
        }}
        onOk={() => form.submit()}
      >
        <Form
          form={form}
          layout="vertical"
          initialValues={defaults}
          onFinish={submit}
          preserve={false}
          clearOnDestroy
          className={styles.editForm}
          disabled={saving}
          onValuesChange={(patch) => {
            if (patch.status === '已完成') form.setFieldValue('progress', 100);
            if (patch.status === '待启动') form.setFieldValue('progress', 0);
            if (patch.status === '进行中' && form.getFieldValue('progress') === 100)
              form.setFieldValue('progress', 99);
            if (patch.progress === 100) form.setFieldValue('status', '已完成');
            if (
              patch.progress != null &&
              patch.progress < 100 &&
              (form.getFieldValue('status') === '已完成' ||
                (patch.progress > 0 && form.getFieldValue('status') === '待启动'))
            )
              form.setFieldValue('status', '进行中');
          }}
        >
          <Form.Item
            name="name"
            label="项目名称"
            rules={[{ required: true, whitespace: true, message: '请输入项目名称' }]}
          >
            <Input maxLength={60} placeholder="输入项目名称" showCount />
          </Form.Item>
          <div className={styles.formGrid}>
            <Form.Item name="ownerId" label="项目负责人" rules={[{ required: true }]}>
              <Select
                options={members.map((m) => ({
                  value: m.id,
                  label: `${m.name} · ${m.team}`,
                  disabled: m.status === '停用' && m.id !== project?.ownerId,
                }))}
              />
            </Form.Item>
            <Form.Item name="departmentId" label="所属部门" rules={[{ required: true }]}>
              <Select options={departmentOptions(departments)} />
            </Form.Item>
            <Form.Item name="status" label="项目状态" rules={[{ required: true }]}>
              <Select options={options(statuses)} />
            </Form.Item>
            <Form.Item name="progress" label="完成进度 (%)" rules={[{ required: true }]}>
              <InputNumber min={0} max={100} precision={0} style={{ width: '100%' }} />
            </Form.Item>
          </div>
          <Form.Item name="deadline" label="截止日期" rules={[{ required: true }]}>
            <DatePicker style={{ width: '100%' }} allowClear={false} />
          </Form.Item>
        </Form>
      </Modal>
    </>
  );
}
