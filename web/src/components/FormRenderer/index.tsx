import type { FormInstance } from 'antd';
import { Card, Form, Tabs } from 'antd';
import { type CSSProperties, type ReactElement, useEffect, useState } from 'react';
import { fieldLabels } from '@/form-apps/constants';
import type { FormSchema, LayoutNode, Values } from '../../form-apps/types';
import { tabPathForField } from '../../form-apps/utils/layoutTree';
import { registry } from './constants/registry';
import styles from './FormRenderer.module.css';

export { fieldTypes, registry } from './constants/registry';

export function FormRenderer({
  fields,
  layout,
  form,
  initialValues,
  onFinish,
  disabled,
}: FormSchema & {
  form?: FormInstance<Values>;
  initialValues?: Values;
  disabled?: boolean;
  onFinish?: (values: Values) => void;
}) {
  const [formInstance] = Form.useForm(form);
  const [tabs, setTabs] = useState<Record<string, string>>({});
  const [focus, setFocus] = useState<string>();
  const byId = new Map(fields.map((field) => [field.id, field]));

  useEffect(() => {
    if (!focus) return;
    formInstance.scrollToField(focus, { focus: true });
    setFocus(undefined);
  }, [focus, formInstance]);

  function render(nodes: LayoutNode[]): ReactElement[] {
    return nodes.flatMap((node) => {
      if (node.type === 'field') {
        const field = byId.get(node.fieldId);
        if (!field) return [];
        const item = registry[field.type];
        return [
          <Form.Item
            key={node.id}
            name={field.id}
            label={field.label || fieldLabels[field.type]}
            rules={[
              {
                required: field.required,
                type: field.type === 'number' ? 'number' : 'string',
                whitespace: field.type === 'text' && field.required,
                message: `请填写${field.label || '该字段'}`,
              },
            ]}
            {...item.item}
          >
            {item.control(field)}
          </Form.Item>,
        ];
      }
      if (node.type === 'card')
        return [
          <Card key={node.id} size="small" title={node.title} className={styles.renderedLayout}>
            {render(node.children)}
          </Card>,
        ];
      if (node.type === 'tabs')
        return [
          <Tabs
            key={node.id}
            size="small"
            className={styles.renderedLayout}
            activeKey={
              node.children.some((pane) => pane.id === tabs[node.id])
                ? tabs[node.id]
                : node.children[0]?.id
            }
            onChange={(id) => setTabs((previous) => ({ ...previous, [node.id]: id }))}
            items={node.children.flatMap((pane) =>
              pane.type === 'tab'
                ? [
                    {
                      key: pane.id,
                      label: pane.title,
                      forceRender: true, // Validate required fields before the user visits every tab.
                      children: render(pane.children),
                    },
                  ]
                : [],
            )}
          />,
        ];
      if (node.type === 'row')
        return [
          <div
            key={node.id}
            className={styles.renderedColumns}
            style={{ '--layout-columns': node.children.length } as CSSProperties}
          >
            {render(node.children)}
          </div>,
        ];
      return [
        <div key={node.id} className={styles.renderedColumn}>
          {render(node.children)}
        </div>,
      ];
    });
  }

  return (
    <Form<Values>
      form={formInstance}
      initialValues={initialValues}
      layout="vertical"
      onFinish={onFinish}
      onFinishFailed={({ errorFields }) => {
        const id = errorFields[0]?.name[0];
        if (typeof id !== 'string') return;
        const path = tabPathForField(layout, id);
        if (path) setTabs((previous) => ({ ...previous, ...path }));
        setFocus(id);
      }}
      disabled={disabled}
    >
      {render(layout.children)}
    </Form>
  );
}
