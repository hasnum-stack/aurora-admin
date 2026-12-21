import type { AppDraft } from '@/form-apps/types';

export type FormDesignerProps = {
  value: AppDraft;
  onChange: (patch: Partial<AppDraft>) => void;
  selectedId?: string;
  onSelect: (id?: string) => void;
  disabled: boolean;
  isLocked: () => boolean;
};
