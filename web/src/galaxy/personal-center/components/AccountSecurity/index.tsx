import { LockOutlined, MailOutlined, MonitorOutlined } from '@ant-design/icons';
import { Alert, App, Button, Form, Input, Tag } from 'antd';
import { useEffect, useRef, useState } from 'react';
import { isMock } from '@/services/client';
import { useWorkspace } from '@/store';
import { changePassword } from '../../services';
import type { PasswordInput, Profile } from '../../types';
import { deviceLabel } from '../../utils/device';
import styles from './index.module.css';

export function SecurityOverview({
  profile,
  mock,
  onNavigate,
}: {
  profile: Profile;
  mock: boolean;
  onNavigate: (tab: 'security' | 'history') => void;
}) {
  return (
    <>
      <div className={styles.header}>
        <div>
          <h2>账号安全概览</h2>
          <p>保护账号，及时关注登录设备。</p>
        </div>
        <Button type="link" onClick={() => onNavigate('security')}>
          查看详情 ›
        </Button>
      </div>
      <div className={styles.row}>
        <span className={styles.icon}>
          <LockOutlined />
        </span>
        <span className={styles.item}>
          <strong>登录密码</strong>
          <small>{mock ? '当前为本地演示身份' : '可随时修改密码'}</small>
        </span>
        <Tag color={mock ? undefined : 'green'}>{mock ? '演示模式' : '已设置'}</Tag>
        <Button type="link" onClick={() => onNavigate('security')}>
          {mock ? '查看说明' : '修改密码'}
        </Button>
      </div>
      <div className={styles.row}>
        <span className={styles.icon}>
          <MailOutlined />
        </span>
        <span className={styles.item}>
          <strong>联系邮箱</strong>
          <small>{profile.email || '尚未填写'}</small>
        </span>
        <Tag>{profile.email ? '未验证' : '未填写'}</Tag>
      </div>
      <div className={styles.row}>
        <span className={styles.icon}>
          <MonitorOutlined />
        </span>
        <span className={styles.item}>
          <strong>当前浏览器</strong>
          <small>{deviceLabel(navigator.userAgent)}</small>
        </span>
        <Button type="link" onClick={() => onNavigate('history')}>
          登录记录
        </Button>
      </div>
    </>
  );
}

export function AccountSecurity({ owner }: { owner: number }) {
  const { message } = App.useApp();
  const [form] = Form.useForm<PasswordInput & { confirm: string }>();
  const [busy, setBusy] = useState(false);
  const scope = useRef<AbortController | undefined>(undefined);
  useEffect(() => () => scope.current?.abort(), []);
  async function submit(value: PasswordInput) {
    if (scope.current || useWorkspace.getState().user?.id !== owner) return;
    const controller = new AbortController();
    scope.current = controller;
    setBusy(true);
    try {
      await changePassword(
        { currentPassword: value.currentPassword, newPassword: value.newPassword },
        controller.signal,
      );
      if (!controller.signal.aborted && useWorkspace.getState().user?.id === owner) {
        form.resetFields();
        message.success('密码已修改，其他独立登录会话已失效');
      }
    } catch (err) {
      if (!controller.signal.aborted && useWorkspace.getState().user?.id === owner)
        message.error(err instanceof Error ? err.message : '密码修改失败');
    } finally {
      scope.current = undefined;
      if (!controller.signal.aborted) setBusy(false);
    }
  }
  return (
    <section>
      <h2 className={styles.title}>账号安全</h2>
      <p className={styles.subtitle}>设置独立强密码，避免与其他网站共用密码。</p>
      {isMock ? (
        <Alert
          showIcon
          type="info"
          title="当前为本地演示模式"
          description="演示身份没有真实密码，请连接后端服务后使用密码修改功能。"
        />
      ) : (
        <Form
          form={form}
          layout="vertical"
          className={styles.form}
          disabled={busy}
          onFinish={submit}
        >
          <Form.Item name="currentPassword" label="当前密码" rules={[{ required: true }]}>
            <Input.Password autoComplete="current-password" />
          </Form.Item>
          <Form.Item
            name="newPassword"
            label="新密码"
            dependencies={['currentPassword']}
            rules={[
              { required: true, message: '请输入新密码' },
              ({ getFieldValue }) => ({
                validator(_, value) {
                  if (!value) return Promise.resolve();
                  return [...value].length >= 12 &&
                    new TextEncoder().encode(value).length <= 72 &&
                    value !== getFieldValue('currentPassword')
                    ? Promise.resolve()
                    : Promise.reject(new Error('至少 12 个字符、不超过 72 字节，且不同于当前密码'));
                },
              }),
            ]}
          >
            <Input.Password autoComplete="new-password" />
          </Form.Item>
          <Form.Item
            name="confirm"
            label="确认新密码"
            dependencies={['newPassword']}
            rules={[
              { required: true },
              ({ getFieldValue }) => ({
                validator(_, value) {
                  return value === getFieldValue('newPassword')
                    ? Promise.resolve()
                    : Promise.reject(new Error('两次密码不一致'));
                },
              }),
            ]}
          >
            <Input.Password autoComplete="new-password" />
          </Form.Item>
          <Alert
            type="info"
            showIcon
            title="修改后其他独立登录会话将失效，当前浏览器无需重新登录。"
            className={styles.notice}
          />
          <Button type="primary" htmlType="submit" loading={busy}>
            修改密码
          </Button>
        </Form>
      )}
    </section>
  );
}
