import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { equalOption } from '../src/components/Chart/hooks/equalOption.ts';

test('chart option comparison ignores keys order, but detects nested values and removed data', () => {
  const option = { xAxis: { data: ['业务', '设计'] }, series: [{ data: [0, 2], type: 'bar' }] };
  assert.ok(
    equalOption(option, {
      series: [{ type: 'bar', data: [0, 2] }],
      xAxis: { data: ['业务', '设计'] },
    }),
  );
  assert.ok(!equalOption(option, { ...option, series: [{ data: [0, 3], type: 'bar' }] }));
  assert.ok(!equalOption(option, { ...option, series: [] }));
  assert.ok(!equalOption({ a: undefined }, { b: undefined }));
  assert.ok(!equalOption([undefined], new Array(1)));
});

test('option callback references, time values, and binary series data are handled explicitly', () => {
  const formatter = () => '设计';
  assert.ok(equalOption({ label: { formatter } }, { label: { formatter } }));
  assert.ok(!equalOption({ formatter }, { formatter: () => '设计' }));
  assert.ok(equalOption(new Date(0), new Date(0)));
  assert.ok(!equalOption(new Date(0), new Date(1)));
  assert.ok(equalOption(new Float32Array([1, 2]), new Float32Array([1, 2])));
  assert.ok(!equalOption(new Float32Array([1, 2]), new Float32Array([1, 3])));
});
