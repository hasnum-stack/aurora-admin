import {
  CalendarOutlined,
  EditOutlined,
  FieldNumberOutlined,
  UnorderedListOutlined,
} from '@ant-design/icons';
import type { FormInstance } from 'antd';
import { Card, DatePicker, Form, Input, InputNumber, Select, Tabs } from 'antd';
import dayjs, { type Dayjs } from 'dayjs';
import {
  type ComponentType,
  type CSSProperties,
  type ReactElement,
  useEffect,
  useState,
} from 'react';
import styles from './apps.module.css';
import { tabPathForField } from './layoutTree';
import { fieldLabels } from './model';
import type { Field, FieldType, FormSchema, LayoutNode, Values } from './types';

type Registration = {
  icon: ComponentType;
  control: (field: Field, disabled?: boolean) => ReactElement;
  item?: {
    getValueProps?: (date?: string) => Record<string, unknown>;
    getValueFromEvent?: (date: Dayjs | null) => string | undefined;
  };
};

export const registry: Record<FieldType, Registration> = {
  text: {
    icon: EditOutlined,
    control: (field, disabled) => (
      <Input disabled={disabled} maxLength={500} placeholder={field.placeholder ?? '请输入'} />
    ),
  },
  number: {
    icon: FieldNumberOutlined,
    control: (field, disabled) => (
      <InputNumber
        disabled={disabled}
        style={{ width: '100%' }}
        placeholder={field.placeholder ?? '请输入数字'}
        min={-Number.MAX_SAFE_INTEGER}
        max={Number.MAX_SAFE_INTEGER}
      />
    ),
  },
  select: {
    icon: UnorderedListOutlined,
    control: (field, disabled) => (
      <Select
        disabled={disabled}
        allowClear
        placeholder={field.placeholder ?? '请选择'}
        options={field.options?.filter(Boolean).map((option) => ({ label: option, value: option }))}
      />
    ),
  },
  date: {
    icon: CalendarOutlined,
    control: (field, disabled) => (
      <DatePicker
        disabled={disabled}
        style={{ width: '100%' }}
        format="YYYY-MM-DD"
        placeholder={field.placeholder ?? '请选择日期'}
      />
    ),
    item: {
      getValueProps: (value) => ({ value: value ? dayjs(value) : null }),
      getValueFromEvent: (date) => date?.format('YYYY-MM-DD'),
    },
  },
};
export const fieldTypes = Object.keys(registry) as FieldType[];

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
