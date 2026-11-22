-- wangpaiai.com 后端复刻 —— Postgres 表结构
-- 依据：docs/02-data-model.md（字段级实测）+ docs/03-business-rules.md（业务规则）
-- 命名沿用观测到的 cuid 风格：TEXT 主键（cuid），时间戳 timestamptz

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ============ 用户 ============
CREATE TABLE users (
  id                TEXT PRIMARY KEY,                       -- cuid
  email             TEXT UNIQUE NOT NULL,
  name              TEXT NOT NULL,
  password_hash     TEXT,                                   -- bcrypt；magic-link 用户可为 NULL
  phone             TEXT,
  avatar            TEXT DEFAULT '/avatars/defaults/1.png',
  credits           INTEGER NOT NULL DEFAULT 0,             -- 网页端单位「积分」
  plan              TEXT NOT NULL DEFAULT 'free',           -- free | pro | ...
  is_admin          BOOLEAN NOT NULL DEFAULT FALSE,
  admin_role        TEXT,
  token_version     INTEGER NOT NULL DEFAULT 0,              -- 改密/登出时 +1，用于吊销旧 JWT
  org_id            TEXT,
  org_role          TEXT,                                    -- owner|admin|member|managed
  is_managed_member BOOLEAN NOT NULL DEFAULT FALSE,
  referral_enabled  BOOLEAN NOT NULL DEFAULT FALSE,
  site_id           TEXT,                                    -- 多站点上下文；平台主站为 NULL
  totp_secret       TEXT,                                    -- 两步验证 TOTP 密钥（base32）
  totp_enabled_at   TIMESTAMPTZ,                             -- 非空表示已启用两步验证
  google_sub        TEXT,                                    -- Google 账号唯一标识（id_token.sub）
  last_login_at     TIMESTAMPTZ,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ============ 组织 / 团队 ============
CREATE TABLE organizations (
  id            TEXT PRIMARY KEY,
  name          TEXT NOT NULL,
  owner_id      TEXT NOT NULL REFERENCES users(id),
  credits       INTEGER NOT NULL DEFAULT 0,                  -- orgCredits
  status        TEXT NOT NULL DEFAULT 'active',
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE team_members (
  org_id        TEXT NOT NULL REFERENCES organizations(id),
  user_id       TEXT NOT NULL REFERENCES users(id),
  role          TEXT NOT NULL DEFAULT 'member',              -- owner|admin|member
  credit_limit  INTEGER,                                     -- /api/team/members/:id/credit-limit
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (org_id, user_id)
);

CREATE TABLE team_applications (
  id         TEXT PRIMARY KEY,
  org_id     TEXT NOT NULL REFERENCES organizations(id),
  user_id    TEXT NOT NULL REFERENCES users(id),
  status     TEXT NOT NULL DEFAULT 'pending',                -- pending|approved|rejected
  reason     TEXT,
  reviewed_by TEXT REFERENCES users(id),
  reviewed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ============ 项目 / 空间（画布） ============
CREATE TABLE projects (
  id          TEXT PRIMARY KEY,
  user_id     TEXT NOT NULL REFERENCES users(id),
  name        TEXT NOT NULL,
  description TEXT,
  color       TEXT DEFAULT '#ff58ae',
  kind        TEXT NOT NULL DEFAULT 'personal',              -- personal|team
  site_id     TEXT,                                          -- 多站点上下文；平台主站为 NULL
  is_favorite BOOLEAN NOT NULL DEFAULT FALSE,
  deleted_at  TIMESTAMPTZ,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX ON projects(user_id) WHERE deleted_at IS NULL;

CREATE TABLE spaces (
  id         TEXT PRIMARY KEY,
  user_id    TEXT NOT NULL REFERENCES users(id),
  title      TEXT NOT NULL,
  thumbnail  TEXT,
  favorite   BOOLEAN NOT NULL DEFAULT FALSE,
  revision   INTEGER NOT NULL DEFAULT 1,
  tags       TEXT NOT NULL DEFAULT '[]',
  status     TEXT,
  snapshot   JSONB,                                          -- PUT /api/spaces/:id/snapshot
  deleted_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ============ 生成任务（核心表） ============
CREATE TABLE generations (
  id              TEXT PRIMARY KEY,
  user_id         TEXT NOT NULL REFERENCES users(id),
  api_key_id      TEXT,                                      -- 非空 = 由开放 API 创建（决定 v1 详情可见性）
  project_id      TEXT REFERENCES projects(id),
  type            TEXT NOT NULL,                             -- image | video
  model           TEXT NOT NULL,                             -- wp_xxxxxxxxxxxx
  prompt          TEXT NOT NULL,
  status          TEXT NOT NULL DEFAULT 'processing',        -- processing | done | failed
  error           TEXT,                                      -- 给用户看的失败原因（不含上游原文）
  error_kind      TEXT,                                      -- 失败分类：account/auth/bad_request/content/no_capacity/rate_limit/timeout/upstream
  progress        INTEGER NOT NULL DEFAULT 0,                -- 0..100
  output_type     TEXT NOT NULL,                             -- imageUrl | videoUrl
  ratio           TEXT,                                      -- 1:1 | 16:9 ...
  quality         TEXT,                                      -- sd | hd | 480p ...
  duration        TEXT,                                      -- '5' | '10' ...
  cost_credits    INTEGER NOT NULL,                          -- 积分（网页端口径；API 侧 ÷10 显示）
  result_url      TEXT,
  result_urls     JSONB,
  thumb_url       TEXT,
  bucket_key      TEXT,                                      -- 对象存储键（v1 响应里有）
  reference_urls  JSONB,                                     -- [{"url":...,"type":"imageUrl"}]
  resubmit_count  INTEGER NOT NULL DEFAULT 0,
  is_favorite     BOOLEAN NOT NULL DEFAULT FALSE,
  media_expires_at TIMESTAMPTZ,                              -- completed_at + 5 天
  media_deleted_at TIMESTAMPTZ,
  deleted_at      TIMESTAMPTZ,                               -- 回收站软删
  completed_at    TIMESTAMPTZ,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX ON generations(user_id, created_at DESC);
CREATE INDEX ON generations(api_key_id, created_at DESC);

-- ============ 幂等 ============
CREATE TABLE idempotency_keys (
  user_id     TEXT NOT NULL,
  scope       TEXT NOT NULL,                                 -- 'generate' | 'v1-generations' | ...
  key         TEXT NOT NULL,
  generation_id TEXT REFERENCES generations(id),
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, scope, key)
);

-- ============ 计费流水 ============
CREATE TABLE credit_logs (
  id          TEXT PRIMARY KEY,
  user_id     TEXT NOT NULL REFERENCES users(id),
  delta       INTEGER NOT NULL,                              -- 负数=消耗，正数=充值/兑换
  balance     INTEGER NOT NULL,                              -- 变动后余额
  kind        TEXT NOT NULL,                                 -- generate | optimize-prompt | redeem | admin | refund
  ref_id      TEXT,                                          -- generation.id / redemption.id
  meta        JSONB,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX ON credit_logs(user_id, created_at DESC);

CREATE TABLE redemptions (
  id         TEXT PRIMARY KEY,
  user_id    TEXT NOT NULL REFERENCES users(id),
  code       TEXT NOT NULL,
  amount     INTEGER NOT NULL,
  target_org_id TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX ON redemptions(user_id, code);            -- 同码同人只能用一次

CREATE TABLE redeem_codes (
  code        TEXT PRIMARY KEY,
  amount      INTEGER NOT NULL,
  max_uses    INTEGER NOT NULL DEFAULT 1,
  used_count  INTEGER NOT NULL DEFAULT 0,
  expires_at  TIMESTAMPTZ,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ============ 开放 API Key ============
CREATE TABLE api_keys (
  id          TEXT PRIMARY KEY,
  user_id     TEXT NOT NULL REFERENCES users(id),
  name        TEXT,
  key_hash    TEXT NOT NULL UNIQUE,                           -- 存哈希，不存明文
  prefix      TEXT NOT NULL,                                  -- 'wp_live_' + 前 8 位，便于展示
  scopes      TEXT NOT NULL DEFAULT '["models","generations","uploads","account","usage"]',  -- JSON 文本，无 credits
  daily_cap   INTEGER,                                        -- /api/v1/account.dailyCap
  minute_cap  INTEGER,                                        -- 用户自设每分钟提交上限
  webhook_secret TEXT,                                        -- /api/v1/account.webhookSecret
  revoked_at  TIMESTAMPTZ,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ============ 通知 / 客服 ============
CREATE TABLE notifications (
  id          TEXT PRIMARY KEY,
  tab         TEXT NOT NULL DEFAULT 'whatsNew',               -- whatsNew | inbox
  title       TEXT NOT NULL,
  body        TEXT NOT NULL,
  cta_label   TEXT,
  cta_href    TEXT,
  image_url   TEXT,
  published   BOOLEAN NOT NULL DEFAULT TRUE,
  pop_version INTEGER NOT NULL DEFAULT 0,
  audience    TEXT,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE notification_reads (
  user_id         TEXT NOT NULL REFERENCES users(id),
  notification_id TEXT NOT NULL REFERENCES notifications(id),
  read_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, notification_id)
);

CREATE TABLE conversations (
  id                TEXT PRIMARY KEY,
  user_id           TEXT NOT NULL UNIQUE REFERENCES users(id),
  status            TEXT NOT NULL DEFAULT 'open',             -- open | closed
  user_unread_count INTEGER NOT NULL DEFAULT 0,
  last_message_at   TIMESTAMPTZ,
  closed_at         TIMESTAMPTZ,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE messages (
  id            TEXT PRIMARY KEY,
  conversation_id TEXT NOT NULL REFERENCES conversations(id),
  sender_type   TEXT NOT NULL,                                -- user | admin
  sender_id     TEXT,
  body          TEXT NOT NULL,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX ON messages(conversation_id, created_at);

-- ============ 站点配置 ============
CREATE TABLE site_settings (
  key        TEXT PRIMARY KEY,
  value      JSONB NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
-- GET /api/contact-settings 读这里；建议复刻时不公开暴露管理员联系方式
INSERT INTO site_settings(key, value) VALUES
  ('contact', '{"wechat":{"id":"","qrUrl":"","note":""},"telegram":{"username":"","url":"","note":""},"chat":{"online":true,"offlineMessage":""}}')
ON CONFLICT DO NOTHING;

-- ============ 邮箱验证码 ============
-- 为什么需要这张表：`/api/auth/send-code` 早期只把 6 位码塞进邮件正文，
-- 生成后即丢弃，全项目没有任何地方能校验它 —— 用户收到一串数字却没处填，
-- 而 register 完全不看邮箱归属，随便填个地址就能建号。
-- 现在把码的**哈希**落库（不存明文，库被读走也不能直接冒用），
-- register 消费一次即置 used_at，配合 attempts 上限挡暴力猜码。
CREATE TABLE email_codes (
  id         TEXT PRIMARY KEY,
  email      TEXT NOT NULL,
  code_hash  TEXT NOT NULL,
  purpose    TEXT NOT NULL DEFAULT 'register',
  attempts   INTEGER NOT NULL DEFAULT 0,
  used_at    TIMESTAMPTZ,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_email_codes_lookup
  ON email_codes (lower(email), purpose, created_at DESC);

-- ============ 魔术链接 ============
CREATE TABLE magic_links (
  token      TEXT PRIMARY KEY,
  user_id    TEXT NOT NULL REFERENCES users(id),
  expires_at TIMESTAMPTZ NOT NULL,
  used_at    TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ============ 社区（user/profile 的 _count 会读这两张表） ============
CREATE TABLE posts (
  id         TEXT PRIMARY KEY,
  user_id    TEXT NOT NULL REFERENCES users(id),
  title      TEXT,
  body       TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE likes (
  user_id    TEXT NOT NULL REFERENCES users(id),
  target_id  TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, target_id)
);

-- ============ 站点配置（已在「站点配置」段定义，此处不再重复建表） ============
-- 历史遗留：早期这里又写了一份 CREATE TABLE IF NOT EXISTS site_settings，
-- 与 L224 的定义逐字相同，属复制粘贴残留，已删除（重复定义会让迁移工具误判表数量）。

-- ============ 管理端审计 ============
CREATE TABLE audit_logs (
  id         TEXT PRIMARY KEY,
  actor_id   TEXT REFERENCES users(id),
  action     TEXT NOT NULL,
  target     TEXT,
  detail     JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ============ 团队邀请 ============
CREATE TABLE IF NOT EXISTS team_invites (
  id         TEXT PRIMARY KEY,
  org_id     TEXT NOT NULL REFERENCES organizations(id),
  code       TEXT NOT NULL UNIQUE,
  role       TEXT NOT NULL DEFAULT 'member',
  email      TEXT,
  max_uses   INTEGER NOT NULL DEFAULT 1,
  used_count INTEGER NOT NULL DEFAULT 0,
  expires_at TIMESTAMPTZ,
  revoked_at TIMESTAMPTZ,
  created_by TEXT REFERENCES users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ============ 上游渠道（只存密钥引用名，不存明文） ============
CREATE TABLE IF NOT EXISTS providers (
  id             TEXT PRIMARY KEY,
  name           TEXT NOT NULL,
  style          TEXT NOT NULL DEFAULT 'other',
  base_url       TEXT NOT NULL,
  credential_ref TEXT,
  models         TEXT,
  status         TEXT NOT NULL DEFAULT 'active',
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ============ 多站点 ============
CREATE TABLE IF NOT EXISTS sites (
  id         TEXT PRIMARY KEY,
  slug       TEXT NOT NULL UNIQUE,
  name       TEXT NOT NULL,
  domain     TEXT,
  status     TEXT NOT NULL DEFAULT 'active',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ============ 意见反馈 ============
CREATE TABLE IF NOT EXISTS feedbacks (
  id          TEXT PRIMARY KEY,
  user_id     TEXT REFERENCES users(id),
  subject     TEXT,
  body        TEXT NOT NULL,
  contact     TEXT,
  attachments TEXT,
  status      TEXT NOT NULL DEFAULT 'open',
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ============ 上传素材 ============
CREATE TABLE IF NOT EXISTS uploads (
  id         TEXT PRIMARY KEY,
  user_id    TEXT NOT NULL REFERENCES users(id),
  url        TEXT NOT NULL,
  name       TEXT,
  size       INTEGER,
  mime       TEXT,
  purpose    TEXT,
  /* 素材收藏。generations / projects 一直有这一列，uploads 漏了 ——
     但 extra.js 的 GET /uploads 和 user.js 的收藏切换都在查它，
     于是 /api/uploads 一调就 500（column "is_favorite" does not exist）。
     加 IF NOT EXISTS 让老库也能平滑补上。 */
  is_favorite BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE uploads ADD COLUMN IF NOT EXISTS is_favorite BOOLEAN NOT NULL DEFAULT false;

-- ============ 反馈附件 ============
CREATE TABLE IF NOT EXISTS feedback_attachments (
  id         TEXT PRIMARY KEY,
  user_id    TEXT NOT NULL REFERENCES users(id),
  url        TEXT NOT NULL,
  name       TEXT,
  size       INTEGER,
  mime       TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ============ 落地页视频 ============
CREATE TABLE IF NOT EXISTS landing_videos (
  slug         TEXT PRIMARY KEY,
  title        TEXT,
  video_url    TEXT,
  poster_url   TEXT,
  duration_sec INTEGER,
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ============ 空间模板 ============
CREATE TABLE IF NOT EXISTS space_templates (
  id             TEXT PRIMARY KEY,
  slug           TEXT UNIQUE,
  title          TEXT NOT NULL,
  description    TEXT,
  thumbnail      TEXT,
  tags           TEXT,
  node_count     INTEGER,
  favorite_count INTEGER NOT NULL DEFAULT 0,
  snapshot       TEXT,
  published      INTEGER NOT NULL DEFAULT 1,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ============ Webhook 投递 ============
CREATE TABLE IF NOT EXISTS webhook_deliveries (
  id              TEXT PRIMARY KEY,
  generation_id   TEXT NOT NULL,
  api_key_id      TEXT NOT NULL,
  callback_url    TEXT NOT NULL,
  event           TEXT NOT NULL DEFAULT 'generation.done',
  status          TEXT NOT NULL DEFAULT 'pending',
  attempts        INTEGER NOT NULL DEFAULT 0,
  response_status INTEGER,
  last_error      TEXT,
  next_attempt_at TIMESTAMPTZ,
  delivered_at    TIMESTAMPTZ,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ============ 任务队列 ============
CREATE TABLE IF NOT EXISTS jobs (
  id            TEXT PRIMARY KEY,
  generation_id TEXT NOT NULL,
  provider_id   TEXT,
  status        TEXT NOT NULL DEFAULT 'pending',
  attempts      INTEGER NOT NULL DEFAULT 0,
  max_attempts  INTEGER NOT NULL DEFAULT 3,
  error         TEXT,
  started_at    TIMESTAMPTZ,
  finished_at   TIMESTAMPTZ,
  worker_id TEXT,
  lease_expires_at TIMESTAMPTZ,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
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
  created_at TIMESTAMPTZ NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL,
  published_at TIMESTAMPTZ,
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
  created_at TIMESTAMPTZ NOT NULL,
  UNIQUE(entry_id, revision)
);

CREATE TABLE IF NOT EXISTS announcements (
  id         TEXT PRIMARY KEY,
  title      TEXT NOT NULL,
  body       TEXT NOT NULL,
  image      TEXT,
  active     INTEGER NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ============ 邀请登机牌（等价实现：线上该域响应不可观测） ============
CREATE TABLE IF NOT EXISTS referral_passes (
  id             TEXT PRIMARY KEY,
  user_id        TEXT NOT NULL UNIQUE,
  code           TEXT NOT NULL UNIQUE,
  status         TEXT NOT NULL DEFAULT 'pending',
  share_intent   TEXT,
  style          TEXT DEFAULT 'a',
  invited_count  INTEGER NOT NULL DEFAULT 0,
  rebate_rate    REAL NOT NULL DEFAULT 2,
  pending_rebate REAL NOT NULL DEFAULT 0,
  paid_rebate    REAL NOT NULL DEFAULT 0,
  applied_at     TIMESTAMPTZ,
  reviewed_at    TIMESTAMPTZ,
  reviewed_by    TEXT,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ============ 充值订单（等价实现：复刻版没有真实支付通道） ============
CREATE TABLE IF NOT EXISTS payment_orders (
  id         TEXT PRIMARY KEY,
  user_id    TEXT NOT NULL,
  price      REAL NOT NULL,
  coins      REAL NOT NULL,
  credits    INTEGER NOT NULL,
  method     TEXT,
  status     TEXT NOT NULL DEFAULT 'pending',
  paid_at    TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_payment_orders_user ON payment_orders(user_id, created_at DESC);

-- ============ AI 助手对话（等价实现：无真实 LLM，回复由本地规则生成并明确标注） ============
CREATE TABLE IF NOT EXISTS chat_conversations (
  id         TEXT PRIMARY KEY,
  user_id    TEXT NOT NULL,
  title      TEXT NOT NULL DEFAULT '新对话',
  model      TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_chat_conv_user ON chat_conversations(user_id, updated_at DESC);
CREATE TABLE IF NOT EXISTS chat_messages (
  id              TEXT PRIMARY KEY,
  conversation_id TEXT NOT NULL,
  role            TEXT NOT NULL,
  content         TEXT NOT NULL,
  meta            TEXT,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_chat_msg_conv ON chat_messages(conversation_id, created_at);

-- ============ 提示词库（/explore/prompts）等价实现 ============
CREATE TABLE IF NOT EXISTS prompts (
  id         TEXT PRIMARY KEY,
  user_id    TEXT,
  title      TEXT NOT NULL,
  body       TEXT NOT NULL,
  tags       TEXT NOT NULL DEFAULT '[]',
  media_type TEXT NOT NULL DEFAULT 'video',
  likes      INTEGER NOT NULL DEFAULT 0,
  uses       INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_prompts_sort ON prompts(media_type, likes DESC, created_at DESC);

CREATE TABLE IF NOT EXISTS prompt_likes (
  user_id    TEXT NOT NULL,
  prompt_id  TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, prompt_id)
);

-- 迁移：多站点上下文（IF NOT EXISTS 保证幂等，可反复执行）
-- 原先是注释掉的 TODO，导致 site_id 只出现在 users / projects 上，
-- 运行期 INSERT ... site_id 直接报 "column does not exist"。
ALTER TABLE generations   ADD COLUMN IF NOT EXISTS site_id TEXT;   -- NULL = 平台主站
ALTER TABLE api_keys      ADD COLUMN IF NOT EXISTS site_id TEXT;
ALTER TABLE notifications ADD COLUMN IF NOT EXISTS site_id TEXT;   -- NULL = 全站公告
ALTER TABLE announcements ADD COLUMN IF NOT EXISTS site_id TEXT;
ALTER TABLE spaces        ADD COLUMN IF NOT EXISTS site_id TEXT;

CREATE INDEX IF NOT EXISTS idx_spaces_user  ON spaces(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_uploads_user ON uploads(user_id, created_at DESC);
-- webhook 重试：按生成任务找待投递记录，两列都要进索引才是 SEARCH 而不是 SCAN
CREATE INDEX IF NOT EXISTS idx_webhook_deliveries_gen ON webhook_deliveries(generation_id, status);

-- ============ 开放 API 用量计量（api_usage_daily）============
-- admin.js 的 /api-keys、/api-usage 和 v1-chat.js 的 bumpUsage() 都在读写它，
-- 但这份 schema 里从来没有这张表 —— 而它又不像 api_usage_model_daily 那样
-- 在代码里带 CREATE TABLE IF NOT EXISTS 兜底，于是：
--   管理台「API Key」「API 用量」两个页面一打开就 500（relation does not exist）。
-- 这里补齐。主键 (key_id, day) 对应代码里的 ON CONFLICT(key_id, day)。
CREATE TABLE IF NOT EXISTS api_usage_daily (
  key_id            TEXT NOT NULL,
  day               DATE NOT NULL,
  calls             INTEGER NOT NULL DEFAULT 0,
  prompt_tokens     BIGINT  NOT NULL DEFAULT 0,
  completion_tokens BIGINT  NOT NULL DEFAULT 0,
  credits           NUMERIC(14,2) NOT NULL DEFAULT 0,
  PRIMARY KEY (key_id, day)
);
CREATE INDEX IF NOT EXISTS idx_api_usage_daily_day ON api_usage_daily(day);

-- ============ 模型定价（model_pricing）============
-- 管理台的「模型定价」「毛利」页面、model-cost.js 的成本播种、pricing.js 的
-- 价格引擎、content.js 的公开报价、v1-chat.js 的别名映射全都依赖这张表。
-- 同样在 schema 里缺失，导致 /api/admin/model-pricing 与 /api/admin/margin 双双 500。
-- alias 唯一（代码里 ON CONFLICT(alias)），provider_id 指向 providers。
CREATE TABLE IF NOT EXISTS model_pricing (
  id             TEXT PRIMARY KEY,
  alias          TEXT NOT NULL UNIQUE,
  provider_id    TEXT,
  upstream_model TEXT NOT NULL,
  unit           TEXT NOT NULL DEFAULT 'image',   -- 1k_tokens | image | second
  cost_price     NUMERIC(14,4),
  sell_price     NUMERIC(14,4),
  status         TEXT NOT NULL DEFAULT 'active',  -- active | disabled
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_model_pricing_provider ON model_pricing(provider_id);
CREATE INDEX IF NOT EXISTS idx_model_pricing_status   ON model_pricing(status);
