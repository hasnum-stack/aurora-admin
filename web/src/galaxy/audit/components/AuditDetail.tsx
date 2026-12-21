import { AuditOutlined, MinusOutlined, PlusOutlined, SwapOutlined } from '@ant-design/icons';
import { Drawer, Empty, Space, Tag, Typography, theme } from 'antd';
import dayjs from 'dayjs';
import type { CSSProperties } from 'react';
import { actionLabels, moduleLabels, resultLabels } from '@/audit/constants';
import type { AuditLog } from '../../../audit/types';
import { diffSnapshots, displayValue, labelFor, type SetChange } from '../../../audit/utils/diff';
import styles from '../audit.module.css';

const kinds = {
  added: { label: '新增', color: 'success', icon: <PlusOutlined /> },
  removed: { label: '移除', color: 'error', icon: <MinusOutlined /> },
  changed: { label: '修改', color: 'processing', icon: <SwapOutlined /> },
} as const;

function Changes({ title, items }: { title: string; items: SetChange[] }) {
  if (!items.length) return null;
  return (
    <section className={styles.detailSection}>
      <h3>{title}</h3>
      <ul className={styles.changeList}>
        {items.map(({ name, code, before, after, kind }) => (
          <li key={code ?? name}>
            <Tag color={kinds[kind].color} icon={kinds[kind].icon}>
              {kinds[kind].label}
            </Tag>
            <div>
              <strong>{name}</strong>
              {code && <code>{code}</code>}
              {(before || after) && <p>{[before, after].filter(Boolean).join(' → ')}</p>}
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function AuditDetail({ row, onClose }: { row: AuditLog | null; onClose: () => void }) {
  const { token } = theme.useToken();
  const diff = row ? diffSnapshots(row.before, row.after) : null;
  const hasChanges =
    !!diff && !!(diff.fields.length || diff.permissionChanges.length || diff.roleChanges.length);
  return (
    <Drawer
      open={!!row}
      onClose={onClose}
      size="large"
      destroyOnHidden
      styles={{ body: { padding: 'clamp(16px, 3vw, 28px)' } }}
      title={
        <Space>
          <AuditOutlined />
          审计详情
        </Space>
      }
    >
      {row && diff && (
        <div
          className={styles.detail}
          style={
            {
              '--audit-soft': token.colorPrimaryBg,
              '--audit-muted': token.colorTextSecondary,
              '--audit-border': token.colorBorderSecondary,
              '--audit-bg': token.colorBgLayout,
            } as CSSProperties
          }
        >
          <div className={styles.detailLead}>
            <Space wrap size={8}>
              <Tag
                color={
                  row.result === 'success'
                    ? 'success'
                    : row.result === 'failure'
                      ? 'error'
                      : 'default'
                }
              >
                {labelFor(resultLabels, row.result)}
              </Tag>
              <Typography.Text type="secondary">记录 #{row.id}</Typography.Text>
            </Space>
            <h2>{row.targetName || row.targetId || '未定位对象'}</h2>
            <p>
              {row.message ||
                `${labelFor(actionLabels, row.action)} · ${labelFor(moduleLabels, row.module)}`}
            </p>
          </div>
          <dl className={styles.metadata}>
            <div>
              <dt>操作人</dt>
              <dd>{row.actorName || '未知操作人'}</dd>
            </div>
            <div>
              <dt>业务模块</dt>
              <dd>{labelFor(moduleLabels, row.module)}</dd>
            </div>
            <div>
              <dt>操作类型</dt>
              <dd>{labelFor(actionLabels, row.action)}</dd>
            </div>
            <div>
              <dt>操作时间</dt>
              <dd>
                {dayjs(row.occurredAt).isValid()
                  ? dayjs(row.occurredAt).format('YYYY-MM-DD HH:mm:ss')
                  : '—'}
              </dd>
            </div>
            {row.targetId && (
              <div>
                <dt>对象 ID</dt>
                <dd>{row.targetId}</dd>
              </div>
            )}
          </dl>

          <Changes title="权限变更" items={diff.permissionChanges} />
          <Changes title="角色分配变更" items={diff.roleChanges} />

          {!!diff.fields.length && (
            <section className={styles.detailSection}>
              <h3>
                {row.before && row.after ? '字段变化' : row.after ? '新建后的内容' : '操作前的内容'}
              </h3>
              <dl className={styles.fieldList}>
                {diff.fields.map(({ key, label, before, after }) => (
                  <div key={key} className={styles.diffRow}>
                    <dt>{label}</dt>
                    <dd>
                      {row.before && (
                        <span>
                          <small>操作前</small>
                          {displayValue(key, before)}
                        </span>
                      )}
                      {row.after && (
                        <span data-after>
                          <small>操作后</small>
                          {displayValue(key, after)}
                        </span>
                      )}
                    </dd>
                  </div>
                ))}
              </dl>
            </section>
          )}
          {!hasChanges && (
            <Empty
              className={styles.emptyDetail}
              image={Empty.PRESENTED_IMAGE_SIMPLE}
              description={
                row.before || row.after ? '没有可展示的字段变化' : '此记录没有可比较的快照'
              }
            />
          )}
        </div>
      )}
    </Drawer>
  );
}
