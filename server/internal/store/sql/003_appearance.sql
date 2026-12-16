-- The constant default applies to existing and future users. No projects are rewritten.
ALTER TABLE users ADD COLUMN appearance jsonb NOT NULL
  DEFAULT '{"themeBackgroundId":"aurora","backgroundOpacity":0.12,"theme":{"colorPrimary":"#3E63EC"}}'::jsonb
  CHECK (jsonb_typeof(appearance) = 'object');
