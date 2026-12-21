import { CloudDownloadOutlined, ReloadOutlined, SearchOutlined } from '@ant-design/icons';
import { App, Button, Input, type InputRef, Select, Space } from 'antd';
import { useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router';
import { LoadError } from '@/components/LoadError';
import { PageHeader } from '@/components/PageHeader';
import { Panel } from '@/components/Panel';
import { statuses } from '@/projects/constants';
import { useWorkspaceData } from '@/projects/hooks/useWorkspaceData';
import { can, useWorkspace } from '@/store';
import { ProjectEditor } from '../../projects/components/ProjectEditor';
import ProjectTable from '../../projects/components/ProjectTable';
import { getExportProjects } from '../../projects/services';
import type { ProjectQuery } from '../../projects/types';
import { DepartmentChart } from './components/DepartmentChart';
import styles from './list.module.css';
import { exportProjects } from './utils/export';

export default function ProjectList() {
  const [filters, setFilters] = useState<ProjectQuery>({});
  const [page, setPage] = useState(1);
  // Fetch the text/status match set once. Department is a local facet, not a page slice.
  const { q, status, departmentId } = filters;
  const user = useWorkspace((s) => s.user);
  const { message } = App.useApp();
  const [exporting, setExporting] = useState(false);
  const {
    projects: matches,
    members,
    departments: allDepartments,
    error,
    loading,
    refresh,
    retry,
  } = useWorkspaceData({ q, status });
  const usedIds = new Set([
    ...members.map((m) => m.departmentId),
    ...matches.map((p) => p.departmentId),
    departmentId,
  ]);
  const departments = allDepartments.filter((d) => usedIds.has(d.id));
  const projects = departmentId ? matches.filter((p) => p.departmentId === departmentId) : matches;

  async function download() {
    setExporting(true);
    try {
      exportProjects(await getExportProjects(filters));
    } catch (error) {
      message.error((error as Error).message);
    } finally {
      setExporting(false);
    }
  }
  const search = useRef<InputRef>(null);
  const location = useLocation();
  useEffect(() => {
    if (new URLSearchParams(location.search).get('focus') === 'search') search.current?.focus();
  }, [location]);
  function update(patch: ProjectQuery) {
    setFilters({ ...filters, ...patch });
    setPage(1);
  }
  function reset() {
    setPage(1);
    setFilters({});
  }
  return (
    <>
      <PageHeader title="项目管理" subtitle="管理项目、跟踪进度与交付日期。">
        <ProjectEditor
          members={members}
          departments={allDepartments}
          onSaved={() => {
            // Resetting any active filter already refreshes the query.
            reset();
            if (q === undefined && status === undefined) refresh();
          }}
        />
      </PageHeader>
      {!error && (!loading || matches.length > 0) && (
        <div className={styles.chartPanel}>
          <DepartmentChart
            departments={departments}
            matches={matches}
            selected={departmentId}
            onSelect={(departmentId) => update({ departmentId })}
          />
        </div>
      )}
      <Panel
        title="项目列表"
        extra={
          can(user, 'projects.export') && (
            <Button
              icon={<CloudDownloadOutlined />}
              disabled={loading || !!error}
              loading={exporting}
              onClick={download}
            >
              导出 CSV
            </Button>
          )
        }
      >
        <div className={styles.filters}>
          <Input
            ref={search}
            allowClear
            prefix={<SearchOutlined style={{ color: '#8493ad' }} />}
            placeholder="搜索项目名称、编号..."
            value={filters.q ?? ''}
            onChange={(e) => update({ q: e.target.value })}
          />
          <Select
            aria-label="项目状态"
            placeholder="全部状态"
            allowClear
            value={filters.status}
            options={statuses.map((value) => ({ value, label: value }))}
            onChange={(status) => update({ status })}
          />
          <Select
            aria-label="所属部门"
            placeholder="全部部门"
            allowClear
            value={departmentId}
            options={departments.map((d) => ({ value: d.id, label: d.name }))}
            onChange={(departmentId) => update({ departmentId })}
          />
          <Space>
            <Button icon={<ReloadOutlined />} onClick={reset}>
              重置
            </Button>
          </Space>
        </div>
        {error ? (
          <LoadError error={error} retry={retry} />
        ) : (
          <ProjectTable
            projects={projects}
            members={members}
            departments={allDepartments}
            loading={loading}
            refresh={refresh}
            page={page}
            onPageChange={setPage}
          />
        )}
      </Panel>
    </>
  );
}
