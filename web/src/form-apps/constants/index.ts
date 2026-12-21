import type { FieldType } from '../types/index.ts';

export const maxMenuDepth = 3;
export const maxFields = 40;
export const fieldLabels: Record<FieldType, string> = {
  text: '单行文本',
  number: '数字',
  select: '下拉选择',
  date: '日期',
};
export const accessLabels = { read: '仅查看', write: '查看和填写', manage: '管理者' };
export const appIcons = [
  { value: 'form', label: '表单' },
  { value: 'calendar', label: '日程' },
  { value: 'clipboard', label: '档案' },
  { value: 'folder', label: '文件夹' },
];
