import { Card, Form, Input, Select, Space, Switch, Typography } from 'antd';
import { fieldTypes } from '@/components/FormRenderer';
import { appIcons, maxFields } from '@/form-apps/constants';
import type { AppDraft, ContainerNode, Field } from '@/form-apps/types';
import { addField } from '@/form-apps/utils/fields';
import {
  canPlace,
  deleteLayout,
  findLayout,
  hasTitle,
  insertLayout,
  layoutLabels,
  moveLayout,
  newContainer,
  paletteLayouts,
  renameLayout,
  type Slot,
} from '@/form-apps/utils/layoutTree';
import { DesignerCanvas } from './components/DesignerCanvas';
import {
  type DragItem,
  FieldCanvas,
  FieldPaletteButton,
  FormDesignerDrag,
  isFieldType,
  type PaletteItem,
} from './components/DesignerDrag';
import { layoutTemplates } from './constants/layoutTemplates';
import styles from './FormDesigner.module.css';
import type { FormDesignerProps } from './types';

export type { FormDesignerProps } from './types';

export function FormDesigner({
  value: draft,
  onChange: change,
  selectedId: current,
  onSelect: setCurrent,
  disabled: locked,
  isLocked,
}: FormDesignerProps) {
  const fields = new Map(draft.draft.map((field) => [field.id, field]));
  const selectedNode = current ? findLayout(draft.draftLayout, current)?.node : undefined;
  const selected = selectedNode?.type === 'field' ? fields.get(selectedNode.fieldId) : undefined;
  const container =
    selectedNode && selectedNode.type !== 'field' && selectedNode.type !== 'root'
      ? selectedNode
      : undefined;
  const canAdd = !locked && draft.draft.length < maxFields;
  function setLayout(layout: AppDraft['draftLayout'], id?: string) {
    if (layout === draft.draftLayout) return;
    change({ draftLayout: layout });
    setCurrent(id);
  }

  function add(
    type: PaletteItem,
    slot: Slot = { parentId: 'root', index: draft.draftLayout.children.length },
  ) {
    if (isLocked()) return;
    if (isFieldType(type)) {
      const result = addField(draft, type, slot);
      if (!result) return;
      change(result.patch);
      setCurrent(`f-${result.field.id}`);
      return;
    }
    const node = newContainer(type);
    setLayout(insertLayout(draft.draftLayout, node, slot), node.id);
  }

  // Static template shapes are only used for hit testing; actual insertion creates fresh IDs.
  function allows(item: DragItem, slot: Slot) {
    if (locked) return false;
    if (item.kind === 'new') {
      if (isFieldType(item.type))
        return canAdd && canPlace(draft.draftLayout, { id: '', type: 'field', fieldId: '' }, slot);
      return canPlace(draft.draftLayout, layoutTemplates[item.type], slot);
    }
    const entry = findLayout(draft.draftLayout, item.id)?.node;
    return !!entry && entry.type !== 'root' && canPlace(draft.draftLayout, entry, slot, true);
  }

  function shift(id: string, parentId: string, index: number) {
    if (!isLocked()) setLayout(moveLayout(draft.draftLayout, id, { parentId, index }), id);
  }

  function addChild(parent: ContainerNode, type: 'tab' | 'col') {
    if (isLocked()) return;
    const node = newContainer(type, parent.children.length + 1);
    const next = insertLayout(draft.draftLayout, node, {
      parentId: parent.id,
      index: parent.children.length,
    });
    if (next === draft.draftLayout) return;
    setLayout(next, node.id);
    return node.id;
  }

  function remove(id: string) {
    if (isLocked()) return;
    const node = findLayout(draft.draftLayout, id)?.node;
    const layout = deleteLayout(draft.draftLayout, id);
    if (layout === draft.draftLayout) return;
    change({
      draftLayout: layout,
      draft:
        node?.type === 'field'
          ? draft.draft.filter((field) => field.id !== node.fieldId)
          : draft.draft,
    });
    if (current && !findLayout(layout, current)) setCurrent(layout.children[0]?.id);
  }

  function modify(patch: Partial<Field>) {
    change({
      draft: draft.draft.map((field) =>
        field.id === selected?.id ? { ...field, ...patch } : field,
      ),
    });
  }
  return (
    <FormDesignerDrag>
      <div className={styles.designGrid}>
        <Card title="组件库" size="small">
          <Space orientation="vertical" size={8} style={{ display: 'flex' }}>
            <Typography.Text type="secondary">字段</Typography.Text>
            {fieldTypes.map((type) => (
              <FieldPaletteButton key={type} type={type} disabled={!canAdd} onAdd={add} />
            ))}
            <Typography.Text type="secondary">布局</Typography.Text>
            {paletteLayouts.map((type) => (
              <FieldPaletteButton key={type} type={type} disabled={locked} onAdd={add} />
            ))}
            <Typography.Text type="secondary">
              拖到画布指定位置，或点击添加到画布末尾。
            </Typography.Text>
          </Space>
        </Card>
        <Card
          title="表单画布"
          size="small"
          extra={
            <Typography.Text type="secondary">
              {draft.draft.length} / {maxFields} 字段
            </Typography.Text>
          }
        >
          <FieldCanvas
            disabled={locked}
            allows={allows}
            onPlace={(item, slot) => {
              if (item.kind === 'new') add(item.type, slot);
              else shift(item.id, slot.parentId, slot.index);
            }}
          >
            <DesignerCanvas
              root={draft.draftLayout}
              fields={fields}
              current={current}
              locked={locked}
              select={setCurrent}
              shift={shift}
              addChild={addChild}
              remove={remove}
            />
          </FieldCanvas>
        </Card>
        <div className={styles.propertyStack}>
          <Card title="应用属性" size="small">
            <Form layout="vertical" disabled={locked}>
              <Form.Item label="应用名称">
                <Input
                  aria-label="应用名称"
                  value={draft.name}
                  maxLength={60}
                  onChange={({ target }) => change({ name: target.value })}
                />
              </Form.Item>
              <Form.Item label="应用说明">
                <Input.TextArea
                  aria-label="应用说明"
                  value={draft.description}
                  maxLength={240}
                  rows={2}
                  onChange={({ target }) => change({ description: target.value })}
                />
              </Form.Item>
              <Form.Item label="应用图标">
                <Select
                  aria-label="应用图标"
                  options={appIcons}
                  value={draft.icon}
                  onChange={(icon) => change({ icon })}
                />
              </Form.Item>
            </Form>
          </Card>
          <Card title={container ? '布局属性' : '字段属性'} size="small">
            {selected ? (
              <Form layout="vertical" disabled={locked}>
                <Form.Item label="字段名称">
                  <Input
                    aria-label="字段名称"
                    value={selected.label}
                    maxLength={40}
                    onChange={({ target }) => modify({ label: target.value })}
                  />
                </Form.Item>
                <Form.Item label="输入提示">
                  <Input
                    aria-label="输入提示"
                    value={selected.placeholder ?? ''}
                    maxLength={100}
                    onChange={({ target }) => modify({ placeholder: target.value })}
                  />
                </Form.Item>
                {selected.type === 'select' && (
                  <Form.Item label="可选项" extra="每行一项，最多 30 项">
                    <Input.TextArea
                      aria-label="可选项"
                      value={selected.options?.join('\n') ?? ''}
                      rows={4}
                      maxLength={1830}
                      onChange={({ target }) => modify({ options: target.value.split('\n') })}
                    />
                  </Form.Item>
                )}
                <Form.Item label="填写必填">
                  <Switch
                    aria-label="填写必填"
                    checked={selected.required}
                    onChange={(required) => modify({ required })}
                  />
                </Form.Item>
              </Form>
            ) : container ? (
              <Form layout="vertical" disabled={locked}>
                <Typography.Text type="secondary">{layoutLabels[container.type]}</Typography.Text>
                {hasTitle(container) && (
                  <Form.Item label="布局名称">
                    <Input
                      aria-label="布局名称"
                      maxLength={40}
                      value={container.title ?? ''}
                      onChange={({ target }) =>
                        setLayout(
                          renameLayout(draft.draftLayout, container.id, target.value),
                          container.id,
                        )
                      }
                    />
                  </Form.Item>
                )}
              </Form>
            ) : (
              <Typography.Text type="secondary">选中画布里的字段或布局后编辑属性。</Typography.Text>
            )}
          </Card>
        </div>
      </div>
    </FormDesignerDrag>
  );
}
