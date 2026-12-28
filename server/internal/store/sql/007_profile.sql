ALTER TABLE users
  ADD COLUMN phone text NOT NULL DEFAULT '' CHECK (char_length(phone)<=32),
  ADD COLUMN bio text NOT NULL DEFAULT '' CHECK (char_length(bio)<=200),
  ADD COLUMN avatar text NOT NULL DEFAULT '' CHECK (octet_length(avatar)<=12000),
  ADD COLUMN notifications boolean NOT NULL DEFAULT true,
  ADD COLUMN created_at timestamptz;

CREATE TABLE user_login_history (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id bigint NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  logged_at timestamptz NOT NULL DEFAULT now(),
  user_agent text NOT NULL
);
CREATE INDEX user_login_history_user ON user_login_history(user_id, logged_at DESC, id DESC);

-- Existing users have no reliable creation timestamp. Do not backdate their joining date.
ALTER TABLE users ALTER COLUMN created_at SET DEFAULT now();
