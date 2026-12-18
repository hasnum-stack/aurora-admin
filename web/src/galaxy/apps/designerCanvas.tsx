import {
  ArrowDownOutlined,
  ArrowUpOutlined,
  DeleteOutlined,
  PlusOutlined,
} from '@ant-design/icons';
import { Button, Form, Space, Tabs, Tooltip } from 'antd';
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
  className,
}: {
  node: LayoutNode;
  index: number;
  parent: LayoutParent;
  label: string;
  actions: TreeActions;
  className?: string;
}) {
  const protectedNode =
    node.type !== 'field' &&
    (fieldIds(node).length !== 0 ||
      ((parent.type === 'row' || parent.type === 'tabs') && parent.children.length <= 1));
  return (
    <Space size={0} wrap className={className}>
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
    const label = field.label || fieldLabels[field.type];
    return (
      <div
        data-layout-item
        data-canvas-field
        data-node-kind="field"
        data-active={active}
        className={styles.canvasRow}
      >
        <div className={styles.canvasPreview}>
          <div inert data-field-preview>
            <Form.Item
              layout="vertical"
              label={label}
              required={field.required}
              className={styles.canvasItem}
            >
              {registry[field.type].control(field)}
            </Form.Item>
          </div>
          <button
            className={styles.canvasSelect}
            type="button"
            aria-label={label}
            aria-pressed={active}
            onClick={() => actions.select(node.id)}
          />
        </div>
        <div className={styles.canvasToolbar} data-field-toolbar>
          <LayoutHandle id={node.id} label={label} disabled={actions.locked} />
          <NodeActions
            node={node}
            index={index}
            parent={parent}
            label={label}
            actions={actions}
            className={styles.nodeActions}
          />
        </div>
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
        <button
          className={styles.layoutTitle}
          type="button"
          aria-pressed={active}
          onClick={() => actions.select(node.id)}
        >
          {label}
        </button>
        <div className={styles.layoutToolbar} data-layout-toolbar>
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
          {node.type !== 'col' && node.type !== 'tab' && (
            <LayoutHandle id={node.id} label={label} disabled={actions.locked} />
          )}
          <NodeActions
            node={node}
            index={index}
            parent={parent}
            label={label}
            actions={actions}
            className={styles.nodeActions}
          />
        </div>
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
