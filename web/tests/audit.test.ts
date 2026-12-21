import assert from 'node:assert/strict';
import { test } from 'node:test';
import dayjs from 'dayjs';
import { diffSnapshots, displayValue, labelFor } from '../src/audit/utils/diff.ts';
import { createAuditQuery } from '../src/galaxy/audit/utils/query.ts';

test('audit dates use local calendar days and an exclusive next-day end', () => {
  const date = dayjs('2026-12-16T17:08:00');
  const query = createAuditQuery(
    {
      range: [date, date],
      keyword: '  管理员 ',
      module: 'roles',
      result: 'success',
    },
    2,
    10,
    date,
  );
  assert.equal(query.from, new Date(2026, 11, 16).toISOString());
  assert.equal(query.to, new Date(2026, 11, 17).toISOString());
  assert.equal(query.todayStart, query.from);
  assert.equal(query.keyword, '管理员');
  assert.equal(query.page, 2);
  assert.equal(query.pageSize, 10);
  assert.equal(createAuditQuery({}, 1, 20, date).from, undefined);
});

test('physical changes are distinguished from authorization array ordering', () => {
  const before = {
    name: '交付主管',
    roleIds: [7, 2],
    grants: [
      { code: 'projects.read', scope: 'custom', departmentIds: [3, 2] },
      { code: 'projects.export', scope: 'all', departmentIds: [] },
    ],
    progress: 0,
    enabled: false,
    untouched: { code: 1, date: 'today' },
  };
  const after = {
    ...before,
    roleIds: [2, 8],
    grants: [
      { code: 'audit.read', scope: 'all', departmentIds: [] },
      { code: 'projects.read', scope: 'custom', departmentIds: [2, 3] },
    ],
    progress: 40,
    enabled: true,
    untouched: { date: 'today', code: 1 },
  };
  const diff = diffSnapshots(before, after);
  assert.deepEqual(
    diff.fields.map(({ key }) => key),
    ['progress', 'enabled'],
  );
  assert.deepEqual(
    diff.roleChanges.map(({ name, kind }) => [name, kind]),
    [
      ['角色 #7', 'removed'],
      ['角色 #8', 'added'],
    ],
  );
  assert.deepEqual(
    diff.permissionChanges.map(({ code, name, kind }) => [code, name, kind]),
    [
      ['projects.export', '导出项目', 'removed'],
      ['audit.read', '查看全企业操作审计', 'added'],
    ],
  );
  const changed = diffSnapshots(
    { grants: before.grants },
    { grants: [{ code: 'projects.read', scope: 'all', departmentIds: [] }] },
  ).permissionChanges;
  assert.equal(changed[0].before, '指定部门 · #2、#3');
  assert.equal(changed[0].after, '全部数据');
  assert.equal(changed[0].kind, 'changed');
});

test('created and removed snapshots keep their available side; nulls and unknown values are safe', () => {
  const created = { name: '项目甲', progress: 0, deadline: null, active: false };
  assert.equal(diffSnapshots(null, created).fields.length, 4);
  assert.equal(diffSnapshots(created, null).fields[0].after, undefined);
  assert.deepEqual(diffSnapshots(null, null), {
    fields: [],
    permissionChanges: [],
    roleChanges: [],
  });
  assert.equal(displayValue('progress', 0), '0%');
  assert.equal(displayValue('enabled', false), '停用');
  assert.equal(displayValue('deadline', null), '—');
  assert.equal(labelFor({ a: 'A' }, 'new_action'), 'new_action');
  assert.equal(labelFor({ a: 'A' }, 'toString'), 'toString');
});
