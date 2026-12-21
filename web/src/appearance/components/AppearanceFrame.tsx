import { theme as antdTheme } from 'antd';
import type { CSSProperties, PropsWithChildren } from 'react';
import { backgrounds } from '../constants/backgrounds';
import { useAppearanceStore } from '../store';

export function AppearanceFrame({ children }: PropsWithChildren) {
  const appearance = useAppearanceStore((value) => value.appearance);
  const { token } = antdTheme.useToken();
  const style = {
    '--primary': token.colorPrimary,
    '--primary-hover': token.colorPrimaryHover,
    '--primary-soft': token.colorPrimaryBg,
    '--primary-border': token.colorPrimaryBorder,
    '--surface-base': token.colorBgLayout,
    '--surface': token.colorBgContainer,
    '--ink': token.colorText,
    '--muted': token.colorTextSecondary,
    '--border': token.colorBorderSecondary,
    '--background-photo': `url("${new URL(backgrounds[appearance.themeBackgroundId].image, document.baseURI).href}")`,
    '--background-opacity': appearance.backgroundOpacity,
  } as CSSProperties;
  return (
    <div className="appearance-shell" style={style} data-background={appearance.themeBackgroundId}>
      <div className="appearance-backdrop" aria-hidden="true" />
      {children}
    </div>
  );
}
