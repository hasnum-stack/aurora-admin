import { ApartmentOutlined, CalendarOutlined, UserOutlined } from '@ant-design/icons';
import { App, Avatar, Button, Tag } from 'antd';
import dayjs from 'dayjs';
import { useRef, useState } from 'react';
import type { Profile } from '../../types';
import { prepareAvatar } from '../../utils/avatar';
import styles from './index.module.css';

export function ProfileCard({
  profile,
  avatar,
  onAvatar,
  disabled,
}: {
  profile: Profile;
  avatar: string;
  onAvatar: (avatar: string) => void;
  disabled: boolean;
}) {
  const { message } = App.useApp();
  const file = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  async function select(image: File) {
    setBusy(true);
    try {
      onAvatar(await prepareAvatar(image));
      message.info('头像已预览，请保存基础资料');
    } catch (err) {
      message.error(err instanceof Error ? err.message : '图片处理失败');
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className={styles.card} aria-label="个人资料卡片">
      <Avatar size={80} src={avatar || undefined} className={styles.avatar}>
        {profile.name.slice(0, 1)}
      </Avatar>
      <h2>{profile.name}</h2>
      <p>
        {profile.username} · {profile.department}
      </p>
      <div className={styles.tags}>
        {profile.roleNames.map((role) => (
          <Tag key={role} color="blue">
            {role}
          </Tag>
        ))}
        <Tag color="green">已启用</Tag>
      </div>
      <dl className={styles.details}>
        <div>
          <dt>
            <ApartmentOutlined /> 部门
          </dt>
          <dd>{profile.department}</dd>
        </div>
        <div>
          <dt>
            <UserOutlined /> 职位
          </dt>
          <dd>{profile.jobTitle}</dd>
        </div>
        <div>
          <dt>
            <CalendarOutlined /> 加入时间
          </dt>
          <dd>{profile.joinedAt ? dayjs(profile.joinedAt).format('YYYY.MM.DD') : '暂无记录'}</dd>
        </div>
      </dl>
      <input
        hidden
        type="file"
        accept="image/jpeg,image/png,image/webp"
        ref={file}
        onChange={(event) => {
          const image = event.target.files?.[0];
          event.target.value = '';
          if (image) void select(image);
        }}
      />
      <Button block loading={busy} disabled={disabled} onClick={() => file.current?.click()}>
        更换头像
      </Button>
      {avatar && (
        <Button type="link" disabled={disabled || busy} onClick={() => onAvatar('')}>
          恢复默认头像
        </Button>
      )}
    </section>
  );
}
