import { ArrowLeftOutlined, EyeOutlined, RocketOutlined, SaveOutlined } from '@ant-design/icons';
import { Alert, App, Button, Card, Modal, Space, Typography } from 'antd';
import { useRef, useState } from 'react';
import { Link, useBlocker, useParams } from 'react-router';
import { FormDesigner } from '@/components/FormDesigner';
import { PageHeader } from '@/components/PageHeader';
import { appPath } from '@/form-apps/utils/apps';
import { createLayout, normalizeFields } from '@/form-apps/utils/fields';
import { findLayout, normalizeLayout } from '@/form-apps/utils/layoutTree';
import { HttpError } from '@/utils/request';
import { FormRenderer } from '../../../components/FormRenderer';
import { AppBoundary } from '../../../form-apps/components/AppBoundary';
import { AppIcon, MockNotice, VersionTag } from '../../../form-apps/components/AppVisuals';
import { publishApp, saveDraft } from '../../../form-apps/services';
import type { AppDraft, FormApp } from '../../../form-apps/types';
import styles from './designer.module.css';

export default function Designer() {
  const appId = Number(useParams().appId);
  return (
    <AppBoundary appId={appId} requireManage>
      {(app, refresh) => (
        <DesignSession key={app.id} initial={app} refresh={refresh} latest={app} />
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
  const stale = latest.revision > app.revision;
  const locked = saving || stale;

  function change(patch: Partial<AppDraft>) {
    setDraft((previous) => ({ ...previous, ...patch }));
    setDirty(true);
    setFailure(undefined);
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
      <FormDesigner
        value={draft}
        onChange={change}
        selectedId={current}
        onSelect={setCurrent}
        disabled={locked}
        isLocked={() => savingRef.current || stale}
      />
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
