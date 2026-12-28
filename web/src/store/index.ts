import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

export type Role = 'admin' | 'viewer';
export type User = {
  id: number;
  name: string;
  username: string;
  permissions: string[];
  securityAdmin: boolean;
  avatar?: string;
  notifications?: boolean;
};
export const can = (user: User | null, code: string) => user?.permissions?.includes(code) ?? false;
type Preferences = { workspace: string; notifications: boolean };
type Workspace = {
  user: User | null;
  setUser: (user: User | null) => void;
  preferences: Preferences;
  setPreferences: (value: Preferences) => void;
};

export const useWorkspace = create<Workspace>()(
  persist(
    (set) => ({
      user: null,
      setUser: (user) => set({ user }),
      preferences: { workspace: '研发工作空间', notifications: true },
      setPreferences: (preferences) => set({ preferences }),
    }),
    {
      name: 'aurora-session-v3',
      storage: createJSONStorage(() => sessionStorage),
    },
  ),
);
