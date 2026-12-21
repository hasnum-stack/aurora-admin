export type FieldType = 'text' | 'number' | 'select' | 'date';
export type Field = {
  id: string;
  type: FieldType;
  label: string;
  required: boolean;
  placeholder?: string;
  options?: string[];
};
export type LayoutKind = 'row' | 'col' | 'tabs' | 'tab' | 'card';
export type FieldNode = { id: string; type: 'field'; fieldId: string };
export type ContainerNode = {
  id: string;
  type: LayoutKind;
  title?: string;
  children: LayoutNode[];
};
export type LayoutNode = FieldNode | ContainerNode;
export type LayoutRoot = { id: 'root'; type: 'root'; children: LayoutNode[] };
export type FormSchema = { fields: Field[]; layout: LayoutRoot };
export type AppGrant = { roleId: number; access: 'read' | 'write' };
export type FormApp = {
  id: number;
  name: string;
  icon: string;
  description: string;
  revision: number;
  version: number;
  dirty: boolean;
  access: AppGrant['access'] | 'manage';
  fields: Field[];
  layout: LayoutRoot;
  draft?: Field[];
  draftLayout?: LayoutRoot;
  grants?: AppGrant[];
  updatedAt: string;
};
export type AppDraft = Pick<FormApp, 'name' | 'icon' | 'description'> & {
  draft: Field[];
  draftLayout: LayoutRoot;
};
export type MenuNode = { id: string; name: string; appId?: number; children?: MenuNode[] };
export type Catalog = { apps: FormApp[]; menu: MenuNode[]; menuRevision: number };
export type Values = Record<string, string | number>;
export type FormRow = {
  id: number;
  version: number;
  revision: number;
  values: Values;
  creatorName: string;
  createdAt: string;
  updatedAt: string;
  fields: Field[];
  layout: LayoutRoot;
};
export type RowPage = { items: FormRow[]; total: number };
export type RowQuery = { page: number; pageSize: number; q: string };
