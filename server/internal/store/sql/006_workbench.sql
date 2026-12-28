CREATE TABLE workbench_todos (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id bigint NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title text NOT NULL CHECK (char_length(btrim(title)) BETWEEN 1 AND 160),
  status text NOT NULL CHECK (status IN ('pending','active','done')),
  due_date date,
  created_at timestamptz NOT NULL DEFAULT now(),
  completed_at timestamptz,
  CHECK ((status = 'done') = (completed_at IS NOT NULL))
);
CREATE INDEX workbench_todos_owner ON workbench_todos(user_id, id DESC);
CREATE TABLE workbench_preferences (
  user_id bigint PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  shortcuts text[] NOT NULL CHECK (cardinality(shortcuts) <= 8)
);
