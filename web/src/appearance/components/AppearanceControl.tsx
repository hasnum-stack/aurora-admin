import { BgColorsOutlined, CheckOutlined } from '@ant-design/icons';
import { Button, Popover, Slider, theme } from 'antd';
import { type CSSProperties, useEffect, useRef, useState } from 'react';
import { useMediaQuery } from '@/layouts/hooks/useMediaQuery';
import { backgrounds } from '../constants/backgrounds';
import { appearancePresets, backgroundIds } from '../constants/presets';
import { useAppearanceStore } from '../store';
import styles from './AppearanceControl.module.css';

export function AppearanceControl() {
  const { appearance, state, sync, signedIn, select, previewOpacity, commitOpacity, retry } =
    useAppearanceStore();
  const { token } = theme.useToken();
  const [open, setOpen] = useState(false);
  const narrow = useMediaQuery('(max-width: 570px)');
  const trigger = useRef<HTMLButtonElement>(null);
  const selected = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    const frame = requestAnimationFrame(() => selected.current?.focus());
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      setOpen(false);
      trigger.current?.focus();
    };
    document.addEventListener('keydown', onKey);
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const percent = Math.round(appearance.backgroundOpacity * 100);
  const failed = state === 'failed' || sync === 'failed';
  function getFeedback() {
    if (state === 'failed') return '外观未保存，当前仅预览';
    if (sync === 'failed') return '暂未同步已保存外观';
    if (sync === 'loading') return '正在同步已保存外观…';
    if (state === 'saving') return '正在保存…';

    return signedIn ? '调整后自动保存' : '仅预览，不保存至账号';
  }

  const feedback = getFeedback();

  const content = (
    <section
      aria-label="工作空间外观"
      className={styles.panel}
      style={
        {
          '--accent': token.colorPrimary,
          '--accent-soft': token.colorPrimaryBg,
          '--accent-edge': token.colorPrimaryBorder,
          '--panel-line': token.colorBorderSecondary,
          '--panel-muted': token.colorTextSecondary,
          '--panel-error': token.colorErrorText,
        } as CSSProperties
      }
    >
      <div className={styles.heading}>
        <strong>工作空间外观</strong>
        <span>选择一套背景与主题配色</span>
      </div>
      <fieldset className={styles.presets} aria-label="预设背景">
        {backgroundIds.map((id) => {
          const active = appearance.themeBackgroundId === id;
          const { label, colorPrimary } = appearancePresets[id];
          return (
            <button
              key={id}
              type="button"
              ref={active ? selected : undefined}
              className={styles.preset}
              aria-pressed={active}
              disabled={sync !== 'ready'}
              onClick={() => select(id)}
            >
              <span className={styles.preview}>
                <img src={backgrounds[id].thumb} alt="" />
                {active && (
                  <span className={styles.check}>
                    <CheckOutlined aria-hidden />
                  </span>
                )}
              </span>
              <span className={styles.label}>
                <i style={{ background: colorPrimary }} aria-hidden />
                {label}
              </span>
            </button>
          );
        })}
      </fieldset>
      <div className={styles.controls}>
        <div className={styles.opacityLabel}>
          <strong>背景浓度</strong>
          <span>{percent}%</span>
        </div>
        <Slider
          ariaLabelForHandle="背景浓度"
          ariaValueTextFormatterForHandle={(value) => `${value}%`}
          disabled={sync !== 'ready'}
          min={0}
          max={30}
          value={percent}
          onChange={previewOpacity}
          onChangeComplete={commitOpacity}
          tooltip={{ formatter: (value) => `${value}%` }}
        />
        <div className={styles.scale}>
          <span>纯底色</span>
          <span>背景更明显</span>
        </div>
        <div className={styles.feedback} data-failed={failed}>
          <span role="status">{feedback}</span>
          {failed && (
            <Button type="link" size="small" onClick={retry}>
              重试
            </Button>
          )}
        </div>
      </div>
    </section>
  );

  return (
    <Popover
      content={content}
      trigger="click"
      placement={narrow ? 'bottom' : 'bottomRight'}
      open={open}
      onOpenChange={setOpen}
    >
      <Button
        type="text"
        shape="circle"
        ref={trigger}
        icon={<BgColorsOutlined />}
        title="外观设置"
        aria-label="外观设置"
        aria-expanded={open}
        style={open ? { color: token.colorPrimary, background: token.colorPrimaryBg } : undefined}
      />
    </Popover>
  );
}
