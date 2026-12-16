import { DeleteOutlined, EllipsisOutlined, EyeOutlined } from '@ant-design/icons';
import {
  App,
  Badge,
  Button,
  Descriptions,
  Drawer,
  Dropdown,
  Progress,
  Space,
  Table,
  type TableColumnsType,
} from 'antd';
import { useState } from 'react';
import { Person, ProjectMark } from '@/components/Shared';
import type { Department } from '@/galaxy/org/types';
import type { Member } from '@/galaxy/team/service';
import { can, useWorkspace } from '@/stores/workspace';
import styles from '../list.module.css';
import { removeProject } from '../service';
import type { Project, Status } from '../types';
import { ProjectEditor } from './ProjectEditor';

const pageSize = 6;
const colors = {
  进行中: 'processing',
  已完成: 'success',
  待启动: 'default',
  已暂停: 'warning',
} as const;
function StatusBadge({ status }: { status: Status }) {
  return <Badge status={colors[status]} text={status} />;
}
type TableProps = {
  projects: Project[];
  members: Member[];
  departments: Department[];
  refresh: () => void;
  loading: boolean;
  page?: number;
  onPageChange?: (current: number) => void;
};
export default function ProjectTable({
  projects,
  members,
  departments,
  loading,
  refresh,
  page,
  onPageChange,
}: TableProps) {
  const { modal, message } = App.useApp();
  const user = useWorkspace((s) => s.user);
  const edit = can(user, 'projects.update');
  const remove = can(user, 'projects.delete');
  const [selected, setSelected] = useState<string>();
  const detail = projects.find((p) => p.id === selected);
  function confirmDelete(project: Project) {
    modal.confirm({
      title: `删除「${project.name}」？`,
      content: '删除后无法恢复此项目。',
      okText: '删除',
      okButtonProps: { danger: true },
      cancelText: '取消',
      async onOk() {
        try {
          await removeProject(project.id);
          message.success('项目已删除');
          if (page && page > 1 && (page - 1) * pageSize >= projects.length - 1)
            onPageChange?.(page - 1);
          refresh();
        } catch (err) {
          message.error(err instanceof Error ? err.message : '删除失败');
        }
      },
    });
  }
  const columns: TableColumnsType<Project> = [
    {
      title: '项目名称',
      dataIndex: 'name',
      width: 255,
      render: (_, p) => (
        <button type="button" className={styles.projectName} onClick={() => setSelected(p.id)}>
          <ProjectMark color={p.color} />
          <span>
            <b title={p.name}>{p.name}</b>
            <small>{p.code}</small>
          </span>
        </button>
      ),
    },
    {
      title: '负责人',
      dataIndex: 'owner',
      width: 112,
      render: (name: string, p) => (
        <Space size={8}>
          <Person name={name} color={members.find((m) => m.id === p.ownerId)?.color} />
          {name}
        </Space>
      ),
    },
    {
      title: '状态',
      dataIndex: 'status',
      width: 104,
      render: (status) => <StatusBadge status={status} />,
    },
    {
      title: '完成进度',
      dataIndex: 'progress',
      width: 148,
      render: (p: number) => (
        <Progress
          percent={p}
          size="small"
          strokeColor={p === 100 ? '#34a68a' : '#426cf2'}
          style={{ width: 118 }}
        />
      ),
    },
    {
      title: '截止日期',
      dataIndex: 'deadline',
      width: 118,
      sorter: (a, b) => a.deadline.localeCompare(b.deadline),
    },
    {
      title: '操作',
      key: 'action',
      width: 108,
      render: (_, p) =>
        edit || remove ? (
          <Space size={4}>
            <ProjectEditor
              project={p}
              members={members}
              departments={departments}
              onSaved={refresh}
            />
            <Dropdown
              trigger={['click']}
              menu={{
                items: [
                  {
                    key: 'detail',
                    icon: <EyeOutlined />,
                    label: '查看详情',
                    onClick: () => setSelected(p.id),
                  },
                  ...(remove
                    ? [
                        {
                          key: 'delete',
                          icon: <DeleteOutlined />,
                          label: '删除',
                          danger: true,
                          onClick: () => confirmDelete(p),
                        },
                      ]
                    : []),
                ],
              }}
            >
              <Button
                size="small"
                type="text"
                aria-label={`更多操作 ${p.name}`}
                icon={<EllipsisOutlined />}
              />
            </Dropdown>
          </Space>
        ) : (
          <Button type="link" onClick={() => setSelected(p.id)}>
            查看
          </Button>
        ),
    },
  ];
  return (
    <>
      <Table<Project>
        rowKey="id"
        columns={columns}
        dataSource={projects}
        loading={loading}
        pagination={
          page
            ? {
                current: page,
                pageSize,
                onChange: onPageChange,
                showSizeChanger: false,
                showTotal: (t) => `共 ${t} 条`,
              }
            : false
        }
        scroll={{ x: 845 }}
      />
      <Drawer
        title="项目详情"
        open={!!detail}
        size={420}
        onClose={() => setSelected(undefined)}
        extra={
          detail && (
            <ProjectEditor
              project={detail}
              members={members}
              departments={departments}
              onSaved={refresh}
            />
          )
        }
      >
        {detail && (
          <>
            <Space align="start">
              <ProjectMark color={detail.color} />
              <div>
                <h2>{detail.name}</h2>
                <span>{detail.code}</span>
              </div>
            </Space>
            <Descriptions
              style={{ marginTop: 28 }}
              column={1}
              items={[
                { key: 'owner', label: '负责人', children: detail.owner },
                { key: 'team', label: '所属部门', children: detail.team },
                {
                  key: 'status',
                  label: '项目状态',
                  children: <StatusBadge status={detail.status} />,
                },
                { key: 'deadline', label: '截止日期', children: detail.deadline },
                {
                  key: 'progress',
                  label: '完成进度',
                  children: <Progress percent={detail.progress} />,
                },
              ]}
            />
          </>
        )}
      </Drawer>
    </>
  );
}
