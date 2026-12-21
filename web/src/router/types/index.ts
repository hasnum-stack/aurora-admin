import type { ReactNode } from 'react';

export type Navigation = {
  path: string;
  label: string;
  icon?: ReactNode;
  page?: ReactNode;
  children?: Navigation[];
  permission?: string;
};
