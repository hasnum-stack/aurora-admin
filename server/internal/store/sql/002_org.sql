-- The legacy owner/team labels remain for audit. New code uses stable foreign keys.
CREATE TABLE departments (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  parent_id bigint REFERENCES departments(id) ON DELETE RESTRICT,
  name text NOT NULL CHECK (char_length(btrim(name)) BETWEEN 1 AND 60),
  position integer NOT NULL DEFAULT 0 CHECK (position BETWEEN 0 AND 100000),
  CHECK (parent_id IS DISTINCT FROM id)
);
CREATE UNIQUE INDEX departments_sibling_name ON departments (coalesce(parent_id, 0), lower(name));
CREATE INDEX departments_parent ON departments(parent_id);

CREATE TABLE users (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  username text NOT NULL UNIQUE CHECK (username ~ '^[a-z][a-z0-9._-]{2,39}$'),
  name text NOT NULL CHECK (char_length(btrim(name)) BETWEEN 1 AND 60),
  department_id bigint NOT NULL REFERENCES departments(id) ON DELETE RESTRICT,
  password_hash text,
  enabled boolean NOT NULL DEFAULT true,
  session_version bigint NOT NULL DEFAULT 1,
  job_title text NOT NULL DEFAULT '成员',
  color text NOT NULL DEFAULT '#5574e8',
  email text NOT NULL DEFAULT '',
  presence text NOT NULL DEFAULT '离线'
);
CREATE INDEX users_department ON users(department_id);

CREATE TABLE roles (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name text NOT NULL CHECK (char_length(btrim(name)) BETWEEN 1 AND 60),
  note text NOT NULL DEFAULT '',
  system_key text UNIQUE
);
CREATE UNIQUE INDEX roles_name ON roles(lower(name));

CREATE TABLE permissions (
  code text PRIMARY KEY,
  title text NOT NULL,
  category text NOT NULL CHECK (category IN ('menu', 'action')),
  scoped boolean NOT NULL DEFAULT false,
  admin_only boolean NOT NULL DEFAULT false
);

CREATE TABLE user_roles (
  user_id bigint REFERENCES users(id) ON DELETE CASCADE,
  role_id bigint REFERENCES roles(id) ON DELETE RESTRICT,
  PRIMARY KEY(user_id, role_id)
);
CREATE INDEX user_roles_role ON user_roles(role_id);

CREATE TABLE role_permissions (
  role_id bigint REFERENCES roles(id) ON DELETE CASCADE,
  permission_code text REFERENCES permissions(code) ON DELETE RESTRICT,
  scope text NOT NULL CHECK (scope IN ('all', 'department_tree', 'department', 'own', 'custom')),
  PRIMARY KEY(role_id, permission_code)
);

CREATE TABLE role_permission_departments (
  role_id bigint NOT NULL,
  permission_code text NOT NULL,
  department_id bigint REFERENCES departments(id) ON DELETE RESTRICT,
  PRIMARY KEY(role_id, permission_code, department_id),
  FOREIGN KEY(role_id, permission_code) REFERENCES role_permissions(role_id, permission_code) ON DELETE CASCADE
);

WITH root AS (INSERT INTO departments(name) VALUES ('AURORA 工作空间') RETURNING id)
INSERT INTO departments(name,parent_id,position)
SELECT team,root.id,row_number() OVER (ORDER BY team)
FROM (SELECT team FROM members UNION SELECT team FROM projects) teams CROSS JOIN root;

INSERT INTO users (username,name,department_id,job_title,color,email,presence)
SELECT 'member-' || m.sort_order,m.name,d.id,m.role,m.color,m.email,m.status
FROM members m JOIN departments d ON d.name=m.team AND d.parent_id IS NOT NULL
ORDER BY m.sort_order;

ALTER TABLE projects ADD COLUMN owner_id bigint REFERENCES users(id) ON DELETE RESTRICT;
ALTER TABLE projects ADD COLUMN department_id bigint REFERENCES departments(id) ON DELETE RESTRICT;
UPDATE projects p SET owner_id=u.id, department_id=d.id
FROM users u, departments d WHERE u.name=p.owner AND d.name=p.team AND d.parent_id IS NOT NULL;
ALTER TABLE projects ALTER COLUMN owner_id SET NOT NULL;
ALTER TABLE projects ALTER COLUMN department_id SET NOT NULL;
ALTER TABLE projects ALTER COLUMN owner DROP NOT NULL;
ALTER TABLE projects ALTER COLUMN team DROP NOT NULL;
CREATE INDEX projects_department ON projects(department_id);
CREATE INDEX projects_owner ON projects(owner_id);

-- Snapshot the attribution at the time of a change. Legacy activity remains visible only to all-scope readers.
ALTER TABLE activity ADD COLUMN owner_id bigint;
ALTER TABLE activity ADD COLUMN department_id bigint;

INSERT INTO permissions (code,title,category,scoped,admin_only) VALUES
  ('menu.dashboard','运营概览','menu',false,false),
  ('menu.projects','项目管理','menu',false,false),
  ('menu.team','团队成员','menu',false,false),
  ('menu.activity','动态记录','menu',false,false),
  ('menu.reports','多级路由','menu',false,false),
  ('menu.settings','系统设置','menu',false,false),
  ('menu.departments','部门管理','menu',false,false),
  ('menu.roles','角色管理','menu',false,false),
  ('menu.users','用户管理','menu',false,false),
  ('projects.read','查看项目与统计','action',true,false),
  ('projects.create','新建项目','action',true,false),
  ('projects.update','编辑项目','action',true,false),
  ('projects.delete','删除项目','action',true,false),
  ('projects.export','导出项目','action',true,false),
  ('team.read','读取团队成员','action',false,false),
  ('activity.read','查看项目动态','action',false,false),
  ('departments.read','读取部门','action',false,false),
  ('departments.create','新建部门','action',false,true),
  ('departments.update','编辑与排序部门','action',false,true),
  ('departments.delete','删除部门','action',false,true),
  ('roles.read','读取角色及权限','action',false,false),
  ('roles.create','新建角色','action',false,true),
  ('roles.update','编辑角色权限','action',false,true),
  ('roles.delete','删除角色','action',false,true),
  ('users.read','读取用户','action',false,false),
  ('users.create','新建用户','action',false,true),
  ('users.update','编辑用户和分配角色','action',false,true);

INSERT INTO roles (name,note,system_key) VALUES
  ('系统管理员','受保护的管理角色；至少保留一个可登录账号。','admin'),
  ('演示访客','只查看项目、报表与成员。','viewer');
INSERT INTO role_permissions(role_id,permission_code,scope)
SELECT r.id,p.code,'all' FROM roles r CROSS JOIN permissions p
WHERE r.system_key='admin' OR (r.system_key='viewer' AND p.code IN
  ('menu.dashboard','menu.projects','menu.team','menu.activity','menu.reports','projects.read','team.read','activity.read'));

CREATE FUNCTION aurora_department_tree(root_id bigint)
RETURNS TABLE(id bigint) LANGUAGE sql STABLE AS $$
  WITH RECURSIVE tree(id) AS (
    SELECT root_id WHERE root_id IS NOT NULL
    UNION
    SELECT d.id FROM departments d JOIN tree t ON d.parent_id=t.id
  ) SELECT id FROM tree
$$;

-- Each row here is a grant for exactly one action. Scope and custom departments never mix across grants.
CREATE FUNCTION aurora_project_allowed(actor bigint, operation text, project_owner bigint, project_department bigint)
RETURNS boolean LANGUAGE sql STABLE AS $$
  SELECT EXISTS (
    SELECT 1
    FROM users u
    JOIN user_roles ur ON ur.user_id=u.id
    JOIN role_permissions rp ON rp.role_id=ur.role_id AND rp.permission_code=operation
    WHERE u.enabled AND u.id=actor AND CASE rp.scope
      WHEN 'all' THEN true
      WHEN 'own' THEN project_owner=u.id
      WHEN 'department' THEN project_department=u.department_id
      WHEN 'department_tree' THEN project_department IN (SELECT id FROM aurora_department_tree(u.department_id))
      WHEN 'custom' THEN EXISTS (
        SELECT 1 FROM role_permission_departments rd
        WHERE rd.role_id=rp.role_id AND rd.permission_code=rp.permission_code AND rd.department_id=project_department
      )
      ELSE false END
  )
$$;
