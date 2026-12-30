CREATE TABLE IF NOT EXISTS users (
 discord_id TEXT PRIMARY KEY, username TEXT NOT NULL, global_name TEXT, avatar TEXT,
 created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), last_login TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS orders (
 id TEXT PRIMARY KEY, discord_id TEXT NOT NULL REFERENCES users(discord_id), product TEXT NOT NULL CHECK(product IN ('v1','v2')),
 plan TEXT NOT NULL CHECK(plan IN ('1d','7d','30d','lifetime')), amount NUMERIC(10,2) NOT NULL,
 status TEXT NOT NULL DEFAULT 'pending', mistic_transaction_id TEXT UNIQUE, pix_copy TEXT, pix_qr TEXT,
 license_key TEXT, created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), paid_at TIMESTAMPTZ
);
CREATE TABLE IF NOT EXISTS licenses (
 id TEXT PRIMARY KEY, discord_id TEXT NOT NULL REFERENCES users(discord_id), order_id TEXT REFERENCES orders(id),
 product TEXT NOT NULL, plan TEXT NOT NULL, license_key TEXT NOT NULL UNIQUE, status TEXT NOT NULL DEFAULT 'active',
 created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), expires_at TIMESTAMPTZ
);
CREATE TABLE IF NOT EXISTS announcements (
 id TEXT PRIMARY KEY, title TEXT NOT NULL, body TEXT NOT NULL, active BOOLEAN NOT NULL DEFAULT TRUE,
 created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS settings (
 key TEXT PRIMARY KEY, value JSONB NOT NULL
);
CREATE TABLE IF NOT EXISTS webhook_events (
 event_id TEXT PRIMARY KEY, received_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS orders_user_idx ON orders(discord_id, created_at DESC);
CREATE INDEX IF NOT EXISTS licenses_user_idx ON licenses(discord_id, created_at DESC);

CREATE UNIQUE INDEX IF NOT EXISTS licenses_order_unique ON licenses(order_id) WHERE order_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS audit_log (
 id TEXT PRIMARY KEY, admin_id TEXT NOT NULL, admin_name TEXT NOT NULL, action TEXT NOT NULL, detail TEXT,
 created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
ALTER TABLE orders ADD COLUMN IF NOT EXISTS renews TEXT;
ALTER TABLE licenses ADD COLUMN IF NOT EXISTS hwid TEXT;
ALTER TABLE licenses ADD COLUMN IF NOT EXISTS hwid_reset_at TIMESTAMPTZ;
