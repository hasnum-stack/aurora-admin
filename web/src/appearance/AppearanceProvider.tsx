import { App as AntApp, theme as antdTheme, ConfigProvider } from 'antd';
import zhCN from 'antd/locale/zh_CN';
import {
  type CSSProperties,
  createContext,
  type PropsWithChildren,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { isMock } from '@/services/client';
import { useWorkspace } from '@/stores/workspace';
import { createTheme } from '@/styles/theme';
import { backgrounds } from './assets';
import { cacheAppearance, readCachedAppearance } from './cache';
import {
  type Appearance,
  type BackgroundId,
  createAppearance,
  defaultAppearance,
  sameAppearance,
} from './model';
import { getAppearance, putAppearance } from './service';
import { createAppearanceWriter, type SaveState } from './writer';

type AppearanceContextValue = {
  appearance: Appearance;
  state: SaveState;
  sync: 'loading' | 'ready' | 'failed';
  signedIn: boolean;
  select: (id: BackgroundId) => void;
  previewOpacity: (percent: number) => void;
  commitOpacity: (percent: number) => void;
  retry: () => void;
};

const AppearanceContext = createContext<AppearanceContextValue | null>(null);
const mode = isMock ? 'mock' : 'api';

export function useAppearance() {
  const value = useContext(AppearanceContext);
  if (!value) throw new Error('Missing AppearanceProvider');
  return value;
}

function AppearanceFrame({ children }: PropsWithChildren) {
  const { appearance } = useAppearance();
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

function AppearanceSession({ owner, children }: PropsWithChildren<{ owner: number | null }>) {
  const [appearance, setAppearance] = useState(
    () => (owner === null ? null : readCachedAppearance(mode, owner)) ?? defaultAppearance,
  );
  const [state, setState] = useState<SaveState>('idle');
  const [sync, setSync] = useState<AppearanceContextValue['sync']>(
    owner === null ? 'ready' : 'loading',
  );
  const current = useRef(appearance);
  const writer = useRef<ReturnType<typeof createAppearanceWriter> | undefined>(undefined);
  const read = useRef<(() => void) | undefined>(undefined);

  useEffect(() => {
    if (owner === null) return;
    const id = owner;
    const scope = new AbortController();
    const { signal } = scope;
    const isCurrent = () => !signal.aborted && useWorkspace.getState().user?.id === id;
    const queue = createAppearanceWriter({
      signal,
      persist: (value) => putAppearance(id, value, signal),
      onSaved: (value) => {
        if (isCurrent() && !isMock) cacheAppearance(mode, id, value);
      },
      onState: (value) => {
        if (isCurrent()) setState(value);
      },
    });
    writer.current = queue;
    // The full PUT must start from the server value, not a potentially stale cache.
    read.current = () => {
      setSync('loading');
      void getAppearance(id, signal)
        .then((value) => {
          if (!isCurrent()) return;
          queue.confirm(value);
          current.current = value;
          setAppearance(value);
          if (!isMock) cacheAppearance(mode, id, value);
          setSync('ready');
        })
        .catch(() => {
          if (isCurrent()) setSync('failed');
        });
    };
    read.current();
    return () => {
      scope.abort();
      writer.current = undefined;
      read.current = undefined;
    };
  }, [owner]);

  const preview = (value: Appearance) => {
    if (sameAppearance(value, current.current)) return;
    current.current = value;
    setAppearance(value);
  };
  const setOpacity = (percent: number) =>
    createAppearance(current.current.themeBackgroundId, percent / 100);
  const theme = useMemo(
    () => createTheme(appearance.theme.colorPrimary),
    [appearance.theme.colorPrimary],
  );
  const context: AppearanceContextValue = {
    appearance,
    state,
    sync,
    signedIn: owner !== null,
    select(id) {
      if (sync !== 'ready' || current.current.themeBackgroundId === id) return;
      const next = createAppearance(id, current.current.backgroundOpacity);
      preview(next);
      writer.current?.submit(next);
    },
    previewOpacity(percent) {
      if (sync === 'ready') preview(setOpacity(percent));
    },
    commitOpacity(percent) {
      if (sync !== 'ready') return;
      const next = setOpacity(percent);
      preview(next);
      writer.current?.submit(next);
    },
    retry() {
      if (state === 'failed') writer.current?.submit(current.current);
      else if (sync === 'failed') read.current?.();
    },
  };
  return (
    <AppearanceContext.Provider value={context}>
      <ConfigProvider locale={zhCN} theme={theme}>
        <AntApp>
          <AppearanceFrame>{children}</AppearanceFrame>
        </AntApp>
      </ConfigProvider>
    </AppearanceContext.Provider>
  );
}

export function AppearanceProvider({
  owner,
  children,
}: PropsWithChildren<{ owner: number | null }>) {
  return (
    <AppearanceSession key={owner ?? 'guest'} owner={owner}>
      {children}
    </AppearanceSession>
  );
}
