import { Button, Divider, Form, Input } from 'antd';
import { useEffect } from 'react';
import { isMock } from '@/services/client';
import type { Profile, ProfileInput } from '../../types';
import { profileInput } from '../../utils/profile';
import { SecurityOverview } from '../AccountSecurity';
import styles from './index.module.css';

type BasicFields = Pick<ProfileInput, 'name' | 'email' | 'phone' | 'bio'>;

export function BasicProfile({
  profile,
  avatar,
  onSave,
  onCancel,
  busy,
  onNavigate,
}: {
  profile: Profile;
  avatar: string;
  onSave: (input: ProfileInput) => Promise<boolean>;
  onCancel: () => void;
  busy: boolean;
  onNavigate: (tab: 'security' | 'history') => void;
}) {
  const [form] = Form.useForm<BasicFields>();
  const { name, email, phone, bio } = profile;
  useEffect(
    () => form.setFieldsValue({ name, email, phone, bio }),
    [form, name, email, phone, bio],
  );
  return (
    <>
      <h2 className={styles.title}>基础资料</h2>
      <p className={styles.description}>这些信息用于系统中的个人展示和业务联系。</p>
      <Form
        form={form}
        layout="vertical"
        disabled={busy}
        onFinish={(fields) => void onSave({ ...profileInput(profile), ...fields, avatar })}
      >
        <div className={styles.fields}>
          <Form.Item
            name="name"
            label="姓名"
            rules={[{ required: true, whitespace: true }, { max: 60 }]}
          >
            <Input maxLength={60} />
          </Form.Item>
          <Form.Item label="登录账号">
            <Input value={profile.username} disabled />
          </Form.Item>
          <Form.Item
            name="email"
            label="电子邮箱"
            rules={[{ type: 'email', message: '请输入有效邮箱' }, { max: 254 }]}
          >
            <Input maxLength={254} autoComplete="email" />
          </Form.Item>
          <Form.Item name="phone" label="联系电话" rules={[{ max: 32 }]}>
            <Input maxLength={32} autoComplete="tel" />
          </Form.Item>
          <Form.Item label="所属部门">
            <Input value={profile.department} disabled />
          </Form.Item>
          <Form.Item label="职位">
            <Input value={profile.jobTitle} disabled />
          </Form.Item>
          <Form.Item className={styles.full} name="bio" label="个人简介" rules={[{ max: 200 }]}>
            <Input maxLength={200} />
          </Form.Item>
        </div>
        <div className={styles.actions}>
          <Button type="primary" htmlType="submit" loading={busy}>
            保存修改
          </Button>
          <Button
            onClick={() => {
              form.setFieldsValue(profileInput(profile));
              onCancel();
            }}
          >
            取消
          </Button>
        </div>
      </Form>
      <Divider />
      <SecurityOverview profile={profile} mock={isMock} onNavigate={onNavigate} />
    </>
  );
}
