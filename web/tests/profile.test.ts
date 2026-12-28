import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Profile } from '../src/galaxy/personal-center/types/index.ts';
import { deviceLabel } from '../src/galaxy/personal-center/utils/device.ts';
import { profileInput } from '../src/galaxy/personal-center/utils/profile.ts';

test('profile update excludes identity, organization, role and notification preference', () => {
  const value: Profile = {
    name: '林晓',
    email: 'demo@example.com',
    phone: '',
    bio: '你好',
    avatar: '',
    username: 'admin',
    department: '研发部',
    jobTitle: '工程师',
    roleNames: ['管理员'],
    joinedAt: null,
    notifications: false,
  };
  assert.deepEqual(profileInput(value), {
    name: '林晓',
    email: 'demo@example.com',
    phone: '',
    bio: '你好',
    avatar: '',
  });
});
test('login history describes the recorded browser without assigning a current device', () => {
  assert.equal(
    deviceLabel('Mozilla/5.0 (Windows NT 10.0) Chrome/131 Safari/537.36 Edg/131'),
    'Windows · Edge',
  );
  assert.equal(
    deviceLabel('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Chrome/131 Safari/537.36'),
    'macOS · Chrome',
  );
  assert.equal(
    deviceLabel('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) Safari/605.1.15'),
    'iOS / iPadOS · Safari',
  );
  assert.equal(deviceLabel(''), '未知系统 · 未知浏览器');
});
