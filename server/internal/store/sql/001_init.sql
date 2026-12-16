-- Applied once in a transaction. These records are fictional.
CREATE TABLE members (
  sort_order integer GENERATED ALWAYS AS IDENTITY UNIQUE,
  name text PRIMARY KEY,
  role text NOT NULL,
  team text NOT NULL,
  color text NOT NULL,
  email text NOT NULL UNIQUE,
  status text NOT NULL CHECK (status IN ('在线', '离线'))
);

CREATE TABLE projects (
  id text PRIMARY KEY,
  code text NOT NULL UNIQUE,
  name text NOT NULL CHECK (char_length(btrim(name)) BETWEEN 1 AND 60),
  owner text NOT NULL REFERENCES members(name),
  team text NOT NULL CHECK (char_length(btrim(team)) BETWEEN 1 AND 60),
  status text NOT NULL CHECK (status IN ('进行中', '已完成', '待启动', '已暂停')),
  deadline date NOT NULL,
  color text NOT NULL,
  progress integer NOT NULL CHECK (progress BETWEEN 0 AND 100),
  created_at timestamptz NOT NULL DEFAULT now(),
  completed_at timestamptz,
  CHECK ((status <> '已完成' OR progress = 100) AND (status <> '待启动' OR progress = 0))
);
CREATE INDEX projects_created_at ON projects (created_at DESC, id);
CREATE INDEX projects_completed_at ON projects (completed_at) WHERE completed_at IS NOT NULL;
CREATE TABLE activity (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name text NOT NULL,
  action text NOT NULL,
  color text NOT NULL,
  occurred_at timestamptz NOT NULL DEFAULT now()
);

INSERT INTO members (name, role, team, color, email, status) VALUES
  ('林晓', '技术负责人', '前端研发', '#5b77ec', 'lin.xiao@example.com', '在线'),
  ('陈宇', '产品经理', '产品设计', '#36a98a', 'chen.yu@example.com', '在线'),
  ('王可', '数据工程师', '数据平台', '#8c73e6', 'wang.ke@example.com', '离线'),
  ('赵宁', '软件工程师', '业务研发', '#e4a04d', 'zhao.ning@example.com', '在线'),
  ('刘洋', '软件工程师', '业务研发', '#71839b', 'liu.yang@example.com', '离线'),
  ('许佳', '体验设计师', '产品设计', '#ec7896', 'xu.jia@example.com', '在线');

INSERT INTO projects (id, code, name, owner, team, status, deadline, color, progress, created_at, completed_at) VALUES
  ('1', 'PRJ-2026-001', '企业运营平台升级', '林晓', '前端研发', '进行中', '2026-12-22', '#567af3', 86, CURRENT_DATE - 0, NULL),
  ('2', 'PRJ-2026-002', '智能客服工作台', '陈宇', '产品设计', '已完成', '2026-12-16', '#36a98a', 100, CURRENT_DATE - 1, CURRENT_DATE - 0),
  ('3', 'PRJ-2026-003', '数据分析看板', '王可', '数据平台', '进行中', '2026-12-25', '#8c73e6', 64, CURRENT_DATE - 2, NULL),
  ('4', 'PRJ-2026-004', '合同审批流程重构', '赵宁', '业务研发', '进行中', '2026-12-28', '#e4a04d', 35, CURRENT_DATE - 3, NULL),
  ('5', 'PRJ-2026-005', '客户关系管理系统', '刘洋', '业务研发', '待启动', '2027-01-10', '#71839b', 0, CURRENT_DATE - 4, NULL),
  ('6', 'PRJ-2026-006', '移动端体验优化', '许佳', '产品设计', '已暂停', '2026-12-30', '#ec7896', 52, CURRENT_DATE - 5, NULL),
  ('7', 'PRJ-2026-007', '部署自动化', '陈宇', '前端研发', '已完成', '2026-12-13', '#36a98a', 100, CURRENT_DATE - 6, CURRENT_DATE - 5),
  ('8', 'PRJ-2026-008', '权限中心重构', '林晓', '前端研发', '进行中', '2027-01-05', '#567af3', 45, CURRENT_DATE - 7, NULL);

INSERT INTO activity (name, action, color, occurred_at) VALUES
  ('林晓', '完成了企业运营平台的代码审查', '#567af3', now() - interval '12 minutes'),
  ('陈宇', '将智能客服工作台标记为已完成', '#36a98a', now() - interval '38 minutes'),
  ('王可', '更新了数据分析看板的里程碑', '#8c73e6', now() - interval '1 hour'),
  ('赵宁', '创建了新的合同审批任务', '#e4a04d', now() - interval '2 hours');
