import { SearchOutlined } from '@ant-design/icons';
import { useRequest } from 'ahooks';
import { Badge, Input, Space, Table } from 'antd';
import { useState } from 'react';
import { LoadError } from '@/components/LoadError';
import { PageHeader } from '@/components/PageHeader';
import { Panel } from '@/components/Panel';
import { Person } from '@/components/Person';
import { getTeam } from '@/organization/services/team';
import type { Member } from '@/organization/types';

export default function Team() {
  const [query, setQuery] = useState('');
  const { data = [], loading, error, refresh } = useRequest(getTeam);
  if (error) return <LoadError error={error} retry={refresh} />;
  const rows = data.filter((p) =>
    [p.name, p.team, p.email, p.role].some((s) =>
      s.toLowerCase().includes(query.trim().toLowerCase()),
    ),
  );
  return (
    <>
      <PageHeader title="团队成员" subtitle="查看成员角色、所属部门与联系方式。" />
      <Panel title="成员列表">
        <Input
          allowClear
          prefix={<SearchOutlined />}
          placeholder="搜索成员"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          style={{ maxWidth: 300, marginBottom: 18 }}
        />
        <Table<Member>
          rowKey="email"
          dataSource={rows}
          loading={loading}
          pagination={false}
          scroll={{ x: 680 }}
          columns={[
            {
              title: '成员',
              dataIndex: 'name',
              render: (name, p) => (
                <Space>
                  <Person name={name} color={p.color} />
                  <b>{name}</b>
                </Space>
              ),
            },
            { title: '职位', dataIndex: 'role' },
            { title: '部门', dataIndex: 'team' },
            { title: '邮箱', dataIndex: 'email' },
            {
              title: '状态',
              dataIndex: 'status',
              render: (s) => <Badge status={s === '在线' ? 'success' : 'default'} text={s} />,
            },
          ]}
        />
      </Panel>
    </>
  );
}
