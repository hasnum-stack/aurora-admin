-- Independent company-wide permission. Only the built-in administrator gets it by default.
INSERT INTO permissions(code,title,category,scoped,admin_only)
VALUES ('audit.read','查看全企业操作审计','action',false,false);
INSERT INTO role_permissions(role_id,permission_code,scope)
SELECT id,'audit.read','all' FROM roles WHERE system_key='admin';

CREATE TABLE audit_logs (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  actor_id bigint,
  actor_name text NOT NULL,
  module text NOT NULL CHECK (module IN ('projects','departments','users','roles')),
  action text NOT NULL CHECK (action IN ('create','update','delete','disable','enable')),
  target_type text NOT NULL CHECK (target_type IN ('project','department','user','role')),
  target_id text NOT NULL,
  target_name text NOT NULL,
  result text NOT NULL CHECK (result IN ('success','failure')),
  occurred_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  before_data jsonb CHECK (jsonb_typeof(before_data) = 'object'),
  after_data jsonb CHECK (jsonb_typeof(after_data) = 'object'),
  message text NOT NULL DEFAULT '',
  permission_changed boolean NOT NULL DEFAULT false,
  CHECK (result = 'success' OR (target_id = '' AND target_name = '' AND before_data IS NULL AND after_data IS NULL AND NOT permission_changed))
);

CREATE INDEX audit_logs_recent ON audit_logs(occurred_at DESC,id DESC);
CREATE INDEX audit_logs_module_recent ON audit_logs(module,occurred_at DESC,id DESC);
CREATE INDEX audit_logs_failure_actor ON audit_logs(actor_id,module,action,occurred_at DESC) WHERE result='failure';
