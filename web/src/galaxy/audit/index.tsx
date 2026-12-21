import {
  AuditOutlined,
  CloseCircleOutlined,
  ReloadOutlined,
  SafetyCertificateOutlined,
  SearchOutlined,
} from '@ant-design/icons';
import {
  Alert,
  Button,
  Card,
  DatePicker,
  Empty,
  Form,
  Input,
  Select,
  Table,
  Tag,
  theme,
} from 'antd';
import dayjs from 'dayjs';
import { useEffect, useState } from 'react';
import { actionLabels, moduleLabels, resultLabels } from '@/audit/constants';
import { LoadError } from '@/components/LoadError';
import { PageHeader } from '@/components/PageHeader';
import { Panel } from '@/components/Panel';
import { isMock } from '@/services/client';
import { HttpError } from '@/utils/request';
import type { AuditFilters, AuditLog, AuditPage } from '../../audit/types';
import { labelFor } from '../../audit/utils/diff';
import styles from './audit.module.css';
import { AuditDetail } from './components/AuditDetail';
import { getAuditLogs } from './services';
import { createAuditQuery } from './utils/query';

const columns = (open: (log: AuditLog) => void) => [
  {
    title: '操作人',
    key: 'actorName',
    width: 124,
    render: (_: unknown, row: AuditLog) => (
      <strong className={styles.actor}>{row.actorName || '未知操作人'}</strong>
    ),
  },
  {
    title: '业务模块',
    key: 'module',
    width: 112,
    render: (_: unknown, row: AuditLog) => labelFor(moduleLabels, row.module),
  },
  {
    title: '操作对象',
    key: 'targetName',
    width: 135,
    render: (_: unknown, row: AuditLog) => (
      <span className={styles.wrap}>{row.targetName || row.targetId || '—'}</span>
    ),
  },
  {
    title: '操作内容',
    key: 'message',
    render: (_: unknown, row: AuditLog) => (
      <div className={styles.record}>
        <span>{labelFor(actionLabels, row.action)}</span>
        {row.message && <span className={styles.recordText}>{row.message}</span>}
      </div>
    ),
  },
  {
    title: '结果',
    key: 'result',
    width: 80,
    render: (_: unknown, row: AuditLog) => (
      <Tag
        color={
          row.result === 'success' ? 'success' : row.result === 'failure' ? 'error' : 'default'
        }
      >
        {labelFor(resultLabels, row.result)}
      </Tag>
    ),
  },
  {
    title: '时间',
    key: 'occurredAt',
    width: 167,
    render: (_: unknown, row: AuditLog) => (
      <time className={styles.timestamp} dateTime={row.occurredAt}>
        {dayjs(row.occurredAt).isValid()
          ? dayjs(row.occurredAt).format('YYYY-MM-DD HH:mm:ss')
          : '—'}
      </time>
    ),
  },
  {
    title: '详情',
    key: 'details',
    width: 72,
    fixed: 'right' as const,
    render: (_: unknown, row: AuditLog) => (
      <Button type="link" size="small" onClick={() => open(row)}>
        查看
      </Button>
    ),
  },
];

function options(labels: Record<string, string>) {
  return Object.entries(labels).map(([value, label]) => ({ value, label }));
}

export default function Audit() {
  const { token } = theme.useToken();
  const [form] = Form.useForm<AuditFilters>();
  const [query, setQuery] = useState(() => createAuditQuery({}, 1, 20));
  const [applied, setApplied] = useState<AuditFilters>({});
  const [data, setData] = useState<AuditPage>();
  const [error, setError] = useState<Error>();
  const [loading, setLoading] = useState(true);
  const [detail, setDetail] = useState<AuditLog | null>(null);
  useEffect(() => {
    const abort = new AbortController();
    setLoading(true);
    setError(undefined);
    void getAuditLogs(query, abort.signal).then(
      (page) => {
        if (abort.signal.aborted) return;
        setData(page);
        setLoading(false);
      },
      (reason: unknown) => {
        if (abort.signal.aborted) return;
        if (reason instanceof HttpError && (reason.status === 401 || reason.status === 403)) {
          setDetail(null);
          setData(undefined);
        }
        setError(reason instanceof Error ? reason : new Error('暂时无法加载审计记录'));
        setLoading(false);
      },
    );
    return () => abort.abort();
  }, [query]);
  const apply = (filters: AuditFilters) => {
    const next = createAuditQuery(filters, 1, query.pageSize);
    setApplied(filters);
    setQuery((current) =>
      error || JSON.stringify(current) !== JSON.stringify(next) ? next : current,
    );
  };
  const reset = () => {
    form.resetFields();
    apply({});
  };
  const stats = [
    {
      label: '今日操作',
      note: '记录的全部操作',
      number: data?.stats.today,
      icon: AuditOutlined,
      fg: token.colorPrimary,
      bg: token.colorPrimaryBg,
    },
    {
      label: '失败操作',
      note: '今日记录，同类失败去重',
      number: data?.stats.failed,
      icon: CloseCircleOutlined,
      fg: token.colorErrorText,
      bg: token.colorErrorBg,
    },
    {
      label: '权限变更',
      note: '今日生效的授权与角色变更',
      number: data?.stats.permissionChanges,
      icon: SafetyCertificateOutlined,
      fg: token.colorSuccessText,
      bg: token.colorSuccessBg,
    },
  ];
  return (
    <>
      <PageHeader
        title="操作审计中心"
        subtitle="追踪项目与组织的关键操作，核对谁在何时修改了什么。"
      >
        <span className={styles.localTime}>按本地时间展示</span>
      </PageHeader>
      {isMock && (
        <Alert
          className={styles.mockNotice}
          showIcon
          type="info"
          title="演示数据：展示预置记录与本浏览器的项目操作，不连接真实审计服务。"
        />
      )}
      <section className={styles.stats} aria-label="今日审计概况">
        {stats.map(({ label, note, number, icon: Icon, fg, bg }) => (
          <Card key={label} styles={{ body: { padding: 'var(--panel-padding)' } }}>
            <div className={styles.statHead}>
              <span>{label}</span>
              <span className={styles.statIcon} style={{ color: fg, background: bg }}>
                <Icon aria-hidden />
              </span>
            </div>
            <strong className={styles.statNumber}>{number ?? '—'}</strong>
            <p>{note}</p>
          </Card>
        ))}
      </section>
      <Panel
        title={
          <span className={styles.panelTitle}>
            <AuditOutlined /> 操作记录
          </span>
        }
      >
        <Form<AuditFilters>
          form={form}
          layout="vertical"
          className={styles.filters}
          onFinish={apply}
        >
          <Form.Item name="keyword" label="关键词">
            <Input
              allowClear
              maxLength={80}
              prefix={<SearchOutlined />}
              placeholder="操作人 / 对象"
            />
          </Form.Item>
          <Form.Item name="module" label="业务模块">
            <Select allowClear options={options(moduleLabels)} placeholder="全部模块" />
          </Form.Item>
          <Form.Item name="action" label="操作类型">
            <Select allowClear options={options(actionLabels)} placeholder="全部操作" />
          </Form.Item>
          <Form.Item name="result" label="操作结果">
            <Select allowClear options={options(resultLabels)} placeholder="全部结果" />
          </Form.Item>
          <Form.Item name="range" label="操作日期" className={styles.dateRange}>
            <DatePicker.RangePicker
              style={{ width: '100%' }}
              placeholder={['开始日期', '结束日期']}
            />
          </Form.Item>
          <div className={styles.filterButtons}>
            <Button type="primary" htmlType="submit" icon={<SearchOutlined />}>
              查询
            </Button>
            <Button onClick={reset} icon={<ReloadOutlined />}>
              重置
            </Button>
          </div>
        </Form>
        {error ? (
          <LoadError
            error={error}
            retry={() => setQuery(createAuditQuery(applied, query.page, query.pageSize))}
          />
        ) : (
          <Table<AuditLog>
            rowKey="id"
            columns={columns(setDetail)}
            dataSource={data?.items}
            loading={loading}
            scroll={{ x: 850 }}
            locale={{
              emptyText: (
                <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="没有符合条件的操作记录" />
              ),
            }}
            pagination={{
              current: query.page,
              pageSize: query.pageSize,
              total: data?.total ?? 0,
              showSizeChanger: true,
              pageSizeOptions: [10, 20, 50, 100],
              showTotal: (total) => `共 ${total} 条`,
              onChange: (page, size) =>
                setQuery(createAuditQuery(applied, size === query.pageSize ? page : 1, size)),
            }}
          />
        )}
      </Panel>
      <AuditDetail row={detail} onClose={() => setDetail(null)} />
    </>
  );
}
