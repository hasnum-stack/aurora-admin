import { ArrowLeftOutlined, EyeOutlined, RocketOutlined, SaveOutlined } from '@ant-design/icons';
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
import { DesignerCanvas } from './designerCanvas';
import {
  type DragItem,
  FieldCanvas,
  FieldPaletteButton,
  FormDesignerDrag,
  isFieldType,
  type PaletteItem,
} from './designerDrag';
import {
  canPlace,
  deleteLayout,
  findLayout,
  hasTitle,
  insertLayout,
  layoutLabels,
  moveLayout,
  newContainer,
  normalizeLayout,
  paletteLayouts,
  renameLayout,
  type Slot,
} from './layoutTree';
import { addField, appIcons, appPath, createLayout, maxFields, normalizeFields } from './model';
import { FormRenderer, fieldTypes } from './registry';
import { publishApp, saveDraft } from './service';
import type { AppDraft, ContainerNode, Field, FormApp, LayoutNode } from './types';
import { AppIcon, MockNotice, VersionTag } from './visuals';

const layoutTemplates = Object.fromEntries(
  paletteLayouts.map((kind) => [kind, newContainer(kind)]),
) as Record<(typeof paletteLayouts)[number], LayoutNode>;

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
  const [current, setCurrent] = useState<string | undefined>(draft.draftLayout.children[0]?.id);
  const [dirty, setDirty] = useState(false);
  const [preview, setPreview] = useState(false);
  const [publish, setPublish] = useState(false);
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);
  const [failure, setFailure] = useState<string>();
  const blocker = useBlocker(dirty || saving);
  const fields = new Map(draft.draft.map((field) => [field.id, field]));
  const selectedNode = current ? findLayout(draft.draftLayout, current)?.node : undefined;
  const selected = selectedNode?.type === 'field' ? fields.get(selectedNode.fieldId) : undefined;
  const container =
    selectedNode && selectedNode.type !== 'field' && selectedNode.type !== 'root'
      ? selectedNode
      : undefined;
  const stale = latest.revision > app.revision;
  const locked = saving || stale;
  const canAdd = !locked && draft.draft.length < maxFields;

  function change(patch: Partial<AppDraft>) {
    setDraft((previous) => ({ ...previous, ...patch }));
    setDirty(true);
    setFailure(undefined);
  }
  function setLayout(layout: AppDraft['draftLayout'], id?: string) {
    if (layout === draft.draftLayout) return;
    change({ draftLayout: layout });
    setCurrent(id);
  }

  function add(
    type: PaletteItem,
    slot: Slot = { parentId: 'root', index: draft.draftLayout.children.length },
  ) {
    if (savingRef.current || stale) return;
    if (isFieldType(type)) {
      const result = addField(draft, type, slot);
      if (!result) return;
      change(result.patch);
      setCurrent(`f-${result.field.id}`);
      return;
    }
    const node = newContainer(type);
    setLayout(insertLayout(draft.draftLayout, node, slot), node.id);
  }

  // Static template shapes are only used for hit testing; actual insertion creates fresh IDs.
  function allows(item: DragItem, slot: Slot) {
    if (locked) return false;
    if (item.kind === 'new') {
      if (isFieldType(item.type))
        return canAdd && canPlace(draft.draftLayout, { id: '', type: 'field', fieldId: '' }, slot);
      return canPlace(draft.draftLayout, layoutTemplates[item.type], slot);
    }
    const entry = findLayout(draft.draftLayout, item.id)?.node;
    return !!entry && entry.type !== 'root' && canPlace(draft.draftLayout, entry, slot, true);
  }

  function shift(id: string, parentId: string, index: number) {
    if (!savingRef.current && !stale)
      setLayout(moveLayout(draft.draftLayout, id, { parentId, index }), id);
  }

  function addChild(parent: ContainerNode, type: 'tab' | 'col') {
    if (savingRef.current || stale) return;
    const node = newContainer(type, parent.children.length + 1);
    const next = insertLayout(draft.draftLayout, node, {
      parentId: parent.id,
      index: parent.children.length,
    });
    if (next === draft.draftLayout) return;
    setLayout(next, node.id);
    return node.id;
  }

  function remove(id: string) {
    if (savingRef.current || stale) return;
    const node = findLayout(draft.draftLayout, id)?.node;
    const layout = deleteLayout(draft.draftLayout, id);
    if (layout === draft.draftLayout) return;
    change({
      draftLayout: layout,
      draft:
        node?.type === 'field'
          ? draft.draft.filter((field) => field.id !== node.fieldId)
          : draft.draft,
    });
    if (current && !findLayout(layout, current)) setCurrent(layout.children[0]?.id);
  }

  function modify(patch: Partial<Field>) {
    change({
      draft: draft.draft.map((field) =>
        field.id === selected?.id ? { ...field, ...patch } : field,
      ),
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
      previous && next.draftLayout && findLayout(next.draftLayout, previous)
        ? previous
        : next.draftLayout?.children[0]?.id,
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
      draftLayout: normalizeLayout(
        draft.draftLayout,
        draft.draft.map(({ id }) => id),
      ),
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
            <Typography.Text type="secondary">字段</Typography.Text>
            {fieldTypes.map((type) => (
              <FieldPaletteButton key={type} type={type} disabled={!canAdd} onAdd={add} />
            ))}
            <Typography.Text type="secondary">布局</Typography.Text>
            {paletteLayouts.map((type) => (
              <FieldPaletteButton key={type} type={type} disabled={locked} onAdd={add} />
            ))}
            <Typography.Text type="secondary">
              拖到画布指定位置，或点击添加到画布末尾。
            </Typography.Text>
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
          <FieldCanvas
            disabled={locked}
            allows={allows}
            onPlace={(item, slot) => {
              if (item.kind === 'new') add(item.type, slot);
              else shift(item.id, slot.parentId, slot.index);
            }}
          >
            <DesignerCanvas
              root={draft.draftLayout}
              fields={fields}
              current={current}
              locked={locked}
              select={setCurrent}
              shift={shift}
              addChild={addChild}
              remove={remove}
            />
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
          <Card title={container ? '布局属性' : '字段属性'} size="small">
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
            ) : container ? (
              <Form layout="vertical" disabled={locked}>
                <Typography.Text type="secondary">{layoutLabels[container.type]}</Typography.Text>
                {hasTitle(container) && (
                  <Form.Item label="布局名称">
                    <Input
                      aria-label="布局名称"
                      maxLength={40}
                      value={container.title ?? ''}
                      onChange={({ target }) =>
                        setLayout(
                          renameLayout(draft.draftLayout, container.id, target.value),
                          container.id,
                        )
                      }
                    />
                  </Form.Item>
                )}
              </Form>
            ) : (
              <Typography.Text type="secondary">选中画布里的字段或布局后编辑属性。</Typography.Text>
            )}
          </Card>
        </div>
      </div>
      <Modal
        title={`填写预览 · ${draft.name}`}
        width={760}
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
