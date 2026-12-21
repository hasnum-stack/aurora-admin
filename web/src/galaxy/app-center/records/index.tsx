import { EditOutlined, PlusOutlined, SearchOutlined } from '@ant-design/icons';
import type { TableColumnsType } from 'antd';
import {
  Alert,
  App,
  Button,
  Descriptions,
  Drawer,
  Form,
  Input,
  Space,
  Table,
  Tag,
  Typography,
} from 'antd';
import dayjs from 'dayjs';
import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router';
import { LoadError } from '@/components/LoadError';
import { PageHeader } from '@/components/PageHeader';
import { Panel } from '@/components/Panel';
import { appPath, canWrite } from '@/form-apps/utils/apps';
import { fieldsInLayout, firstRows } from '@/form-apps/utils/fields';
import { HttpError } from '@/utils/request';
import { FormRenderer } from '../../../components/FormRenderer';
import { AppBoundary } from '../../../form-apps/components/AppBoundary';
import { MockNotice } from '../../../form-apps/components/AppVisuals';
import { getRows, saveRow } from '../../../form-apps/services';
import type { FormApp, FormRow, RowPage, RowQuery, Values } from '../../../form-apps/types';
import styles from './records.module.css';

type Editor = { kind: 'create'; version: number } | { kind: 'edit' | 'detail'; row: FormRow };

export default function Records() {
  const id = Number(useParams().appId);
  return (
    <AppBoundary appId={id}>
      {(app, refresh) => <RecordSession key={id} app={app} refresh={refresh} />}
    </AppBoundary>
  );
}

function RecordSession({ app, refresh }: { app: FormApp; refresh: () => void }) {
  const { message } = App.useApp();
  const [search, setSearch] = useState('');
  const [query, setQuery] = useState<RowQuery>({ q: '', page: 1, pageSize: 20 });
  const [data, setData] = useState<RowPage>();
  const [failed, setFailed] = useState<Error>();
  const [loading, setLoading] = useState(true);
  const [editor, setEditor] = useState<Editor | null>(null);
  const id = app.id;
  const writable = canWrite(app);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setFailed(undefined);
    void getRows(id, query, controller.signal).then(
      (result) => {
        if (!controller.signal.aborted) {
          setData(result);
          setLoading(false);
        }
      },
      (reason: Error) => {
        if (!controller.signal.aborted) {
          setData(undefined);
          setFailed(reason);
          setLoading(false);
          if (reason instanceof HttpError && [401, 403, 404].includes(reason.status))
            setEditor(null);
        }
      },
    );
    return () => controller.abort();
  }, [id, query]);

  const columns: TableColumnsType<FormRow> = [
    ...fieldsInLayout(app.fields, app.layout).map(({ id: fieldId, label }) => ({
      title: label,
      key: fieldId,
      width: 170,
      ellipsis: true,
      render: (_: unknown, row: FormRow) => row.values[fieldId] ?? '—',
    })),
    {
      title: '表单版本',
      key: 'version',
      width: 100,
      render: (_, row) => <Tag>V{row.version}</Tag>,
    },
    {
      title: '记录更新时间',
      key: 'updatedAt',
      width: 160,
      render: (_, row) => dayjs(row.updatedAt).format('YYYY-MM-DD HH:mm'),
    },
    {
      title: '操作',
      key: 'operations',
      width: writable ? 138 : 76,
      fixed: 'right',
      render: (_, row) => (
        <Space size={0}>
          <Button type="link" size="small" onClick={() => setEditor({ kind: 'detail', row })}>
            详情
          </Button>
          {writable && (
            <Button type="link" size="small" onClick={() => setEditor({ kind: 'edit', row })}>
              编辑
            </Button>
          )}
        </Space>
      ),
    },
  ];
  const requery = () => setQuery((previous) => ({ ...previous }));
  return (
    <>
      <PageHeader title={app.name} subtitle={app.description || '按已发布的表单结构管理应用记录。'}>
        <Space wrap>
          {app.access === 'manage' && (
            <Link to={`${appPath(id)}/design`}>
              <EditOutlined /> 表单设计
            </Link>
          )}
          {writable && (
            <Button
              type="primary"
              icon={<PlusOutlined />}
              onClick={() => setEditor({ kind: 'create', version: app.version })}
            >
              新增记录
            </Button>
          )}
        </Space>
      </PageHeader>
      <MockNotice />
      <Panel
        title={
          <Space>
            数据列表<Tag color="processing">当前表单 V{app.version}</Tag>
          </Space>
        }
        extra={
          <Input.Search
            aria-label="搜索记录"
            value={search}
            onChange={({ target }) => setSearch(target.value)}
            placeholder="搜索表单内容"
            allowClear
            maxLength={160}
            enterButton={
              <>
                <SearchOutlined /> 查询
              </>
            }
            onSearch={(q) => setQuery((previous) => ({ ...previous, q: q.trim(), page: 1 }))}
          />
        }
      >
        {failed ? (
          <LoadError error={failed} retry={requery} />
        ) : (
          <Table<FormRow>
            rowKey="id"
            loading={loading}
            dataSource={data?.items}
            columns={columns}
            scroll={{ x: Math.max(640, app.fields.length * 170 + 398) }}
            locale={{ emptyText: '暂无记录' }}
            pagination={{
              current: query.page,
              pageSize: query.pageSize,
              total: data?.total ?? 0,
              showTotal: (total) => `共 ${total} 条记录`,
              showSizeChanger: true,
              pageSizeOptions: [10, 20, 50, 100],
              onChange: (page, pageSize) =>
                setQuery((previous) => ({
                  ...previous,
                  page: pageSize === previous.pageSize ? page : 1,
                  pageSize,
                })),
            }}
          />
        )}
      </Panel>
      {editor && (editor.kind === 'detail' || writable) && (
        <RecordEditor
          app={app}
          editor={editor}
          close={() => setEditor(null)}
          saved={(creating) => {
            message.success(creating ? '记录已新增' : '记录已更新');
            setEditor(null);
            if (creating) {
              setSearch('');
              setQuery((prev) => ({ ...prev, page: 1, q: '' }));
            } else requery();
          }}
          refresh={() => {
            refresh();
            requery();
          }}
        />
      )}
    </>
  );
}

function RecordEditor({
  app,
  editor,
  close,
  saved,
  refresh,
}: {
  app: FormApp;
  editor: Editor;
  close: () => void;
  saved: (creating: boolean) => void;
  refresh: () => void;
}) {
  const [form] = Form.useForm<Values>();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string>();
  const [conflict, setConflict] = useState(false);
  const creating = editor.kind === 'create';
  const detail = editor.kind === 'detail';
  // Snapshot schema when opening this drawer; only load new schema by reopening.
  const [layout] = useState(creating ? app.layout : editor.row.layout);
  const [fields] = useState(creating ? app.fields : editor.row.fields);
  const row = creating ? undefined : editor.row;
  const version = creating ? editor.version : editor.row.version;
  const stale = conflict || (creating && editor.version !== app.version);

  async function submit(values: Values) {
    setSaving(true);
    setError(undefined);
    try {
      await saveRow(app.id, version, firstRows(values, fields), row);
      saved(creating);
    } catch (reason) {
      if (reason instanceof HttpError && reason.status === 409) {
        setConflict(true);
        refresh();
      } else if (reason instanceof HttpError && [401, 403, 404].includes(reason.status)) {
        close();
        refresh();
        return;
      }
      setError((reason as Error).message);
    } finally {
      setSaving(false);
    }
  }
  return (
    <Drawer
      open
      onClose={() => !saving && close()}
      size={540}
      title={`${detail ? '记录详情' : creating ? '新增记录' : '编辑记录'} · ${app.name}`}
      extra={
        !detail && (
          <Button type="primary" loading={saving} disabled={stale} onClick={() => form.submit()}>
            保存记录
          </Button>
        )
      }
    >
      {stale && (
        <Alert
          className={styles.notice}
          type="warning"
          showIcon
          title="表单版本或记录已更新，请关闭后重新打开。"
        />
      )}
      {error && <Alert className={styles.notice} type="error" showIcon title={error} />}
      <div className={styles.editorMeta}>
        <Tag color="processing">表单版本 V{version}</Tag>
        {row && (
          <Typography.Text type="secondary">创建人：{row.creatorName || '—'}</Typography.Text>
        )}
      </div>
      {detail && row ? (
        <Descriptions
          bordered
          column={1}
          size="small"
          items={fieldsInLayout(fields, layout).map((field) => ({
            key: field.id,
            label: field.label,
            children: <span className={styles.recordValue}>{row.values[field.id] ?? '—'}</span>,
          }))}
        />
      ) : (
        <FormRenderer
          fields={fields}
          layout={layout}
          form={form}
          initialValues={row?.values}
          disabled={saving || stale}
          onFinish={submit}
        />
      )}
    </Drawer>
  );
}
