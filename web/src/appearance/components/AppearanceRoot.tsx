import { App as AntApp, ConfigProvider } from 'antd';
import zhCN from 'antd/locale/zh_CN';
import { type PropsWithChildren, useMemo } from 'react';
import { createTheme } from '@/styles/theme';
import { useAppearanceSession } from '../hooks/useAppearanceSession';
import { useAppearanceStore } from '../store';
import { AppearanceFrame } from './AppearanceFrame';

export function AppearanceRoot({ owner, children }: PropsWithChildren<{ owner: number | null }>) {
  useAppearanceSession(owner);
  const currentOwner = useAppearanceStore((value) => value.owner);
  const color = useAppearanceStore((value) => value.appearance.theme.colorPrimary);
  const theme = useMemo(() => createTheme(color), [color]);

  // Do not render an old account's appearance while the new layout effect initializes.
  if (currentOwner !== owner) return null;

  return (
    <ConfigProvider locale={zhCN} theme={theme}>
      <AntApp>
        <AppearanceFrame>{children}</AppearanceFrame>
      </AntApp>
    </ConfigProvider>
  );
}
