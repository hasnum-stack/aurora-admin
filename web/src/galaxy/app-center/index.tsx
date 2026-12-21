import {
  AppstoreOutlined,
  ArrowRightOutlined,
  BranchesOutlined,
  EditOutlined,
  PlusOutlined,
  SafetyOutlined,
} from '@ant-design/icons';
import {
  App,
  Button,
  Card,
  Empty,
  Form,
  Input,
  Modal,
  Select,
  Space,
  Tabs,
  Typography,
} from 'antd';
import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { LoadError } from '@/components/LoadError';
import { Loading } from '@/components/Loading';
import { PageHeader } from '@/components/PageHeader';
import { accessLabels, appIcons } from '@/form-apps/constants';
import { useAppCatalog } from '@/form-apps/store';
import { appPath } from '@/form-apps/utils/apps';
import { createLayout, leaveFields } from '@/form-apps/utils/fields';
import { menuPath } from '@/form-apps/utils/menu';
import { useWorkspace } from '@/store';
import { AppIcon, MockNotice, VersionTag } from '../../form-apps/components/AppVisuals';
import { createApp } from '../../form-apps/services';
import type { AppDraft, FormApp } from '../../form-apps/types';
import styles from './app-center.module.css';
import { MenuEditor } from './components/MenuEditor';
import { RoleAccess } from './components/RoleAccess';

export default function AppCenter() {
  const catalog = useAppCatalog();
  const canManage = useWorkspace((s) => !!s.user?.securityAdmin);
  const { message } = App.useApp();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const [creating, setCreating] = useState(false);
  const [saving, setSaving] = useState(false);
  const [grantId, setGrantId] = useState<number>();
  const grantApp = catalog.data?.apps.find(({ id }) => id === grantId);
  const [form] = Form.useForm<
    Pick<AppDraft, 'name' | 'icon' | 'description'> & { template: 'blank' | 'leave' }
  >();
  const active = canManage && params.get('tab') === 'menu' ? 'menu' : 'apps';

  async function create({
    template,
    name,
    icon,
    description,
  }: {
    template: 'blank' | 'leave';
    name: string;
    icon: string;
    description?: string;
  }) {
    setSaving(true);
    const fields = template === 'leave' ? leaveFields() : [];
    try {
      const app = await createApp({
        name,
        icon,
        description: description ?? '',
        draft: fields,
        draftLayout: createLayout(fields),
      });
      setCreating(false);
      catalog.refresh();
      message.success('已创建应用草稿');
      navigate(`${appPath(app.id)}/design`);
    } catch (error) {
      message.error((error as Error).message);
    } finally {
      setSaving(false);
    }
  }

  const showCreation = () => {
    form.resetFields();
    setCreating(true);
  };
  const openMenu = (id?: number) =>
    setParams(id === undefined ? { tab: 'menu' } : { tab: 'menu', app: String(id) });

  const cards = (apps: FormApp[]) =>
    apps.length ? (
      <section className={styles.cards} aria-label="可访问的应用">
        {apps.map((app) => {
          const path = menuPath(app.id, catalog.data?.menu ?? []);
          const manage = app.access === 'manage';
          return (
            <Card
              key={app.id}
              className={styles.appCard}
              styles={{ body: { display: 'flex', flexDirection: 'column', gap: 15, flex: 1 } }}
            >
              <div className={styles.cardTop}>
                <AppIcon icon={app.icon} boxed />
                <div>
                  <Typography.Title level={4} style={{ margin: 0 }}>
                    {app.name}
                  </Typography.Title>
                  <Space wrap size={[0, 4]}>
                    <VersionTag app={app} />
                    {!manage && (
                      <Typography.Text type="secondary">{accessLabels[app.access]}</Typography.Text>
                    )}
                  </Space>
                </div>
              </div>
              <Typography.Paragraph
                type="secondary"
                ellipsis={{ rows: 2 }}
                className={styles.cardSummary}
              >
                {app.description || '尚未添加应用说明。'}
              </Typography.Paragraph>
              <div className={styles.cardPath} title={path.join(' / ')}>
                <BranchesOutlined /> {path.join(' / ') || '尚未挂载菜单'}
              </div>
              <div className={styles.cardActions}>
                {manage && (
                  <Space size={[6, 4]} wrap>
                    <Link to={`${appPath(app.id)}/design`}>
                      <EditOutlined /> 设计
                    </Link>
                    <Button
                      type="link"
                      size="small"
                      icon={<SafetyOutlined />}
                      onClick={() => setGrantId(app.id)}
                    >
                      授权
                    </Button>
                    {!!app.version && (
                      <Button
                        type="link"
                        size="small"
                        icon={<BranchesOutlined />}
                        onClick={() => openMenu(app.id)}
                      >
                        菜单
                      </Button>
                    )}
                  </Space>
                )}
                {!!app.version && (
                  <Link className={styles.openLink} to={appPath(app.id)}>
                    打开 <ArrowRightOutlined />
                  </Link>
                )}
              </div>
            </Card>
          );
        })}
      </section>
    ) : (
      <Card>
        <Empty description={canManage ? '还没有表单应用' : '当前角色没有可访问的表单应用'}>
          {canManage && (
            <Button type="primary" onClick={showCreation}>
              创建第一个应用
            </Button>
          )}
        </Empty>
      </Card>
    );

  return (
    <>
      <PageHeader
        title="应用中心"
        subtitle="在同一处设计、发布和管理表单应用。发布后即可授权并挂载到工作空间菜单。"
      >
        {canManage && (
          <Button type="primary" icon={<PlusOutlined />} onClick={showCreation}>
            新建应用
          </Button>
        )}
      </PageHeader>
      <MockNotice />
      {catalog.error ? (
        <LoadError error={catalog.error} retry={catalog.refresh} />
      ) : !catalog.data ? (
        <Loading />
      ) : canManage ? (
        <Tabs
          activeKey={active}
          onChange={(tab) => (tab === 'menu' ? openMenu() : setParams({}))}
          items={[
            {
              key: 'apps',
              label: '表单应用',
              icon: <AppstoreOutlined />,
              children: cards(catalog.data.apps),
            },
            {
              key: 'menu',
              label: '菜单管理',
              icon: <BranchesOutlined />,
              children: (
                <MenuEditor
                  key={params.get('app') ?? 'tree'}
                  catalog={catalog.data}
                  initialAppId={Number(params.get('app')) || undefined}
                  refresh={catalog.refresh}
                />
              ),
            },
          ]}
        />
      ) : (
        cards(catalog.data.apps)
      )}
      <Modal
        title="新建表单应用"
        open={creating}
        destroyOnHidden
        okText="创建并设计"
        confirmLoading={saving}
        onOk={() => form.submit()}
        onCancel={() => !saving && setCreating(false)}
      >
        <Form
          layout="vertical"
          form={form}
          preserve={false}
          initialValues={{ icon: 'form', template: 'blank' }}
          onFinish={create}
        >
          <Form.Item name="name" label="应用名称" rules={[{ required: true, whitespace: true }]}>
            <Input maxLength={60} placeholder="例如：请假管理" />
          </Form.Item>
          <Form.Item name="description" label="应用说明">
            <Input.TextArea maxLength={240} rows={2} />
          </Form.Item>
          <Form.Item name="icon" label="图标">
            <Select options={appIcons} />
          </Form.Item>
          <Form.Item name="template" label="起始模板">
            <Select
              options={[
                { value: 'blank', label: '空白应用' },
                { value: 'leave', label: '请假管理示例' },
              ]}
            />
          </Form.Item>
        </Form>
      </Modal>
      {grantApp && (
        <RoleAccess
          key={grantApp.id}
          app={grantApp}
          onClose={() => setGrantId(undefined)}
          onSaved={catalog.refresh}
        />
      )}
    </>
  );
}
