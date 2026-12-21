import { CalendarOutlined, FolderOutlined, FormOutlined, ProfileOutlined } from '@ant-design/icons';
import { Alert, Tag } from 'antd';
import { isMock } from '@/services/client';
import type { FormApp } from '../types';
import styles from './AppVisuals.module.css';

const icons = {
  form: FormOutlined,
  calendar: CalendarOutlined,
  clipboard: ProfileOutlined,
  folder: FolderOutlined,
};
export function AppIcon({ icon, boxed = false }: { icon: string; boxed?: boolean }) {
  const Icon = Object.hasOwn(icons, icon) ? icons[icon as keyof typeof icons] : FormOutlined;
  return boxed ? (
    <span className={styles.appIcon}>
      <Icon />
    </span>
  ) : (
    <Icon />
  );
}
export function VersionTag({ app }: { app: FormApp }) {
  return (
    <>
      {app.version ? <Tag color="success">已发布 · V{app.version}</Tag> : <Tag>未发布</Tag>}
      {!!app.version && app.dirty && <Tag color="warning">有未发布的修改</Tag>}
    </>
  );
}
export function MockNotice() {
  return isMock ? (
    <Alert
      className={styles.notice}
      type="info"
      showIcon
      title="公开演示：这里的应用、授权和表单记录只保存在当前浏览器，不连接真实环境。"
    />
  ) : null;
}
