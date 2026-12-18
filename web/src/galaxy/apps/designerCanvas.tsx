import {
  ArrowDownOutlined,
  ArrowUpOutlined,
  DeleteOutlined,
  PlusOutlined,
} from '@ant-design/icons';
import { Button, Space, Tabs, Tooltip } from 'antd';
import { type CSSProperties, useEffect, useState } from 'react';
import styles from './apps.module.css';
import { LayoutHandle } from './designerDrag';
import { fieldIds, findLayout, type LayoutParent, layoutLabels } from './layoutTree';
import { fieldLabels } from './model';
import { registry } from './registry';
import type { ContainerNode, Field, LayoutNode, LayoutRoot } from './types';

type TreeActions = {
  fields: ReadonlyMap<string, Field>;
  current?: string;
  locked: boolean;
  select: (id: string) => void;
  shift: (id: string, parentId: string, index: number) => void;
  remove: (id: string) => void;
  addChild: (parent: ContainerNode, type: 'tab' | 'col') => string | undefined;
};

function Zone({ parent, actions }: { parent: LayoutParent; actions: TreeActions }) {
  return (
    <div className={styles.layoutZone} data-layout-zone={parent.id} data-zone-kind={parent.type}>
      {parent.children.length ? (
        parent.children.map((node, index) => (
          <CanvasItem key={node.id} node={node} index={index} parent={parent} actions={actions} />
        ))
      ) : (
        <div className={styles.layoutEmpty} data-empty-zone>
          {parent.type === 'root' ? '拖入字段或布局，开始设计表单' : '拖入字段或布局'}
        </div>
      )}
    </div>
  );
}

function NodeActions({
  node,
  index,
  parent,
  label,
  actions,
}: {
  node: LayoutNode;
  index: number;
  parent: LayoutParent;
  label: string;
  actions: TreeActions;
}) {
  const protectedNode =
    node.type !== 'field' &&
    (fieldIds(node).length !== 0 ||
      ((parent.type === 'row' || parent.type === 'tabs') && parent.children.length <= 1));
  return (
    <Space size={0}>
      <Button
        size="small"
        type="text"
        icon={<ArrowUpOutlined />}
        aria-label={`上移${label}`}
        disabled={actions.locked || index === 0}
        onClick={() => actions.shift(node.id, parent.id, index - 1)}
      />
      <Button
        size="small"
        type="text"
        icon={<ArrowDownOutlined />}
        aria-label={`下移${label}`}
        disabled={actions.locked || index === parent.children.length - 1}
        onClick={() => actions.shift(node.id, parent.id, index + 2)}
      />
      <Tooltip title={protectedNode ? '请先移出字段，并至少保留一列或一个标签页' : undefined}>
        <span>
          <Button
            size="small"
            type="text"
            danger
            icon={<DeleteOutlined />}
            aria-label={`删除${label}`}
            disabled={actions.locked || protectedNode}
            onClick={() => actions.remove(node.id)}
          />
        </span>
      </Tooltip>
    </Space>
  );
}

function CanvasItem({
  node,
  index,
  parent,
  actions,
}: {
  node: LayoutNode;
  index: number;
  parent: LayoutParent;
  actions: TreeActions;
}) {
  const active = actions.current === node.id;
  if (node.type === 'field') {
    const field = actions.fields.get(node.fieldId);
    if (!field) return null;
    const Icon = registry[field.type].icon;
    const label = field.label || '未命名字段';
    return (
      <div
        data-layout-item
        data-canvas-field
        data-node-kind="field"
        data-active={active}
        className={styles.canvasRow}
      >
        <LayoutHandle id={node.id} label={label} disabled={actions.locked} />
        <button
          className={styles.canvasSelect}
          type="button"
          aria-pressed={active}
          onClick={() => actions.select(node.id)}
        >
          <span className={styles.fieldIcon}>
            <Icon />
          </span>
          <span>
            <strong>
              {label}
              {field.required && <span className={styles.required}> *</span>}
            </strong>
            <small>{fieldLabels[field.type]}</small>
          </span>
        </button>
        <div className={styles.canvasControl} aria-hidden="true">
          {registry[field.type].control(field, true)}
        </div>
        <NodeActions node={node} index={index} parent={parent} label={label} actions={actions} />
      </div>
    );
  }
  const label = node.title || layoutLabels[node.type];
  return (
    <div
      data-layout-item
      data-node-kind={node.type}
      data-active={active}
      className={styles.layoutBox}
    >
      <div className={styles.layoutHeader}>
        {node.type !== 'col' && node.type !== 'tab' && (
          <LayoutHandle id={node.id} label={label} disabled={actions.locked} />
        )}
        <button
          className={styles.layoutTitle}
          type="button"
          aria-pressed={active}
          onClick={() => actions.select(node.id)}
        >
          {label}
        </button>
        {node.type === 'row' && (
          <Button
            size="small"
            type="text"
            icon={<PlusOutlined />}
            disabled={actions.locked || node.children.length >= 4}
            onClick={() => actions.addChild(node, 'col')}
          >
            加一列
          </Button>
        )}
        <NodeActions node={node} index={index} parent={parent} label={label} actions={actions} />
      </div>
      {node.type === 'row' ? (
        <div
          className={styles.layoutColumns}
          style={{ '--layout-columns': node.children.length } as CSSProperties}
        >
          {node.children.map((column, i) => (
            <CanvasItem key={column.id} node={column} index={i} parent={node} actions={actions} />
          ))}
        </div>
      ) : node.type === 'tabs' ? (
        <CanvasTabs node={node} actions={actions} />
      ) : (
        <Zone parent={node} actions={actions} />
      )}
    </div>
  );
}

function CanvasTabs({ node, actions }: { node: ContainerNode; actions: TreeActions }) {
  const [current, setCurrent] = useState(node.children[0]?.id);
  const activeNode = actions.current;
  const focusedTab = activeNode
    ? node.children.find((pane) => findLayout(pane, activeNode))?.id
    : undefined;
  useEffect(() => {
    if (focusedTab) setCurrent(focusedTab);
  }, [focusedTab]);
  const selected =
    focusedTab ??
    (node.children.some((child) => child.id === current) ? current : node.children[0]?.id);
  return (
    <Tabs
      size="small"
      activeKey={selected}
      onChange={(id) => {
        setCurrent(id);
        actions.select(id);
      }}
      tabBarExtraContent={
        <Button
          type="text"
          size="small"
          icon={<PlusOutlined />}
          disabled={actions.locked || node.children.length >= 8}
          onClick={() => {
            const id = actions.addChild(node, 'tab');
            if (id) setCurrent(id);
          }}
        >
          加标签页
        </Button>
      }
      items={node.children.map((pane, i) => ({
        key: pane.id,
        label: (
          <span
            data-layout-tab-target={pane.id}
            data-tab-count={pane.type === 'field' ? 0 : pane.children.length}
            title="可拖到标签名称，在这一页末尾插入"
          >
            {pane.type !== 'field' && pane.title ? pane.title : `标签页 ${i + 1}`}
          </span>
        ),
        children: <CanvasItem node={pane} index={i} parent={node} actions={actions} />,
      }))}
    />
  );
}

export function DesignerCanvas({ root, ...actions }: TreeActions & { root: LayoutRoot }) {
  return (
    <div className={styles.canvasContent}>
      <Zone parent={root} actions={actions} />
    </div>
  );
}
