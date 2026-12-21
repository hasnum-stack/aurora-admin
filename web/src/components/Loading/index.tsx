import { Spin } from 'antd';
import styles from './Loading.module.css';

export function Loading() {
  return (
    <div role="status" className={styles.loading}>
      <Spin />
      正在加载…
    </div>
  );
}
