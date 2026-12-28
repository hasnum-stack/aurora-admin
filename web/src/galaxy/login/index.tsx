import {
  ArrowRightOutlined,
  EyeOutlined,
  LockOutlined,
  SafetyCertificateOutlined,
} from '@ant-design/icons';
import { useRequest } from 'ahooks';
import { Alert, Button, Form, Input, Segmented } from 'antd';
import { useEffect, useState } from 'react';
import { Navigate, useLocation } from 'react-router';
import { AppearanceControl } from '@/appearance';
import { Brand } from '@/components/Brand';
import { navigation } from '@/router/navigation';
import { isVisiblePage, visibleNavigation } from '@/router/utils/navigation';
import { isMock } from '@/services/client';
import { type Role, useWorkspace } from '@/store';
import { type Credentials, login } from '../../services/session';
import styles from './login.module.css';

export default function Login() {
  const { user, setUser } = useWorkspace();
  const [role, setRole] = useState<Role>('admin');
  const { state } = useLocation();
  const from = typeof state?.from === 'string' && /^\/(?!\/)/.test(state.from) ? state.from : '/';
  const { run, loading, error } = useRequest(login, { manual: true, onSuccess: setUser });
  useEffect(() => {
    document.title = '登录 · AURORA';
  }, []);
  if (user) {
    const pathname = from.split('?')[0];
    // Dynamic deep links are authorized by the fresh app catalog and API after login.
    const target =
      pathname === '/personal-center' ||
      /^\/apps\/[1-9]\d*(?:\/design)?$/.test(pathname) ||
      isVisiblePage(visibleNavigation(navigation, user), pathname)
        ? from
        : '/';
    return <Navigate to={target} replace />;
  }
  return (
    <main className={styles.page}>
      <div className={styles.palette}>
        <AppearanceControl />
      </div>
      <section className={styles.card}>
        <div className={styles.art} aria-hidden="true">
          <div className={styles.grid} />
          <div className={styles.copy}>
            <span>01 / WORKSPACE</span>
            <strong>
              让进展
              <br />
              一目了然。
            </strong>
            <p>从项目全景，到每一次交付。</p>
          </div>
          <svg viewBox="0 0 540 270" preserveAspectRatio="none">
            <title>项目趋势</title>
            <defs>
              <linearGradient id="wave" x2="0" y2="1">
                <stop stopColor="var(--primary-border)" stopOpacity=".42" />
                <stop offset="1" stopColor="var(--primary)" stopOpacity="0" />
              </linearGradient>
            </defs>
            <path
              d="M0 195 C80 195 113 98 198 133 S302 202 390 98 S477 78 540 31 V270 H0Z"
              fill="url(#wave)"
            />
            <path
              d="M0 195 C80 195 113 98 198 133 S302 202 390 98 S477 78 540 31"
              fill="none"
              stroke="var(--primary-border)"
              strokeWidth="3"
            />
            <path
              d="M0 204 Q80 134 195 194 T393 162 T540 104"
              fill="none"
              stroke="#fff"
              strokeOpacity=".55"
              strokeWidth="2"
            />
            <circle cx="390" cy="98" r="14" fill="var(--primary-border)" fillOpacity=".3" />
            <circle cx="390" cy="98" r="6" fill="#fff" />
          </svg>
        </div>
        <div className={styles.form}>
          <Brand />
          <h1>登录工作空间</h1>
          <p>{isMock ? '选择演示身份，无需账号或密码。' : '请输入工作空间账号和密码。'}</p>
          {isMock ? (
            <>
              <Segmented<Role>
                block
                size="large"
                disabled={loading}
                value={role}
                onChange={setRole}
                options={[
                  { label: '管理员', value: 'admin', icon: <SafetyCertificateOutlined /> },
                  { label: '只读访客', value: 'viewer', icon: <EyeOutlined /> },
                ]}
              />
              <Button
                block
                type="primary"
                size="large"
                loading={loading}
                icon={<ArrowRightOutlined />}
                iconPlacement="end"
                onClick={() => run(role)}
              >
                进入演示
              </Button>
            </>
          ) : (
            <Form<Credentials>
              layout="vertical"
              onFinish={(values) => run(values)}
              requiredMark={false}
            >
              <Form.Item name="username" label="登录账号" rules={[{ required: true }]}>
                <Input autoComplete="username" placeholder="输入账号" />
              </Form.Item>
              <Form.Item name="password" label="密码" rules={[{ required: true }]}>
                <Input.Password autoComplete="current-password" placeholder="输入密码" />
              </Form.Item>
              <Button type="primary" htmlType="submit" block loading={loading}>
                登录工作空间
              </Button>
            </Form>
          )}
          {error && <Alert type="error" title={error.message} />}
          <small>
            <LockOutlined />{' '}
            {isMock
              ? '模拟登录 · 演示数据仅保存在本机浏览器'
              : '私有开发环境 · 请勿上传真实业务数据'}
          </small>
        </div>
      </section>
    </main>
  );
}
