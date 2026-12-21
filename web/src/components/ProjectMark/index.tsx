import { AppstoreOutlined } from '@ant-design/icons';
import styles from './ProjectMark.module.css';

export function ProjectMark({ color }: { color: string }) {
  return (
    <span className={styles.projectMark} style={{ background: `${color}16`, color }}>
      <AppstoreOutlined />
    </span>
  );
}
