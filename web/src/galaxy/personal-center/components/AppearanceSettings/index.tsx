import { Alert, Button, Slider } from 'antd';
import { useAppearanceStore } from '@/appearance';
import { backgrounds } from '@/appearance/constants/backgrounds';
import { appearancePresets, backgroundIds } from '@/appearance/constants/presets';
import styles from './index.module.css';

export function AppearanceSettings() {
  const { appearance, state, sync, select, previewOpacity, commitOpacity, retry } =
    useAppearanceStore();
  const percent = Math.round(appearance.backgroundOpacity * 100);
  return (
    <>
      <h2 className={styles.title}>外观设置</h2>
      <p className={styles.description}>选择背景和主题配色，修改后自动保存至当前账号。</p>
      <div className={styles.presets}>
        {backgroundIds.map((id) => (
          <button
            type="button"
            key={id}
            aria-pressed={appearance.themeBackgroundId === id}
            disabled={sync !== 'ready'}
            onClick={() => select(id)}
          >
            <img src={backgrounds[id].thumb} alt="" />
            <span>
              <i style={{ backgroundColor: appearancePresets[id].colorPrimary }} />
              {appearancePresets[id].label}
            </span>
          </button>
        ))}
      </div>
      <div className={styles.opacity}>
        <strong>背景浓度</strong>
        <span>{percent}%</span>
      </div>
      <Slider
        ariaLabelForHandle="背景浓度"
        disabled={sync !== 'ready'}
        min={0}
        max={30}
        value={percent}
        onChange={previewOpacity}
        onChangeComplete={commitOpacity}
      />
      {state === 'failed' || sync === 'failed' ? (
        <Alert
          type="warning"
          showIcon
          title="暂未保存或同步外观设置"
          action={
            <Button size="small" onClick={retry}>
              重试
            </Button>
          }
        />
      ) : (
        <span role="status" className={styles.status}>
          {sync === 'loading' ? '正在同步…' : state === 'saving' ? '正在保存…' : '调整后自动保存'}
        </span>
      )}
    </>
  );
}
