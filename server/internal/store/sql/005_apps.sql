-- Dynamic applications use stable IDs, immutable form versions, and a shared record table.
CREATE TABLE form_apps (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name text NOT NULL CHECK (char_length(btrim(name)) BETWEEN 1 AND 60),
  icon text NOT NULL CHECK (icon ~ '^[A-Za-z][A-Za-z0-9_-]{0,39}$'),
  description text NOT NULL DEFAULT '' CHECK (char_length(description) <= 240),
  draft jsonb NOT NULL CHECK (jsonb_typeof(draft) = 'object' AND draft ? 'fields' AND draft ? 'layout'
    AND jsonb_typeof(draft->'fields') = 'array' AND jsonb_typeof(draft->'layout') = 'object'),
  published_version integer,
  revision bigint NOT NULL DEFAULT 1 CHECK (revision > 0),
  updated_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE UNIQUE INDEX form_apps_name ON form_apps(lower(name));

CREATE TABLE form_versions (
  app_id bigint NOT NULL REFERENCES form_apps(id) ON DELETE RESTRICT,
  version integer NOT NULL CHECK (version > 0),
  schema jsonb NOT NULL CHECK (jsonb_typeof(schema) = 'object' AND schema ? 'fields' AND schema ? 'layout'
    AND jsonb_typeof(schema->'fields') = 'array' AND jsonb_typeof(schema->'layout') = 'object'),
  published_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  PRIMARY KEY (app_id,version)
);
ALTER TABLE form_apps ADD FOREIGN KEY (id,published_version)
  REFERENCES form_versions(app_id,version) ON DELETE RESTRICT;

CREATE TABLE app_role_grants (
  app_id bigint NOT NULL REFERENCES form_apps(id) ON DELETE RESTRICT,
  role_id bigint NOT NULL REFERENCES roles(id) ON DELETE CASCADE,
  access text NOT NULL CHECK (access IN ('read','write')),
  PRIMARY KEY (app_id,role_id)
);
CREATE INDEX app_role_grants_by_role ON app_role_grants(role_id,app_id);

CREATE TABLE app_menu (
  singleton boolean PRIMARY KEY DEFAULT true CHECK (singleton),
  menu jsonb NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(menu) = 'array'),
  revision bigint NOT NULL DEFAULT 1 CHECK (revision > 0)
);
INSERT INTO app_menu DEFAULT VALUES;

CREATE TABLE form_records (
  id bigint GENERATED ALWAYS AS IDENTITY,
  app_id bigint NOT NULL,
  version integer NOT NULL,
  data jsonb NOT NULL CHECK (jsonb_typeof(data) = 'object'),
  creator_id bigint NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  creator_name text NOT NULL,
  revision bigint NOT NULL DEFAULT 1 CHECK (revision > 0),
  created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  updated_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  PRIMARY KEY (app_id,id),
  FOREIGN KEY (app_id,version) REFERENCES form_versions(app_id,version) ON DELETE RESTRICT
);
CREATE INDEX form_records_app_page ON form_records(app_id,created_at DESC,id DESC);

-- Expand audit vocabulary without touching prior audit events.
ALTER TABLE audit_logs DROP CONSTRAINT audit_logs_module_check,
  DROP CONSTRAINT audit_logs_action_check, DROP CONSTRAINT audit_logs_target_type_check;
ALTER TABLE audit_logs ADD CONSTRAINT audit_logs_module_check
  CHECK (module IN ('projects','departments','users','roles','apps','app_menu','app_records')),
  ADD CONSTRAINT audit_logs_action_check
  CHECK (action IN ('create','update','delete','disable','enable','publish','grant')),
  ADD CONSTRAINT audit_logs_target_type_check
  CHECK (target_type IN ('project','department','user','role','app','app_menu','app_record'));
