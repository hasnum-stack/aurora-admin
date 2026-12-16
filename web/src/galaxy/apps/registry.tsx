import {
  CalendarOutlined,
  EditOutlined,
  FieldNumberOutlined,
  UnorderedListOutlined,
} from '@ant-design/icons';
import type { FormInstance } from 'antd';
import { DatePicker, Form, Input, InputNumber, Select } from 'antd';
import dayjs, { type Dayjs } from 'dayjs';
import type { ComponentType, ReactElement } from 'react';
import { fieldLabels, fieldsInLayout } from './model';
import type { Field, FieldType, FormSchema, Values } from './types';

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
  return (
    <Form<Values>
      form={form}
      initialValues={initialValues}
      layout="vertical"
      onFinish={onFinish}
      disabled={disabled}
    >
      {fieldsInLayout(fields, layout).map((field) => {
        const item = registry[field.type];
        return (
          <Form.Item
            key={field.id}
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
          </Form.Item>
        );
      })}
    </Form>
  );
}
