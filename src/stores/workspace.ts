import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

export type Role = 'admin' | 'viewer';
export type User = { role: Role; name: string };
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
      name: 'aurora-session-v2',
      storage: createJSONStorage(() => sessionStorage),
    },
  ),
);
