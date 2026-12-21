import { deepStrictEqual, equal, ok } from 'node:assert/strict';
import { test } from 'node:test';
import {
  canvasScrollStep,
  resolveCanvasPlacement,
} from '../src/components/FormDesigner/utils/canvasPlacement.ts';
import { maxFields } from '../src/form-apps/constants/index.ts';
import type { Field } from '../src/form-apps/types/index.ts';
import { addField, createLayout, fieldsInLayout } from '../src/form-apps/utils/fields.ts';
import { fieldIds } from '../src/form-apps/utils/layoutTree.ts';

const viewport = { left: 100, right: 440, top: 20, bottom: 180 };
const rows = [
  { top: 34, bottom: 74 },
  { top: 82, bottom: 122 },
];
const at = (y: number) => resolveCanvasPlacement({ x: 120, y }, viewport, rows);

test('empty, first, middle, and last slots follow the pointer, not the ghost', () => {
  equal(resolveCanvasPlacement({ x: 99, y: 60 }, viewport, rows), null);
  equal(resolveCanvasPlacement({ x: 440, y: 60 }, viewport, rows), null);
  equal(at(180), null);
  deepStrictEqual(resolveCanvasPlacement({ x: 120, y: 60 }, viewport, []), {
    index: 0,
    lineY: null,
  });
  deepStrictEqual(at(53), { index: 0, lineY: 30 });
  for (const y of [54, 72, 78, 99]) {
    deepStrictEqual(at(y), { index: 1, lineY: 78 });
  }
  deepStrictEqual(at(102), { index: 2, lineY: 126 });
});

test('edge scrolling activates only inside the viewport, toward the closest vertical edge', () => {
  equal(canvasScrollStep({ x: 50, y: 25 }, viewport), 0);
  equal(canvasScrollStep({ x: 150, y: 100 }, viewport), 0);
  ok(canvasScrollStep({ x: 150, y: 21 }, viewport) < canvasScrollStep({ x: 150, y: 40 }, viewport));
  ok(
    canvasScrollStep({ x: 150, y: 179 }, viewport) > canvasScrollStep({ x: 150, y: 160 }, viewport),
  );
});

test('drop inserts one stable reference without modifying other fields; click defaults to end', () => {
  const first: Field = { id: 'first', type: 'text', label: '姓名', required: true };
  const last: Field = { id: 'last', type: 'date', label: '日期', required: false };
  const fields = [first, last];
  const draft = { draft: fields, draftLayout: createLayout(fields) };
  const result = addField(draft, 'select', 1);
  ok(result);
  const { field, patch } = result;
  deepStrictEqual(fieldsInLayout(patch.draft, patch.draftLayout), [first, field, last]);
  deepStrictEqual(fieldsInLayout(draft.draft, draft.draftLayout), [first, last]);
  deepStrictEqual(field.options, ['选项 1', '选项 2']);
  const next = addField(patch, 'date');
  ok(next);
  equal(fieldIds(next.patch.draftLayout).at(-1), next.field.id);
  for (const invalid of [-1, 0.5, 4, NaN]) equal(addField(patch, 'number', invalid), null);
  const full = Array.from({ length: maxFields }, (_, i) => ({ ...first, id: String(i) }));
  equal(addField({ draft: full, draftLayout: createLayout(full) }, 'number', 0), null);
});
