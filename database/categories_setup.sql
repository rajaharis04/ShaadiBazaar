-- Optional idempotent categories setup for databases created from an older local schema.
CREATE TABLE IF NOT EXISTS categories (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  key TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  type TEXT NOT NULL CHECK (type IN ('product', 'service')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO categories (key, name, type) VALUES
  ('bridal', 'Bridal', 'product'),
  ('jewellery', 'Jewellery', 'product'),
  ('mehndi', 'Mehndi', 'product'),
  ('decor', 'Decor', 'product'),
  ('baraat', 'Baraat', 'product'),
  ('photographer', 'Photography', 'service'),
  ('decorator', 'Decoration', 'service'),
  ('catering', 'Catering', 'service')
ON CONFLICT (key) DO NOTHING;

CREATE INDEX IF NOT EXISTS idx_categories_type ON categories(type);
