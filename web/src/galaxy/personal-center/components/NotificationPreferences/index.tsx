import { Switch } from 'antd';
import type { Profile } from '../../types';
import styles from './index.module.css';

export function NotificationPreferences({
  profile,
  saving,
  save,
}: {
  profile: Profile;
  saving: boolean;
  save: (value: boolean) => Promise<boolean>;
}) {
  return (
    <>
      <h2 className={styles.title}>消息偏好</h2>
      <p className={styles.description}>此设置仅影响当前账号在工作空间中的通知提示。</p>
      <div className={styles.row}>
        <div>
          <strong>显示通知红点</strong>
          <p>关闭后仍可进入动态记录页面查看消息。</p>
        </div>
        <Switch
          aria-label="显示通知红点"
          checked={profile.notifications}
          loading={saving}
          onChange={(notifications) => void save(notifications)}
        />
      </div>
    </>
  );
}
