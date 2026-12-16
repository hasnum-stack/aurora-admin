import { Alert } from 'antd';
import { isMock } from '@/services/client';
import type { Department } from './types';

// Paths keep identically named departments under different parents distinguishable.
export function departmentPath(departments: Department[], department: Department): string {
  const path = [department.name];
  const seen = new Set([department.id]);
  let parentId = department.parentId;
  while (parentId && !seen.has(parentId)) {
    const parent = departments.find((d) => d.id === parentId);
    if (!parent) break;
    seen.add(parent.id);
    path.unshift(parent.name);
    parentId = parent.parentId;
  }
  return path.join(' / ');
}

export function departmentOptions(departments: Department[]) {
  return departments.map((department) => ({
    value: department.id,
    label: departmentPath(departments, department),
  }));
}

export function MockOrganizationNotice() {
  return isMock ? (
    <Alert
      type="info"
      showIcon
      title="公开预览：组织示例仅供查看。新建、授权与登录验证请使用私有连库环境。"
      style={{ marginBottom: 16 }}
    />
  ) : null;
}
