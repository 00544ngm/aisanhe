-- wangpai_clone · SQLite 版表结构（本地对接用；线上等价结构见 schema.sql）
-- 方言差异：timestamptz → TEXT(ISO8601)、BOOLEAN → INTEGER(0/1)、JSONB/TEXT[] → TEXT(JSON)

CREATE TABLE IF NOT EXISTS users (
  id                TEXT PRIMARY KEY,
  email             TEXT UNIQUE NOT NULL,
  name              TEXT NOT NULL,
  password_hash     TEXT,
  phone             TEXT,
  avatar            TEXT DEFAULT '/avatars/defaults/1.png',
  credits           REAL NOT NULL DEFAULT 0,
  plan              TEXT NOT NULL DEFAULT 'free',
  is_admin          INTEGER NOT NULL DEFAULT 0,
  admin_role        TEXT,
  token_version     INTEGER NOT NULL DEFAULT 0,
  org_id            TEXT,
  org_role          TEXT,
  is_managed_member INTEGER NOT NULL DEFAULT 0,
  referral_enabled  INTEGER NOT NULL DEFAULT 0,
  site_id           TEXT,
  totp_secret       TEXT,
  totp_enabled_at   TEXT,
  google_sub        TEXT,
  last_login_at     TEXT,
  created_at        TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at        TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE TABLE IF NOT EXISTS organizations (
  id         TEXT PRIMARY KEY,
  name       TEXT NOT NULL,
  owner_id   TEXT NOT NULL REFERENCES users(id),
  credits    REAL NOT NULL DEFAULT 0,
  status     TEXT NOT NULL DEFAULT 'active',
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE TABLE IF NOT EXISTS team_members (
  org_id       TEXT NOT NULL REFERENCES organizations(id),
  user_id      TEXT NOT NULL REFERENCES users(id),
  role         TEXT NOT NULL DEFAULT 'member',
  credit_limit REAL,
  created_at   TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  PRIMARY KEY (org_id, user_id)
);

CREATE TABLE IF NOT EXISTS team_applications (
  id          TEXT PRIMARY KEY,
  org_id      TEXT NOT NULL REFERENCES organizations(id),
  user_id     TEXT NOT NULL REFERENCES users(id),
  status      TEXT NOT NULL DEFAULT 'pending',
  reason      TEXT,
  reviewed_by TEXT REFERENCES users(id),
  reviewed_at TEXT,
  created_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE TABLE IF NOT EXISTS projects (
  id          TEXT PRIMARY KEY,
  user_id     TEXT NOT NULL REFERENCES users(id),
  name        TEXT NOT NULL,
  description TEXT,
  color       TEXT DEFAULT '#ff58ae',
  kind        TEXT NOT NULL DEFAULT 'personal',
  site_id     TEXT,
  is_favorite INTEGER NOT NULL DEFAULT 0,
  deleted_at  TEXT,
  created_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE TABLE IF NOT EXISTS spaces (
  id         TEXT PRIMARY KEY,
  user_id    TEXT NOT NULL REFERENCES users(id),
  title      TEXT NOT NULL,
  thumbnail  TEXT,
  favorite   INTEGER NOT NULL DEFAULT 0,
  revision   INTEGER NOT NULL DEFAULT 1,
  tags       TEXT NOT NULL DEFAULT '[]',
  status     TEXT,
  snapshot   TEXT,
  site_id    TEXT,
  deleted_at TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE TABLE IF NOT EXISTS generations (
  id               TEXT PRIMARY KEY,
  user_id          TEXT NOT NULL REFERENCES users(id),
  api_key_id       TEXT,
  project_id       TEXT REFERENCES projects(id),
  type             TEXT NOT NULL,
  model            TEXT NOT NULL,
  prompt           TEXT NOT NULL,
  status           TEXT NOT NULL DEFAULT 'processing',
  error            TEXT,
  progress         INTEGER NOT NULL DEFAULT 0,
  output_type      TEXT NOT NULL,
  ratio            TEXT,
  quality          TEXT,
  duration         TEXT,
  cost_credits     REAL NOT NULL,
  result_url       TEXT,
  result_urls      TEXT,
  thumb_url        TEXT,
  bucket_key       TEXT,
  reference_urls   TEXT,
  site_id          TEXT,
  resubmit_count   INTEGER NOT NULL DEFAULT 0,
  is_favorite      INTEGER NOT NULL DEFAULT 0,
  media_expires_at TEXT,
  media_deleted_at TEXT,
  deleted_at       TEXT,
  completed_at     TEXT,
  created_at       TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at       TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE TABLE IF NOT EXISTS idempotency_keys (
  user_id       TEXT NOT NULL,
  scope         TEXT NOT NULL,
  key           TEXT NOT NULL,
  generation_id TEXT REFERENCES generations(id),
  created_at    TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  PRIMARY KEY (user_id, scope, key)
);

CREATE TABLE IF NOT EXISTS credit_logs (
  id         TEXT PRIMARY KEY,
  user_id    TEXT NOT NULL REFERENCES users(id),
  delta      REAL NOT NULL,
  balance    REAL NOT NULL,
  kind       TEXT NOT NULL,
  ref_id     TEXT,
  meta       TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE TABLE IF NOT EXISTS redemptions (
  id            TEXT PRIMARY KEY,
  user_id       TEXT NOT NULL REFERENCES users(id),
  code          TEXT NOT NULL,
  amount        REAL NOT NULL,
  target_org_id TEXT,
  created_at    TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE UNIQUE INDEX IF NOT EXISTS wp_redemptions_user_code ON redemptions(user_id, code);

CREATE TABLE IF NOT EXISTS redeem_codes (
  code       TEXT PRIMARY KEY,
  amount     REAL NOT NULL,
  max_uses   INTEGER NOT NULL DEFAULT 1,
  used_count INTEGER NOT NULL DEFAULT 0,
  expires_at TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE TABLE IF NOT EXISTS api_keys (
  id             TEXT PRIMARY KEY,
  user_id        TEXT NOT NULL REFERENCES users(id),
  name           TEXT,
  key_hash       TEXT NOT NULL UNIQUE,
  prefix         TEXT NOT NULL,
  scopes         TEXT NOT NULL DEFAULT '["models","generations","uploads","account","usage"]',
  daily_cap      INTEGER,
  minute_cap     INTEGER,
  site_id        TEXT,
  webhook_secret TEXT,
  revoked_at     TEXT,
  created_at     TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE TABLE IF NOT EXISTS notifications (
  id          TEXT PRIMARY KEY,
  tab         TEXT NOT NULL DEFAULT 'whatsNew',
  title       TEXT NOT NULL,
  body        TEXT NOT NULL,
  cta_label   TEXT,
  cta_href    TEXT,
  image_url   TEXT,
  published   INTEGER NOT NULL DEFAULT 1,
  pop_version INTEGER NOT NULL DEFAULT 0,
  audience    TEXT,
  site_id     TEXT,
  created_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE TABLE IF NOT EXISTS notification_reads (
  user_id         TEXT NOT NULL REFERENCES users(id),
  notification_id TEXT NOT NULL REFERENCES notifications(id),
  read_at         TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  PRIMARY KEY (user_id, notification_id)
);

CREATE TABLE IF NOT EXISTS conversations (
  id                TEXT PRIMARY KEY,
  user_id           TEXT NOT NULL UNIQUE REFERENCES users(id),
  status            TEXT NOT NULL DEFAULT 'open',
  user_unread_count INTEGER NOT NULL DEFAULT 0,
  last_message_at   TEXT,
  closed_at         TEXT,
  created_at        TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at        TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE TABLE IF NOT EXISTS messages (
  id              TEXT PRIMARY KEY,
  conversation_id TEXT NOT NULL REFERENCES conversations(id),
  sender_type     TEXT NOT NULL,
  sender_id       TEXT,
  body            TEXT NOT NULL,
  created_at      TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE TABLE IF NOT EXISTS magic_links (
  token      TEXT PRIMARY KEY,
  user_id    TEXT NOT NULL REFERENCES users(id),
  expires_at TEXT NOT NULL,
  used_at    TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE TABLE IF NOT EXISTS posts (
  id         TEXT PRIMARY KEY,
  user_id    TEXT NOT NULL REFERENCES users(id),
  title      TEXT,
  body       TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE TABLE IF NOT EXISTS likes (
  user_id    TEXT NOT NULL REFERENCES users(id),
  target_id  TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  PRIMARY KEY (user_id, target_id)
);

CREATE TABLE IF NOT EXISTS site_settings (
  key        TEXT PRIMARY KEY,
  value      TEXT NOT NULL,
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE TABLE IF NOT EXISTS audit_logs (
  id         TEXT PRIMARY KEY,
  actor_id   TEXT REFERENCES users(id),
  action     TEXT NOT NULL,
  target     TEXT,
  detail     TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

INSERT OR IGNORE INTO site_settings(key, value) VALUES
  ('contact', '{"wechat":{"id":"","qrUrl":"","note":""},"telegram":{"username":"","url":"","note":""},"chat":{"online":true,"offlineMessage":""}}');

CREATE TABLE IF NOT EXISTS team_invites (
  id         TEXT PRIMARY KEY,
  org_id     TEXT NOT NULL REFERENCES organizations(id),
  code       TEXT NOT NULL UNIQUE,
  role       TEXT NOT NULL DEFAULT 'member',
  email      TEXT,
  max_uses   INTEGER NOT NULL DEFAULT 1,
  used_count INTEGER NOT NULL DEFAULT 0,
  expires_at TEXT,
  revoked_at TEXT,
  created_by TEXT REFERENCES users(id),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE TABLE IF NOT EXISTS providers (
  id             TEXT PRIMARY KEY,
  name           TEXT NOT NULL,
  style          TEXT NOT NULL DEFAULT 'other',
  base_url       TEXT NOT NULL,
  credential_ref TEXT,
  models         TEXT,
  status         TEXT NOT NULL DEFAULT 'active',
  created_at     TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE TABLE IF NOT EXISTS sites (
  id         TEXT PRIMARY KEY,
  slug       TEXT NOT NULL UNIQUE,
  name       TEXT NOT NULL,
  domain     TEXT,
  status     TEXT NOT NULL DEFAULT 'active',
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE TABLE IF NOT EXISTS feedbacks (
  id          TEXT PRIMARY KEY,
  user_id     TEXT REFERENCES users(id),
  subject     TEXT,
  body        TEXT NOT NULL,
  contact     TEXT,
  attachments TEXT,
  status      TEXT NOT NULL DEFAULT 'open',
  created_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE TABLE IF NOT EXISTS uploads (
  id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id), url TEXT NOT NULL, name TEXT,
  size INTEGER, mime TEXT, purpose TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE TABLE IF NOT EXISTS feedback_attachments (
  id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id), url TEXT NOT NULL, name TEXT,
  size INTEGER, mime TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE TABLE IF NOT EXISTS landing_videos (
  slug TEXT PRIMARY KEY, title TEXT, video_url TEXT, poster_url TEXT,
  duration_sec INTEGER,
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE TABLE IF NOT EXISTS space_templates (
  id TEXT PRIMARY KEY, slug TEXT UNIQUE, title TEXT NOT NULL, description TEXT,
  thumbnail TEXT, tags TEXT, node_count INTEGER,
  favorite_count INTEGER NOT NULL DEFAULT 0, snapshot TEXT,
  published INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE TABLE IF NOT EXISTS webhook_deliveries (
  id TEXT PRIMARY KEY, generation_id TEXT NOT NULL, api_key_id TEXT NOT NULL,
  callback_url TEXT NOT NULL, event TEXT NOT NULL DEFAULT 'generation.done',
  status TEXT NOT NULL DEFAULT 'pending', attempts INTEGER NOT NULL DEFAULT 0,
  response_status INTEGER, last_error TEXT, next_attempt_at TEXT, delivered_at TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE TABLE IF NOT EXISTS jobs (
  id TEXT PRIMARY KEY, generation_id TEXT NOT NULL, provider_id TEXT,
  status TEXT NOT NULL DEFAULT 'pending', attempts INTEGER NOT NULL DEFAULT 0,
  max_attempts INTEGER NOT NULL DEFAULT 3, error TEXT,
  started_at TEXT, finished_at TEXT,
  worker_id TEXT, lease_expires_at TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE TABLE IF NOT EXISTS cms_entries (
  id TEXT PRIMARY KEY,
  site_id TEXT NOT NULL DEFAULT '__global__',
  page_key TEXT NOT NULL,
  slot_key TEXT NOT NULL,
  locale TEXT NOT NULL DEFAULT 'zh-CN',
  status TEXT NOT NULL DEFAULT 'draft',
  draft TEXT NOT NULL,
  published TEXT,
  revision INTEGER NOT NULL DEFAULT 1,
  published_revision INTEGER,
  change_note TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  published_at TEXT,
  created_by TEXT,
  updated_by TEXT,
  published_by TEXT,
  UNIQUE(site_id, page_key, slot_key, locale)
);
CREATE INDEX IF NOT EXISTS idx_cms_public ON cms_entries(page_key, locale, status, site_id);
CREATE TABLE IF NOT EXISTS cms_revisions (
  id TEXT PRIMARY KEY,
  entry_id TEXT NOT NULL REFERENCES cms_entries(id) ON DELETE CASCADE,
  revision INTEGER NOT NULL,
  status TEXT NOT NULL,
  content TEXT NOT NULL,
  actor_id TEXT,
  note TEXT,
  created_at TEXT NOT NULL,
  UNIQUE(entry_id, revision)
);

CREATE TABLE IF NOT EXISTS announcements (
  id TEXT PRIMARY KEY, title TEXT NOT NULL, body TEXT NOT NULL, image TEXT,
  active INTEGER NOT NULL DEFAULT 1,
  site_id TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE TABLE IF NOT EXISTS referral_passes (
  id TEXT PRIMARY KEY, user_id TEXT NOT NULL UNIQUE, code TEXT NOT NULL UNIQUE,
  status TEXT NOT NULL DEFAULT 'pending', share_intent TEXT, style TEXT DEFAULT 'a',
  invited_count INTEGER NOT NULL DEFAULT 0, rebate_rate REAL NOT NULL DEFAULT 2,
  pending_rebate REAL NOT NULL DEFAULT 0, paid_rebate REAL NOT NULL DEFAULT 0,
  applied_at TEXT, reviewed_at TEXT, reviewed_by TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE TABLE IF NOT EXISTS payment_orders (
  id TEXT PRIMARY KEY, user_id TEXT NOT NULL, price REAL NOT NULL, coins REAL NOT NULL,
  credits INTEGER NOT NULL, method TEXT, status TEXT NOT NULL DEFAULT 'pending',
  paid_at TEXT, created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX IF NOT EXISTS idx_payment_orders_user ON payment_orders(user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS chat_conversations (
  id TEXT PRIMARY KEY, user_id TEXT NOT NULL, title TEXT NOT NULL DEFAULT '新对话', model TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX IF NOT EXISTS idx_chat_conv_user ON chat_conversations(user_id, updated_at DESC);
CREATE TABLE IF NOT EXISTS chat_messages (
  id TEXT PRIMARY KEY, conversation_id TEXT NOT NULL, role TEXT NOT NULL,
  content TEXT NOT NULL, meta TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX IF NOT EXISTS idx_chat_msg_conv ON chat_messages(conversation_id, created_at);

CREATE TABLE IF NOT EXISTS prompts (
  id TEXT PRIMARY KEY, user_id TEXT, title TEXT NOT NULL, body TEXT NOT NULL,
  tags TEXT NOT NULL DEFAULT '[]', media_type TEXT NOT NULL DEFAULT 'video',
  likes INTEGER NOT NULL DEFAULT 0, uses INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX IF NOT EXISTS idx_prompts_sort ON prompts(media_type, likes DESC, created_at DESC);

CREATE TABLE IF NOT EXISTS prompt_likes (
  user_id TEXT NOT NULL, prompt_id TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  PRIMARY KEY (user_id, prompt_id)
);

-- 迁移：多站点公告（由启动时的 ensureColumns 幂等执行）
-- ALTER TABLE notifications ADD COLUMN site_id TEXT;  -- NULL = 全站公告

-- ======================================================================
-- 高频查询索引（对齐 PG 版 schema.sql 的等价索引）
-- 原先 SQLite 端只有 5 个索引，历史/流水/项目列表全走全表扫。
-- ======================================================================
CREATE INDEX IF NOT EXISTS idx_projects_user         ON projects(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_generations_user      ON generations(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_generations_key       ON generations(api_key_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_credit_logs_user      ON credit_logs(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_spaces_user           ON spaces(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_api_keys_user         ON api_keys(user_id);
CREATE INDEX IF NOT EXISTS idx_notifications_created ON notifications(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_uploads_user          ON uploads(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_messages_conv         ON messages(conversation_id, created_at);
CREATE INDEX IF NOT EXISTS idx_conversations_user    ON conversations(user_id, created_at DESC);
-- webhook 重试：按生成任务找待投递记录，两列都要进索引才是 SEARCH 而不是 SCAN
CREATE INDEX IF NOT EXISTS idx_webhook_deliveries_gen ON webhook_deliveries(generation_id, status);

-- ======================================================================
-- 关于外键的取舍（不是漏了）
-- schema.sql（PG 版）里的 27 处 REFERENCES 是约束的权威定义 —— 生产用 PG，
-- 由数据库保证引用完整性。SQLite 版只在本地开发与自动化测试用，历史库里
-- 已经存在跨表孤儿（早期 seed 按 uid 顺序插入，先插 generations 再插 users），
-- 此时补 REFERENCES 会让既有库直接 insert 失败，而不是"发现脏数据"。
-- 所以 SQLite 端的引用完整性由应用层保证：dbTx() 事务 + 显式存在性检查，
-- 删用户时在同一事务里删其 generations/projects/spaces/api_keys/uploads/credit_logs。
-- 新增表时请沿用同样的约定。
