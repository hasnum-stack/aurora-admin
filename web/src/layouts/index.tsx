import {
  BellOutlined,
  CheckCircleFilled,
  DownOutlined,
  GlobalOutlined,
  LogoutOutlined,
  MenuFoldOutlined,
  MenuOutlined,
  MenuUnfoldOutlined,
  RightOutlined,
  SearchOutlined,
  SettingOutlined,
  TeamOutlined,
} from '@ant-design/icons';
import {
  App,
  Avatar,
  Badge,
  Breadcrumb,
  Button,
  Drawer,
  Dropdown,
  Menu,
  type MenuProps,
} from 'antd';
import { Suspense, useEffect, useState } from 'react';
import { Link, Outlet, useLocation, useMatches, useNavigate } from 'react-router';
import { AppearanceControl } from '@/appearance/AppearanceControl';
import { Brand, Loading } from '@/components/Shared';
import { logout } from '@/galaxy/login/service';
import { type Navigation, navigation, visibleNavigation } from '@/router/navigation';
import { isMock } from '@/services/client';
import { can, useWorkspace } from '@/stores/workspace';
import styles from './layout.module.css';
import { useMediaQuery } from './useMediaQuery';

function menuItems(nodes: Navigation[], parent = ''): MenuProps['items'] {
  return nodes.map(({ path, label, icon, children }) => {
    const key = `${parent}/${path}`;
    return { key, label, icon, children: children ? menuItems(children, key) : undefined };
  });
}

export default function WorkspaceLayout() {
  const { user, setUser, preferences } = useWorkspace();
  const { message } = App.useApp();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const crumbs = useMatches().filter((m) => typeof m.handle === 'string');
  const [last] = crumbs.slice(-1);
  const parents = crumbs.slice(0, -1).map((m) => m.pathname);
  const mobile = useMediaQuery('(max-width: 960px)');
  const [collapsed, setCollapsed] = useState(false);
  const [open, setOpen] = useState(false);
  const compact = !mobile && collapsed;
  const [openKeys, setOpenKeys] = useState<string[]>(parents);
  const admin = user?.securityAdmin;
  useEffect(() => {
    setOpen(false);
    const parts = pathname.split('/').filter(Boolean);
    setOpenKeys(parts.slice(0, -1).map((_, i) => `/${parts.slice(0, i + 1).join('/')}`));
    window.scrollTo(0, 0);
  }, [pathname]);
  useEffect(() => {
    document.title = `${String(last?.handle ?? '工作空间')} · AURORA`;
  }, [last?.handle]);
  const go = (to: string) => {
    setOpen(false);
    navigate(to);
  };
  async function signOut() {
    try {
      await logout();
      setUser(null);
      navigate('/login', { replace: true });
    } catch {
      message.error('退出失败，请重试');
    }
  }
  const sidebar = (
    <div className={styles.sidebar} data-compact={compact}>
      <Link className={styles.logo} to="/" aria-label="返回运营概览" onClick={() => setOpen(false)}>
        <Brand compact={compact} />
      </Link>
      {!compact && (
        <div className={styles.workspace}>
          <span>
            <GlobalOutlined />
          </span>
          <div>
            <strong>{preferences.workspace}</strong>
            <small>{isMock ? '企业版 · 演示空间' : '企业版 · 工作空间'}</small>
          </div>
        </div>
      )}
      <nav className={styles.nav} aria-label="主菜单">
        {!compact && <div className={styles.section}>工作空间</div>}
        <Menu
          mode="inline"
          inlineIndent={19}
          inlineCollapsed={compact}
          items={menuItems(visibleNavigation(navigation, user))}
          style={{ borderInlineEnd: 0, width: '100%' }}
          selectedKeys={[last?.pathname ?? pathname]}
          openKeys={compact ? undefined : openKeys}
          onOpenChange={setOpenKeys}
          onClick={({ key }) => go(key)}
        />
      </nav>
      <div className={styles.sidebarFooter}>
        {!compact && (
          <div className={styles.version}>
            <CheckCircleFilled style={{ color: '#24a985' }} />{' '}
            {isMock ? '模拟数据环境' : 'API 数据环境'}
          </div>
        )}
        {!mobile && (
          <Button
            type="text"
            block
            aria-label={compact ? '展开侧栏' : '收起侧栏'}
            icon={compact ? <MenuUnfoldOutlined /> : <MenuFoldOutlined />}
            onClick={() => {
              setCollapsed(!collapsed);
              setOpenKeys(parents);
            }}
          >
            {!compact && '收起导航'}
          </Button>
        )}
      </div>
    </div>
  );
  return (
    <div className={styles.shell}>
      {mobile ? (
        <Drawer
          placement="left"
          size={252}
          open={open}
          onClose={() => setOpen(false)}
          closable={false}
          getContainer={false}
          styles={{ section: { background: 'transparent' }, body: { padding: 0 } }}
        >
          {sidebar}
        </Drawer>
      ) : (
        <aside>{sidebar}</aside>
      )}
      <div className={styles.main}>
        <header className={styles.topbar}>
          {mobile && (
            <Button
              type="text"
              aria-label="打开菜单"
              icon={<MenuOutlined />}
              onClick={() => setOpen(true)}
            />
          )}
          <Breadcrumb
            className={styles.crumbs}
            separator={<RightOutlined style={{ fontSize: 9 }} />}
            items={
              mobile
                ? [{ title: String(last?.handle ?? '工作空间') }]
                : [
                    { title: <Link to="/">工作空间</Link> },
                    ...crumbs.map((m) => ({ title: String(m.handle) })),
                  ]
            }
          />
          <div className={styles.actions}>
            {!mobile && can(user, 'menu.projects') && (
              <Button
                type="text"
                icon={<SearchOutlined />}
                onClick={() => go('/list?focus=search')}
              >
                搜索项目
              </Button>
            )}
            {can(user, 'menu.activity') && (
              <Badge dot={preferences.notifications} offset={[-7, 6]}>
                <Button
                  shape="circle"
                  aria-label="查看通知"
                  type="text"
                  icon={<BellOutlined />}
                  onClick={() => go('/activity')}
                />
              </Badge>
            )}
            <AppearanceControl />
            <Dropdown
              trigger={['click']}
              menu={{
                items: [
                  ...(can(user, 'menu.settings')
                    ? [{ key: 'settings', label: '系统设置', icon: <SettingOutlined /> }]
                    : []),
                  ...(can(user, 'menu.team')
                    ? [{ key: 'team', label: '团队成员', icon: <TeamOutlined /> }]
                    : []),
                  { type: 'divider' },
                  { key: 'logout', label: '退出登录', icon: <LogoutOutlined /> },
                ],
                onClick: ({ key }) => (key === 'logout' ? signOut() : go(`/${key}`)),
              }}
            >
              <button type="button" className={styles.profile} aria-label="个人菜单">
                <Avatar size={34} style={{ background: 'var(--primary)' }}>
                  {user?.name.slice(0, 1)}
                </Avatar>
                {!mobile && (
                  <span>
                    <b>{user?.name}</b>
                    <small>{admin ? '管理员' : '成员'}</small>
                  </span>
                )}
                <DownOutlined style={{ fontSize: 10, color: '#8390a5' }} />
              </button>
            </Dropdown>
          </div>
        </header>
        <main className={styles.content}>
          <Suspense fallback={<Loading />}>
            <Outlet />
          </Suspense>
        </main>
        <footer className={styles.footer}>
          © {new Date().getFullYear()} AURORA STUDIO{' '}
          <span>React 19 · Rsbuild 2 · Ant Design 6</span>
        </footer>
      </div>
    </div>
  );
}
