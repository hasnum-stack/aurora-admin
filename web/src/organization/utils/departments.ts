import type { Department } from '../types';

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
