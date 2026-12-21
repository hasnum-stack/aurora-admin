import {
  AppstoreOutlined,
  ArrowRightOutlined,
  CalendarOutlined,
  CheckCircleOutlined,
  ClockCircleOutlined,
  TeamOutlined,
} from '@ant-design/icons';
import { Button, Card, Space, theme } from 'antd';
import dayjs from 'dayjs';
import { useNavigate } from 'react-router';
import { LoadError } from '@/components/LoadError';
import { Loading } from '@/components/Loading';
import { PageHeader } from '@/components/PageHeader';
import { Panel } from '@/components/Panel';
import { ProjectEditor } from '@/projects/components/ProjectEditor';
import ProjectTable from '@/projects/components/ProjectTable';
import { statuses } from '@/projects/constants';
import { useWorkspaceData } from '@/projects/hooks/useWorkspaceData';
import { TrendChart } from './components/TrendChart';
import styles from './dashboard.module.css';

// Project statuses are categorical and keep the same meaning across themes.
const palette = ['#416bfa', '#37b497', '#adbee5', '#f2af53'];

export default function Dashboard() {
  const navigate = useNavigate();
  const { token } = theme.useToken();
  const { projects, members, departments, loading, error, retry, refresh } = useWorkspaceData();
  if (error) return <LoadError error={error} retry={retry} />;
  if (loading && !members.length) return <Loading />;
  const counts = statuses.map((status) => projects.filter((p) => p.status === status).length);
  const percent = (count: number) =>
    projects.length ? Math.round((100 * count) / projects.length) : 0;
  const metrics = [
    {
      label: '项目总数',
      value: projects.length,
      icon: <AppstoreOutlined />,
      color: token.colorPrimary,
      sub: `${counts[2]} 个待启动`,
    },
    {
      label: '进行中',
      value: counts[0],
      icon: <ClockCircleOutlined />,
      color: '#c47b20',
      sub: `占全部项目 ${percent(counts[0])}%`,
    },
    {
      label: '已完成',
      value: counts[1],
      icon: <CheckCircleOutlined />,
      color: '#249e83',
      sub: `完成率 ${percent(counts[1])}%`,
    },
    {
      label: '团队成员',
      value: members.length,
      icon: <TeamOutlined />,
      color: '#805bdd',
      sub: `${members.filter((m) => m.status === '在线').length} 人在线`,
    },
  ];
  let total = 0;
  const segments = counts.map((n, i) => {
    const start = total;
    total += (n / Math.max(1, projects.length)) * 100;
    return `${palette[i]} ${start}% ${total}%`;
  });
  return (
    <>
      <PageHeader title="运营概览" subtitle="欢迎回来，以下是今天的工作空间概况。">
        <Space size={18} wrap>
          <span className={styles.date}>
            <CalendarOutlined /> {dayjs().format('YYYY.MM.DD')}
          </span>
          <ProjectEditor members={members} departments={departments} onSaved={refresh} />
        </Space>
      </PageHeader>
      <section className={styles.metrics} aria-label="运营指标">
        {metrics.map((m) => (
          <Card key={m.label} styles={{ body: { padding: 'var(--panel-padding)' } }}>
            <div className={styles.kpiHead}>
              {m.label}
              <span className={styles.icon} style={{ color: m.color, background: `${m.color}15` }}>
                {m.icon}
              </span>
            </div>
            <strong className={styles.value}>{m.value}</strong>
            <span className={styles.note}>{m.sub}</span>
          </Card>
        ))}
      </section>
      <section className={styles.charts} aria-label="统计图表">
        <TrendChart />
        <Panel title="项目状态">
          <div
            className={styles.donut}
            style={{
              background: projects.length ? `conic-gradient(${segments.join(',')})` : '#e5ebf7',
            }}
          >
            <div>
              <b>{projects.length}</b>
              <span>全部项目</span>
            </div>
          </div>
          <div className={styles.labels}>
            {statuses.map((name, i) => (
              <div key={name}>
                <span>
                  <i style={{ background: palette[i] }} />
                  {name}
                </span>
                <strong>{counts[i]}</strong>
              </div>
            ))}
          </div>
        </Panel>
      </section>
      <Panel
        title="近期项目"
        extra={
          <Button
            type="link"
            onClick={() => navigate('/list')}
            iconPlacement="end"
            icon={<ArrowRightOutlined />}
          >
            全部项目
          </Button>
        }
      >
        <ProjectTable
          projects={projects.slice(0, 5)}
          members={members}
          departments={departments}
          loading={loading}
          refresh={refresh}
        />
      </Panel>
    </>
  );
}
