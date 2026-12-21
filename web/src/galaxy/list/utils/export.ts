import type { Project } from '../../../projects/types';

function cell(value: string | number) {
  const text = String(value);
  // Spreadsheet clients may execute values beginning with a formula marker.
  const safe = /^[\s\p{Cc}]*[=+@-]/u.test(text) ? `'${text}` : text;
  return `"${safe.replaceAll('"', '""')}"`;
}

export function exportProjects(rows: Project[]) {
  const data = [
    ['项目', '编号', '负责人', '部门', '进度 (%)', '状态', '截止日期'],
    ...rows.map((p) => [p.name, p.code, p.owner, p.team, p.progress, p.status, p.deadline]),
  ];
  const csv = `\ufeff${data.map((r) => r.map(cell).join(',')).join('\r\n')}`;
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8;' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = 'aurora-projects.csv';
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
