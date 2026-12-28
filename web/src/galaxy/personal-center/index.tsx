import {
  BellOutlined,
  ClockCircleOutlined,
  LockOutlined,
  RightOutlined,
  SettingOutlined,
  UserOutlined,
} from '@ant-design/icons';
import { Alert, Button, Spin } from 'antd';
import { useState } from 'react';
import { useSearchParams } from 'react-router';
import { PageHeader } from '@/components/PageHeader';
import { useWorkspace } from '@/store';
import { AccountSecurity } from './components/AccountSecurity';
import { AppearanceSettings } from './components/AppearanceSettings';
import { BasicProfile } from './components/BasicProfile';
import { LoginHistory } from './components/LoginHistory';
import { NotificationPreferences } from './components/NotificationPreferences';
import { ProfileCard } from './components/ProfileCard';
import { useProfile } from './hooks/useProfile';
import styles from './index.module.css';

const sections = [
  { id: 'basic', label: '基础资料', icon: <UserOutlined /> },
  { id: 'security', label: '账号安全', icon: <LockOutlined /> },
  { id: 'notifications', label: '消息偏好', icon: <BellOutlined /> },
  { id: 'appearance', label: '外观设置', icon: <SettingOutlined /> },
  { id: 'history', label: '登录记录', icon: <ClockCircleOutlined /> },
] as const;

type Section = (typeof sections)[number]['id'];

function Center({ owner }: { owner: number }) {
  const [params, setParams] = useSearchParams();
  const selected = params.get('tab');
  const tab = sections.find((section) => section.id === selected)?.id ?? 'basic';
  function navigate(next: Section) {
    setParams(next === 'basic' ? {} : { tab: next }, { replace: true });
  }
  const { profile, loading, saving, save, saveNotifications, error, reload } = useProfile(owner);
  const [draftAvatar, setDraftAvatar] = useState<string | undefined>(undefined);
  const avatar = draftAvatar ?? profile?.avatar ?? '';

  if (loading) return <Spin />;
  if (error || !profile)
    return (
      <Alert
        title={error || '个人资料读取失败'}
        type="error"
        showIcon
        action={<Button onClick={reload}>重试</Button>}
      />
    );

  return (
    <>
      <PageHeader title="个人中心" subtitle="管理你的基础资料、账号安全与个人偏好。" />
      <div className={styles.grid}>
        <section className={styles.side} aria-label="个人信息">
          <ProfileCard
            profile={profile}
            avatar={avatar}
            disabled={saving}
            onAvatar={(value) => {
              setDraftAvatar(value);
              navigate('basic');
            }}
          />
          <nav className={styles.navigation} aria-label="个人中心导航">
            {sections.map(({ id, label, icon }) => (
              <button
                key={id}
                type="button"
                aria-current={tab === id ? 'page' : undefined}
                onClick={() => navigate(id)}
              >
                {icon}
                <span>{label}</span>
                <RightOutlined className={styles.arrow} />
              </button>
            ))}
          </nav>
        </section>
        <section className={styles.content}>
          <div hidden={tab !== 'basic'}>
            <BasicProfile
              profile={profile}
              avatar={avatar}
              busy={saving}
              onCancel={() => setDraftAvatar(undefined)}
              onSave={async (input) => {
                const success = await save(input);
                if (success) setDraftAvatar(undefined);
                return success;
              }}
              onNavigate={navigate}
            />
          </div>
          {tab === 'security' && <AccountSecurity owner={owner} />}
          {tab === 'notifications' && (
            <NotificationPreferences profile={profile} saving={saving} save={saveNotifications} />
          )}
          {tab === 'appearance' && <AppearanceSettings />}
          {tab === 'history' && <LoginHistory />}
        </section>
      </div>
    </>
  );
}

export default function PersonalCenter() {
  const owner = useWorkspace((s) => s.user?.id);
  return owner ? <Center key={owner} owner={owner} /> : null;
}
