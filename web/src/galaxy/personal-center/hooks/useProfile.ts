import { App } from 'antd';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useWorkspace } from '@/store';
import { readProfile, saveNotificationPreference, saveProfile } from '../services';
import type { Profile, ProfileInput } from '../types';

export function useProfile(owner: number) {
  const { message } = App.useApp();
  const [profile, setProfile] = useState<Profile>();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const read = useRef<AbortController | undefined>(undefined);
  const write = useRef<AbortController | undefined>(undefined);
  const current = useCallback(() => useWorkspace.getState().user?.id === owner, [owner]);
  const sync = useCallback(
    (value: Profile) => {
      if (!current()) return;
      setProfile(value);
      const user = useWorkspace.getState().user;
      if (user?.id === owner) {
        useWorkspace.getState().setUser({
          ...user,
          name: value.name,
          avatar: value.avatar,
          notifications: value.notifications,
        });
      }
    },
    [current, owner],
  );
  const reload = useCallback(() => {
    read.current?.abort();
    const controller = new AbortController();
    read.current = controller;
    setLoading(true);
    setError('');
    void readProfile(controller.signal)
      .then((value) => {
        if (!controller.signal.aborted && current()) sync(value);
      })
      .catch((err: unknown) => {
        if (!controller.signal.aborted && current())
          setError(err instanceof Error ? err.message : '读取个人资料失败');
      })
      .finally(() => {
        if (!controller.signal.aborted && current()) setLoading(false);
      });
  }, [current, sync]);

  useEffect(() => {
    reload();
    return () => {
      read.current?.abort();
      write.current?.abort();
    };
  }, [reload]);

  const writeProfile = async (mutate: (signal: AbortSignal) => Promise<Profile>) => {
    if (write.current || !current()) return false;
    const controller = new AbortController();
    write.current = controller;
    setSaving(true);
    try {
      const value = await mutate(controller.signal);
      if (!controller.signal.aborted && current()) {
        sync(value);
        message.success('已保存');
        return true;
      }
    } catch (err) {
      if (!controller.signal.aborted && current()) {
        message.error(err instanceof Error ? err.message : '保存失败');
      }
    } finally {
      write.current = undefined;
      if (!controller.signal.aborted && current()) setSaving(false);
    }
    return false;
  };
  return {
    profile,
    loading,
    error,
    reload,
    saving,
    save: (input: ProfileInput) => writeProfile((signal) => saveProfile(input, signal)),
    saveNotifications: (value: boolean) =>
      writeProfile((signal) => saveNotificationPreference(value, signal)),
  };
}
