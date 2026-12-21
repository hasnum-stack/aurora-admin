import { ArrowRightOutlined } from '@ant-design/icons';
import { Button, Empty, Progress, Space, theme } from 'antd';
import { useNavigate } from 'react-router';
import { LoadError } from '@/components/LoadError';
import { Loading } from '@/components/Loading';
import { PageHeader } from '@/components/PageHeader';
import { Panel } from '@/components/Panel';
import { departmentPath } from '@/organization/utils/departments';
import { useWorkspaceData } from '@/projects/hooks/useWorkspaceData';

export function ProjectReport({ mode }: { mode: 'delivery' | 'capacity' }) {
  const navigate = useNavigate();
  const { token } = theme.useToken();
  const { projects, departments, error, loading, retry } = useWorkspaceData();
  if (error) return <LoadError error={error} retry={retry} />;
  if (loading) return <Loading />;
  const delivery = mode === 'delivery';
  const title = delivery ? '交付进度' : '团队分布';
  const teams = [...new Set(projects.map((p) => p.departmentId))]
    .map((id) => {
      const own = projects.filter((p) => p.departmentId === id);
      const percent = delivery
        ? own.reduce((v, p) => v + p.progress, 0) / own.length
        : (own.length * 100) / projects.length;
      const department = departments.find((d) => d.id === id);
      return {
        id,
        team: department ? departmentPath(departments, department) : own[0].team,
        count: own.length,
        percent: Math.round(percent),
      };
    })
    .sort((a, b) => b.percent - a.percent);
  return (
    <>
      <PageHeader
        title={title}
        subtitle={delivery ? '按部门统计项目平均完成进度。' : '按部门统计项目数及其占比。'}
      >
        <Button
          icon={<ArrowRightOutlined />}
          iconPlacement="end"
          onClick={() => navigate(delivery ? '../capacity' : '../delivery')}
        >
          {delivery ? '查看团队分布' : '查看交付进度'}
        </Button>
      </PageHeader>
      <Panel title={delivery ? '各部门平均进度' : '各部门项目占比'}>
        {teams.length ? (
          <Space orientation="vertical" size={22} style={{ width: '100%' }}>
            {teams.map((t) => (
              <div key={t.id}>
                <Space>
                  <strong>{t.team}</strong>
                  <span style={{ color: 'var(--muted)' }}>{t.count} 个项目</span>
                </Space>
                <Progress
                  percent={t.percent}
                  strokeColor={delivery ? token.colorPrimary : '#37b497'}
                />
              </div>
            ))}
          </Space>
        ) : (
          <Empty description="暂无项目" />
        )}
      </Panel>
    </>
  );
}
