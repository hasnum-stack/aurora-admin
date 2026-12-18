import {
  ArrowDownOutlined,
  ArrowLeftOutlined,
  ArrowUpOutlined,
  DeleteOutlined,
  EyeOutlined,
  RocketOutlined,
  SaveOutlined,
} from '@ant-design/icons';
import {
  Alert,
  App,
  Button,
  Card,
  Form,
  Input,
  Modal,
  Select,
  Space,
  Switch,
  Typography,
} from 'antd';
import { useRef, useState } from 'react';
import { Link, useBlocker, useParams } from 'react-router';
import { PageHeader } from '@/components/Shared';
import { HttpError } from '@/utils/request';
import styles from './apps.module.css';
import { AppBoundary } from './boundary';
import { FieldCanvas, FieldPaletteButton, FormDesignerDrag } from './designerDrag';
import {
  addField,
  appIcons,
  appPath,
  createLayout,
  fieldLabels,
  fieldsInLayout,
  maxFields,
  moveItem,
  normalizeFields,
} from './model';
import { FormRenderer, fieldTypes, registry } from './registry';
import { publishApp, saveDraft } from './service';
import type { AppDraft, Field, FieldType, FormApp } from './types';
import { AppIcon, MockNotice, VersionTag } from './visuals';

export default function Designer() {
  const appId = Number(useParams().appId);
  return (
    <AppBoundary appId={appId} requireManage>
      {(app, refresh) => (
        <FormDesignerDrag key={app.id}>
          <DesignSession initial={app} refresh={refresh} latest={app} />
        </FormDesignerDrag>
      )}
    </AppBoundary>
  );
}
function DesignSession({
  initial,
  latest,
  refresh,
}: {
  initial: FormApp;
  latest: FormApp;
  refresh: () => void;
}) {
  const { message } = App.useApp();
  const [app, setApp] = useState(initial);
  const [draft, setDraft] = useState<AppDraft>({
    name: app.name,
    description: app.description,
    icon: app.icon,
    draft: app.draft ?? [],
    draftLayout: app.draftLayout ?? createLayout(app.draft ?? []),
  });
  const [current, setCurrent] = useState<string | undefined>(
    draft.draftLayout.children[0]?.fieldId,
  );
  const [dirty, setDirty] = useState(false);
  const [preview, setPreview] = useState(false);
  const [publish, setPublish] = useState(false);
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);
  const [failure, setFailure] = useState<string>();
  const blocker = useBlocker(dirty || saving);
  const ordered = fieldsInLayout(draft.draft, draft.draftLayout);
  const selected = draft.draft.find((field) => field.id === current);
  const stale = latest.revision > app.revision;
  const locked = saving || stale;
  const canAdd = !locked && draft.draft.length < maxFields;

  function change(patch: Partial<AppDraft>) {
    setDraft((previous) => ({ ...previous, ...patch }));
    setDirty(true);
    setFailure(undefined);
  }
  function add(type: FieldType, index?: number) {
    if (savingRef.current || stale) return;
    const result = addField(draft, type, index);
    if (!result) return;
    change(result.patch);
    setCurrent(result.field.id);
  }
  function modify(patch: Partial<Field>) {
    change({
      draft: draft.draft.map((field) => (field.id === current ? { ...field, ...patch } : field)),
    });
  }
  function accept(next: FormApp) {
    setApp(next);
    setDraft({
      name: next.name,
      description: next.description,
      icon: next.icon,
      draft: next.draft ?? [],
      draftLayout: next.draftLayout ?? createLayout(next.draft ?? []),
    });
    setCurrent((previous) =>
      next.draft?.some(({ id }) => previous === id)
        ? previous
        : next.draftLayout?.children[0]?.fieldId,
    );
    setDirty(false);
    setFailure(undefined);
  }
  function prepare(): AppDraft {
    const name = draft.name.trim();
    if (!name) throw new Error('请填写应用名称');
    return {
      ...draft,
      name,
      description: draft.description.trim(),
      draft: normalizeFields(draft.draft),
    };
  }
  async function persist(withPublish: boolean) {
    if (savingRef.current || stale) return;
    savingRef.current = true;
    setSaving(true);
    setFailure(undefined);
    try {
      const prepared = prepare();
      if (withPublish && !prepared.draft.length) throw new Error('请至少添加一个字段后发布');
      let saved = app;
      if (dirty) {
        saved = await saveDraft(app, prepared);
        accept(saved);
      }
      if (withPublish) {
        const next = await publishApp(saved);
        accept(next);
        setPublish(false);
        message.success(
          next.version > saved.version ? '新版本已发布' : '表单结构未变，应用设置已保存',
        );
      } else {
        message.success('草稿已保存');
      }
      refresh();
    } catch (error) {
      if (error instanceof HttpError && error.status === 409) refresh();
      setFailure((error as Error).message);
      setPublish(false);
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  }
  const publishing = !stale && (app.dirty || dirty || !app.version) && !!draft.draft.length;
  return (
    <>
      <PageHeader
        title="表单设计"
        subtitle="配置字段并发布。每次发布生成独立版本，已填写记录保留当时的字段结构。"
      >
        <Space wrap>
          <Link to="/apps">
            <ArrowLeftOutlined /> 应用中心
          </Link>
          <Button
            icon={<EyeOutlined />}
            disabled={!draft.draft.length || saving}
            onClick={() => setPreview(true)}
          >
            预览
          </Button>
          <Button
            icon={<SaveOutlined />}
            disabled={!dirty || locked}
            loading={saving && !publish}
            onClick={() => void persist(false)}
          >
            保存草稿
          </Button>
          <Button
            type="primary"
            icon={<RocketOutlined />}
            disabled={!publishing || saving}
            onClick={() => setPublish(true)}
          >
            发布
          </Button>
        </Space>
      </PageHeader>
      <MockNotice />
      {stale && (
        <Alert
          className={styles.notice}
          type="warning"
          showIcon
          title="应用已在别处更新，先加载新版本再继续修改。"
          action={
            <Button
              size="small"
              onClick={() => {
                if (latest.revision > app.revision) accept(latest);
                else refresh();
              }}
            >
              加载最新
            </Button>
          }
        />
      )}
      {failure && <Alert className={styles.notice} type="error" showIcon title={failure} />}
      <Card className={styles.designSummary} styles={{ body: { padding: 16 } }}>
        <div className={styles.summaryBody}>
          <AppIcon icon={draft.icon} boxed />
          <div>
            <Typography.Text strong>{draft.name || '未命名应用'}</Typography.Text>
            <div>
              <VersionTag app={app} />
              {dirty && <Typography.Text type="secondary">本页有未保存修改</Typography.Text>}
            </div>
          </div>
          {!!app.version && (
            <Link className={styles.openLink} to={appPath(app.id)}>
              打开线上表单
            </Link>
          )}
        </div>
      </Card>
      <div className={styles.designGrid}>
        <Card title="组件库" size="small">
          <Space orientation="vertical" size={8} style={{ display: 'flex' }}>
            {fieldTypes.map((type) => (
              <FieldPaletteButton key={type} type={type} disabled={!canAdd} onAdd={add} />
            ))}
            <Typography.Text type="secondary">拖到画布指定位置，或点击添加到末尾。</Typography.Text>
          </Space>
        </Card>
        <Card
          title="表单画布"
          size="small"
          extra={
            <Typography.Text type="secondary">
              {draft.draft.length} / {maxFields} 字段
            </Typography.Text>
          }
        >
          <FieldCanvas disabled={!canAdd} fieldCount={ordered.length} onAdd={add}>
            {!!ordered.length && (
              <ol className={styles.canvasList}>
                {ordered.map((field, index) => {
                  const Icon = registry[field.type].icon;
                  const label = field.label || '未命名字段';
                  return (
                    <li
                      key={field.id}
                      data-canvas-field
                      className={styles.canvasRow}
                      data-active={field.id === current}
                    >
                      <button
                        className={styles.canvasSelect}
                        type="button"
                        aria-pressed={field.id === current}
                        onClick={() => setCurrent(field.id)}
                      >
                        <span className={styles.fieldIcon}>
                          <Icon />
                        </span>
                        <span>
                          <strong>
                            {label}
                            {field.required && <span className={styles.required}> *</span>}
                          </strong>
                          <small>{fieldLabels[field.type]}</small>
                        </span>
                      </button>
                      <div className={styles.canvasControl} aria-hidden="true">
                        {registry[field.type].control(field, true)}
                      </div>
                      <Space size={0}>
                        <Button
                          size="small"
                          type="text"
                          icon={<ArrowUpOutlined />}
                          aria-label={`上移${label}`}
                          disabled={locked || index === 0}
                          onClick={() =>
                            change({
                              draftLayout: {
                                ...draft.draftLayout,
                                children: moveItem(draft.draftLayout.children, index, -1),
                              },
                            })
                          }
                        />
                        <Button
                          size="small"
                          type="text"
                          icon={<ArrowDownOutlined />}
                          aria-label={`下移${label}`}
                          disabled={locked || index === draft.draft.length - 1}
                          onClick={() =>
                            change({
                              draftLayout: {
                                ...draft.draftLayout,
                                children: moveItem(draft.draftLayout.children, index, 1),
                              },
                            })
                          }
                        />
                        <Button
                          size="small"
                          type="text"
                          icon={<DeleteOutlined />}
                          danger
                          aria-label={`删除${label}`}
                          disabled={locked}
                          onClick={() => {
                            const fields = ordered.filter(({ id }) => id !== field.id);
                            if (current === field.id)
                              setCurrent(fields[Math.min(index, fields.length - 1)]?.id);
                            change({
                              draft: draft.draft.filter(({ id }) => id !== field.id),
                              draftLayout: {
                                ...draft.draftLayout,
                                children: draft.draftLayout.children.filter(
                                  ({ fieldId }) => fieldId !== field.id,
                                ),
                              },
                            });
                          }}
                        />
                      </Space>
                    </li>
                  );
                })}
              </ol>
            )}
          </FieldCanvas>
        </Card>
        <div className={styles.propertyStack}>
          <Card title="应用属性" size="small">
            <Form layout="vertical" disabled={locked}>
              <Form.Item label="应用名称">
                <Input
                  aria-label="应用名称"
                  value={draft.name}
                  maxLength={60}
                  onChange={({ target }) => change({ name: target.value })}
                />
              </Form.Item>
              <Form.Item label="应用说明">
                <Input.TextArea
                  aria-label="应用说明"
                  value={draft.description}
                  maxLength={240}
                  rows={2}
                  onChange={({ target }) => change({ description: target.value })}
                />
              </Form.Item>
              <Form.Item label="应用图标">
                <Select
                  aria-label="应用图标"
                  options={appIcons}
                  value={draft.icon}
                  onChange={(icon) => change({ icon })}
                />
              </Form.Item>
            </Form>
          </Card>
          <Card title="字段属性" size="small">
            {selected ? (
              <Form layout="vertical" disabled={locked}>
                <Form.Item label="字段名称">
                  <Input
                    aria-label="字段名称"
                    value={selected.label}
                    maxLength={40}
                    onChange={({ target }) => modify({ label: target.value })}
                  />
                </Form.Item>
                <Form.Item label="输入提示">
                  <Input
                    aria-label="输入提示"
                    value={selected.placeholder ?? ''}
                    maxLength={100}
                    onChange={({ target }) => modify({ placeholder: target.value })}
                  />
                </Form.Item>
                {selected.type === 'select' && (
                  <Form.Item label="可选项" extra="每行一项，最多 30 项">
                    <Input.TextArea
                      aria-label="可选项"
                      value={selected.options?.join('\n') ?? ''}
                      rows={4}
                      maxLength={1830}
                      onChange={({ target }) => modify({ options: target.value.split('\n') })}
                    />
                  </Form.Item>
                )}
                <Form.Item label="填写必填">
                  <Switch
                    aria-label="填写必填"
                    checked={selected.required}
                    onChange={(required) => modify({ required })}
                  />
                </Form.Item>
              </Form>
            ) : (
              <Typography.Text type="secondary">选中画布中的字段后编辑属性。</Typography.Text>
            )}
          </Card>
        </div>
      </div>
      <Modal
        title={`填写预览 · ${draft.name}`}
        open={preview}
        onCancel={() => setPreview(false)}
        destroyOnHidden
        footer={null}
      >
        <Alert
          type="info"
          showIcon
          className={styles.notice}
          title="只预览当前草稿，不保存这里输入的数据。"
        />
        <FormRenderer fields={draft.draft} layout={draft.draftLayout} />
      </Modal>
      <Modal
        title={`发布「${draft.name}」？`}
        open={publish}
        confirmLoading={saving}
        onCancel={() => !saving && setPublish(false)}
        okText="确认发布"
        onOk={() => void persist(true)}
      >
        <Typography.Paragraph>
          表单结构有修改时，发布将生成 V{app.version + 1}。{dirty ? '当前修改会先保存为草稿。' : ''}
          新建记录使用这个版本，历史记录继续使用各自的原版本。
        </Typography.Paragraph>
      </Modal>
      <Modal
        title="离开表单设计？"
        open={blocker.state === 'blocked'}
        okText="放弃修改并离开"
        okButtonProps={{ danger: true, disabled: saving }}
        onOk={() => blocker.proceed?.()}
        onCancel={() => blocker.reset?.()}
      >
        还没有保存的修改将会丢失。
      </Modal>
    </>
  );
}
