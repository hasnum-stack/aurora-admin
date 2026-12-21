import styles from './Brand.module.css';

export function Brand({ compact = false }: { compact?: boolean }) {
  return (
    <div className={styles.brand}>
      <span className={styles.symbol} aria-hidden>
        <i />
        <i />
        <i />
      </span>
      {!compact && (
        <div>
          <strong>AURORA</strong>
          <small>OPERATIONS STUDIO</small>
        </div>
      )}
    </div>
  );
}
