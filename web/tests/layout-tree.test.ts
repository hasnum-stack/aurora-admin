import { deepStrictEqual, equal, ok, throws } from 'node:assert/strict';
import { test } from 'node:test';
import type { ContainerNode, LayoutRoot } from '../src/form-apps/types/index.ts';
import {
  canPlace,
  deleteLayout,
  fieldIds,
  fieldNode,
  insertLayout,
  moveLayout,
  newContainer,
  normalizeLayout,
  tabPathForField,
} from '../src/form-apps/utils/layoutTree.ts';

const root = (children: LayoutRoot['children'] = []): LayoutRoot => ({
  id: 'root',
  type: 'root',
  children,
});
const at = (parentId: string, index = 0) => ({ parentId, index });

test('columns, tabs and cards accept fields without changing field IDs or duplicating definitions', () => {
  const row = newContainer('row');
  const tabs = newContainer('tabs');
  const card = newContainer('card');
  const field = fieldNode('existing');
  const other = fieldNode('other');
  const pane = tabs.children[1] as ContainerNode;
  const tree = root([row, tabs, other]);
  equal(insertLayout(tree, field, at(row.id)), tree);
  const nested = insertLayout(tree, card, at(pane.id));
  const withField = insertLayout(nested, field, at(row.children[0].id));
  const moved = moveLayout(withField, field.id, at(card.id));
  deepStrictEqual(fieldIds(moved), ['existing', 'other']);
  deepStrictEqual(tabPathForField(moved, 'existing'), { [tabs.id]: pane.id });
  deepStrictEqual(fieldIds(withField), ['existing', 'other']);
  deepStrictEqual(tabPathForField(withField, 'existing'), {});
  equal(deleteLayout(moved, tabs.id), moved);
  equal(moveLayout(moved, tabs.id, at(card.id)), moved);
  ok(canPlace(moved, other, at(card.id, 1), true));
  deepStrictEqual(fieldIds(moveLayout(moved, other.id, at(card.id, 0))), ['other', 'existing']);
  deepStrictEqual(fieldIds(normalizeLayout(moved, ['other', 'existing'])), ['existing', 'other']);
});

test('reject structural violations, missing fields, duplicate references and nested cycles', () => {
  const row = newContainer('row');
  const tab = newContainer('tab');
  const fld = fieldNode('x');
  throws(() => normalizeLayout(root([row, tab]), []), /对应布局/);
  throws(() => normalizeLayout(root([fld]), ['x', 'y']), /恰好/);
  throws(() => normalizeLayout(root([fld, { ...fld, id: 'newref' }]), ['x']), /引用无效/);
  throws(() => normalizeLayout(root([{ ...row, children: [] }]), []), /1 至 4/);
  const child = { ...newContainer('card'), children: [row] };
  const state = root([child]);
  equal(moveLayout(state, child.id, at(row.children[0].id)), state);
  const firstColumn = row.children[0];
  const single = root([{ ...row, children: [firstColumn] }]);
  equal(deleteLayout(single, firstColumn.id), single);
  equal(insertLayout(state, tab, at('root')), state);
});
