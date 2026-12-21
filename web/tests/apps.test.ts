import { deepStrictEqual, equal, throws } from 'node:assert/strict';
import { test } from 'node:test';
import type { Field, MenuNode } from '../src/form-apps/types/index.ts';
import {
  createLayout,
  fieldsInLayout,
  firstRows,
  normalizeFields,
} from '../src/form-apps/utils/fields.ts';
import { flattenMenu, menuPath, moveMenu } from '../src/form-apps/utils/menu.ts';

const fields: Field[] = [
  { id: 'title', label: ' 标题 ', required: true, type: 'text' },
  { id: 'amount', label: '金额', required: false, type: 'number' },
  { id: 'state', label: '类型', required: false, type: 'select', options: [' A ', ' B '] },
];
test('form mapping uses stable field IDs, preserves zero, and normalizes a draft before publishing', () => {
  equal(normalizeFields(fields)[0].label, '标题');
  deepStrictEqual(normalizeFields(fields)[2].options, ['A', 'B']);
  deepStrictEqual(firstRows({ title: '出差', amount: 0, state: ' ', old: '不提交' }, fields), {
    title: '出差',
    amount: 0,
  });
  throws(() => normalizeFields([...fields, { ...fields[0], id: 'new' }]), /字段名称重复/);
  throws(() => normalizeFields([{ ...fields[2], options: ['A', 'A'] }]), /非空选项/);
});

const menu: MenuNode[] = [
  {
    id: 'work',
    name: '工作',
    children: [{ id: 'hr', name: '人事', children: [{ id: 'leave', name: '请假', appId: 42 }] }],
  },
  { id: 'tools', name: '工具', children: [] },
];
test('moving an app across menu groups preserves its ID and does not permit cycles or too much depth', () => {
  equal(moveMenu(menu, 'work', 'hr'), menu);
  equal(moveMenu(menu, 'hr', 'leave'), menu);
  equal(moveMenu(menu, 'work', 'tools'), menu);
  const next = moveMenu(menu, 'leave', 'tools');
  deepStrictEqual(menuPath(42, next), ['工具', '请假']);
  equal(flattenMenu(next).find(({ node }) => node.appId === 42)?.node.id, 'leave');
  deepStrictEqual(menuPath(42, moveMenu(next, 'leave', null)), ['请假']);
});

test('layout order is distinct from field definitions and references field IDs', () => {
  const layout = createLayout(fields);
  layout.children.reverse();
  deepStrictEqual(
    fieldsInLayout(fields, layout).map(({ id }) => id),
    ['state', 'amount', 'title'],
  );
  equal(fields[0].id, 'title');
});
