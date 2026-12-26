import * as React from 'react';
import Link from 'next/link';
import { AdminCms } from './AdminCms';
import { AdminPrompts } from './AdminPrompts';
import { AdminSelect } from './AdminSelect';
import { AdminEcomPresets } from './AdminEcomPresets';
import { SpaceIntroPanel } from './SpaceIntroPanel';

/**
 * 平台管理台视图（**等价构建**）。
 *
 * 线上 `/api/admin/*` 对普通账号全部 403，没有任何管理台响应可复刻，
 * 因此这里按合理的后台信息架构实现：概览 / 用户 / 待审 / 兑换码 / 客服 / 反馈 / 密钥 / 审计。
 * 数据全部来自真实接口（服务端取好后传入），写操作由 AdminActions 接线。
 */

const TABS: Array<[string, string, string[]]> = [
  ['overview', '概览', ['stats.read']],
  ['pages', '页面发布', ['cms.read']],
  ['library', '提示词库', ['content.read']],
  ['users', '用户', ['users.read']],
  ['pending', '待审', ['teams.read', 'referrals.read']],
  ['codes', '兑换码', ['codes.read']],
  ['orgs', '组织', ['orgs.read']],
  ['support', '客服', ['support.read']],
  ['feedback', '反馈', ['feedback.read']],
  ['gen-feedback', '生图反馈', ['feedback.read']],
  ['keys', 'API 密钥', ['keys.read']],
  ['sites', '站点', ['sites.read']],
  ['models', '模型管理', ['models.read']],
  ['content', '前端内容', ['content.read']],
  ['space-intro', '空间动画', ['content.read']],
  ['providers', '上游渠道', ['providers.read']],
  ['catalog', '上游模型', ['providers.read', 'models.read']],
  ['pricing', '模型定价', ['providers.read', 'models.read']],
  ['margin', '成本毛利', ['stats.read', 'models.read']],
  ['usage', 'API 用量', ['keys.read', 'stats.read']],
  ['payments', '支付设置', ['users.read', 'stats.read']],
  ['audit', '审计日志', ['audit.read']],
];

const box: React.CSSProperties = {
  background: 'var(--bg-card, #161616)',
  border: '1px solid var(--border, #2a3340)',
  borderRadius: 12,
  padding: '16px 18px',
};
const th: React.CSSProperties = {
  textAlign: 'left',
  padding: '8px 10px',
  fontSize: 12.5,
  fontWeight: 600,
  color: 'var(--text-secondary, #9aa6b2)',
  borderBottom: '1px solid var(--border, #2a3340)',
  whiteSpace: 'nowrap',
};
const td: React.CSSProperties = {
  padding: '8px 10px',
  fontSize: 12.5,
  borderBottom: '1px solid var(--border-subtle, #22272e)',
  verticalAlign: 'top',
};
const btn: React.CSSProperties = {
  height: 26,
  padding: '0 10px',
  borderRadius: 6,
  border: '1px solid var(--border, #2a3340)',
  background: 'transparent',
  color: 'inherit',
  fontSize: 12,
  cursor: 'pointer',
};

/** 容错取值：不同接口的列表字段名不一致（items / rows / codes / logs / users…） */
function pickList(d: any): any[] {
  if (!d) return [];
  if (Array.isArray(d)) return d;
  for (const k of ['items', 'rows', 'list', 'data']) if (Array.isArray(d[k])) return d[k];
  const first = Object.values(d).find((v) => Array.isArray(v));
  return (first as any[]) ?? [];
}

function Card({ title, extra, children }: { title: string; extra?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section style={{ ...box, display: 'grid', gap: 10 }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
        <h2 style={{ margin: 0, fontSize: 15, fontWeight: 600 }}>{title}</h2>
        {extra}
      </div>
      {children}
    </section>
  );
}

function Stats({ items }: { items: Array<[string, React.ReactNode]> }) {
  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: 12 }}>
      {items.map(([label, value]) => (
        <div key={label} style={{ ...box, padding: '12px 14px' }}>
          <div style={{ fontSize: 12, color: 'var(--text-secondary, #9aa6b2)' }}>{label}</div>
          <div style={{ fontSize: 20, fontWeight: 600, marginTop: 4 }}>{value}</div>
        </div>
      ))}
    </div>
  );
}

function Table({ head, rows }: { head: string[]; rows: React.ReactNode[][] }) {
  if (!rows.length) {
    return (
      <div className="admin-empty" style={{ display: 'grid', justifyItems: 'center', gap: 6, padding: '28px 0', border: '1px dashed var(--border, #e6e6ea)', borderRadius: 10 }}>
        <span style={{ fontSize: 20, opacity: 0.35 }}>∅</span>
        <span style={{ fontSize: 13, color: 'var(--text-secondary, #5a5a62)' }}>暂无数据</span>
        <span style={{ fontSize: 12, opacity: 0.6 }}>有数据后会自动出现在这里</span>
      </div>
    );
  }
  return (
    <div style={{ overflowX: 'auto' }}>
      <table style={{ width: '100%', borderCollapse: 'collapse' }}>
        <thead>
          <tr>{head.map((h) => <th key={h} style={th}>{h}</th>)}</tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i}>{r.map((c, j) => <td key={j} style={td}>{c}</td>)}</tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

const fmt = (iso?: string | null) => {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return String(iso);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
};

export function AdminShell({
  tab,
  data = {},
  denied = false,
  viewer = '',
  permissions = [],
}: {
  tab: string;
  data?: Record<string, any>;
  denied?: boolean;
  viewer?: string;
  permissions?: string[];
}) {
  const visibleTabs = TABS.filter(([, , required]) => permissions.includes('*') || required.some((permission) => permissions.includes(permission)));
  const shell = (body: React.ReactNode) => (
    <div className="admin-shell" style={{ display: 'grid', gap: 16, width: '100%' }}>
      <header style={{ display: 'grid', gap: 10 }}>
        <div style={{ display: 'flex', alignItems: 'baseline', gap: 10, flexWrap: 'wrap' }}>
          <h1 style={{ margin: 0, fontSize: 22, fontWeight: 600 }}>平台管理台</h1>
          <span style={{ fontSize: 12.5, color: 'var(--text-secondary, #9aa6b2)' }}>
            {viewer ? `管理员：${viewer}` : ''} · 所有写操作都会写入审计日志
          </span>
        </div>
        <nav className="admin-tabs" style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }} aria-label="管理台分区">
          {visibleTabs.map(([key, label]) => {
            const active = key === tab;
            return (
              <Link
                key={key}
                href={`/admin?tab=${key}`}
                aria-current={active ? 'page' : undefined}
                style={{
                  padding: '6px 12px',
                  borderRadius: 8,
                  fontSize: 13,
                  textDecoration: 'none',
                  color: 'inherit',
                  background: active ? 'var(--bg-card-hover, #1e1e1e)' : 'transparent',
                  border: `1px solid ${active ? 'var(--border, #2a3340)' : 'transparent'}`,
                  fontWeight: active ? 600 : 400,
                }}
              >
                {label}
              </Link>
            );
          })}
        </nav>
      </header>
      {body}
    </div>
  );

  if (denied) {
    return shell(
      <div style={{ ...box, fontSize: 13.5, lineHeight: 1.8 }}>
        <strong style={{ fontSize: 15 }}>无权访问</strong>
        <div style={{ opacity: 0.8, marginTop: 6 }}>
          平台管理台仅对管理员开放。当前账号不是管理员，后端同一请求也会返回 403（两层都拦）。
        </div>
      </div>,
    );
  }

  if (!visibleTabs.some(([key]) => key === tab)) {
    return shell(<div style={{ ...box, fontSize: 13.5 }}>当前管理员角色无权访问此分区。</div>);
  }

  if (tab === 'pages') {
    return shell(
      <Card title="全站页面内容 · 草稿 / 发布 / 回滚">
        <AdminCms
          initialEntries={data.cmsEntries?.entries ?? []}
          pages={data.cmsRegistry?.pages ?? {}}
        />
      </Card>,
    );
  }

  if (tab === 'library') {
    return shell(
      <Card title={`提示词库（${data.prompts?.prompts?.length ?? 0}）`}>
        <AdminPrompts initialPrompts={data.prompts?.prompts ?? []} />
      </Card>,
    );
  }

  // ---------------------------------------------------------------- 模型管理
  if (tab === 'space-intro') {
    return shell(
      <Card title="空间入场动画 · 粒子字标">
        <SpaceIntroPanel />
      </Card>,
    );
  }
  if (tab === 'models') {
    const m = (data.models as any) ?? {};
    const list = Array.isArray(m.models) ? m.models : [];
    const sum = m.summary ?? {};
    return shell(
      <>
        <Card title={`模型管理（${list.length}）`} extra={
          <span style={{ fontSize: 12, color: 'var(--text-muted, #9aa6b2)' }}>
            启用 {sum.enabled ?? 0} · 停用 {sum.disabled ?? 0} · 已覆盖 {sum.overridden ?? 0}
          </span>
        }>
          <div style={{ fontSize: 12.5, color: 'var(--text-muted, #9aa6b2)', marginBottom: 10, lineHeight: 1.7 }}>
            改价或停用某个模型后，生成页会立即按新配置显示（价格实时生效；停用的模型不再可选）。
            清除覆盖可回到目录原值。
          </div>
          <Table
            head={['模型', '当前价格', '目录价', '展示位置', '状态', '覆盖', '操作']}
            rows={list.map((x: any) => [
              <span key="n" title={x.id}>
                {x.name}
                <span style={{ opacity: 0.5, fontSize: 11, marginLeft: 6 }}>{x.id}</span>
              </span>,
              String(x.priceCredits ?? '—'),
              String(x.catalogPrice ?? '—'),
              <button
                key="c"
                type="button"
                data-admin="model-category"
                data-id={x.id}
                data-category={x.category ?? ''}
                style={{ ...btn, minWidth: 74 }}
                title="决定这个模型出现在前端的哪个模型下拉里"
              >
                {({ image: '图像生成', video: '视频生成', audio: '语音生成', assistant: 'AI 助手', hidden: '不展示' } as Record<string, string>)[x.category as string] ?? '自动'}
              </button>,
              x.enabled
                ? <span key="e" style={{ color: '#22c55e' }}>启用</span>
                : <span key="e" style={{ color: '#ff8787' }}>已停用</span>,
              x.overridden ? '已覆盖' : '—',
              <span key="a" style={{ display: 'inline-flex', gap: 6, flexWrap: 'wrap' }}>
                <button
                  type="button"
                  data-admin="model-price"
                  data-id={x.id}
                  data-price={x.priceCredits ?? ''}
                  style={btn}
                >
                  改价
                </button>
                <button
                  type="button"
                  data-admin="model-name"
                  data-id={x.id}
                  data-name={x.name}
                  style={btn}
                >
                  改名
                </button>
                <button
                  type="button"
                  data-admin="model-toggle"
                  data-id={x.id}
                  data-enabled={x.enabled ? '1' : '0'}
                  style={btn}
                >
                  {x.enabled ? '停用' : '启用'}
                </button>
                {x.overridden ? (
                  <button type="button" data-admin="model-reset" data-id={x.id} style={btn}>
                    清除覆盖
                  </button>
                ) : null}
              </span>,
            ])}
          />
        </Card>
      </>,
    );
  }

  // ---------------------------------------------------------------- 前端内容
  if (tab === 'content') {
    const c = (data.content as any) ?? {};
    const landing = Array.isArray(c.landingVideos) ? c.landingVideos : [];
    const anns = Array.isArray(c.announcements) ? c.announcements : [];
    const blocks = Array.isArray(c.blocks) ? c.blocks : [];
    const settings = Array.isArray(c.siteSettings) ? c.siteSettings : [];
    const plain = (v: unknown) => {
      const s = String(v ?? '');
      if (s.startsWith('"') && s.endsWith('"')) {
        try { return String(JSON.parse(s)); } catch { return s.slice(1, -1); }
      }
      return s;
    };
    const setMap: Record<string, string> = Object.fromEntries(
      settings.map((s: any) => [String(s.key ?? ''), plain(s.value)]),
    );
    // 悬浮客服的配置存在 site_settings.contact（JSON），这里拆成可编辑字段。
    let contact: any = {};
    try {
      contact = JSON.parse(String(setMap.contact ?? '{}')) || {};
    } catch {
      contact = {};
    }
    const contactWechat = contact.wechat ?? {};
    const contactTelegram = contact.telegram ?? {};
    const contactChat = contact.chat ?? {};
    return shell(
      <>
        <Card title={`落地页视频（${landing.length}）`}>
          <Table
            head={['slug', '标题', '视频', '封面', '更新于', '操作']}
            rows={landing.map((v: any) => [
              String(v.slug ?? ''),
              String(v.title ?? '—'),
              <span key="u" style={{ fontSize: 11, wordBreak: 'break-all' }}>{String(v.video_url ?? '—')}</span>,
              String(v.poster_url ?? '—'),
              String(v.updated_at ?? '').slice(0, 19).replace('T', ' '),
              <button
                key="a"
                type="button"
                data-admin="landing-edit"
                data-slug={v.slug}
                data-url={v.video_url ?? ''}
                data-title={v.title ?? ''}
                style={btn}
              >
                编辑
              </button>,
            ])}
          />
          <div style={{ display: 'flex', gap: 8, marginTop: 10, flexWrap: 'wrap' }}>
            <input id="landing-new-slug" placeholder="slug（如 hero-2）" style={{ ...btn, width: 150, cursor: 'text' }} />
            <input id="landing-new-title" placeholder="标题" style={{ ...btn, width: 160, cursor: 'text' }} />
            <input id="landing-new-url" placeholder="视频地址 /media-cache/xxx.mp4" style={{ ...btn, width: 260, cursor: 'text' }} />
            <button type="button" data-admin="landing-create" style={btn}>新增落地页视频</button>
          </div>
        </Card>

        <Card title={`公告（${anns.length}）`}>
          <Table
            head={['标题', '状态', '创建时间', '操作']}
            rows={anns.map((a: any) => [
              String(a.title ?? '—'),
              a.active ? <span key="s" style={{ color: '#22c55e' }}>生效</span> : <span key="s" style={{ color: '#9aa6b2' }}>已停用</span>,
              String(a.created_at ?? '').slice(0, 19).replace('T', ' '),
              <span key="a" style={{ display: 'inline-flex', gap: 6 }}>
                <button type="button" data-admin="ann-toggle" data-id={a.id} data-active={a.active ? '1' : '0'} style={btn}>
                  {a.active ? '停用' : '启用'}
                </button>
                <button type="button" data-admin="ann-delete" data-id={a.id} style={btn}>删除</button>
              </span>,
            ])}
          />
          <div style={{ display: 'flex', gap: 8, marginTop: 10, flexWrap: 'wrap' }}>
            <input id="ann-new-title" placeholder="公告标题" style={{ ...btn, width: 220, cursor: 'text' }} />
            <input id="ann-new-body" placeholder="正文（可选）" style={{ ...btn, width: 300, cursor: 'text' }} />
            <input id="ann-new-image" placeholder="图片地址（可选，/uploads/xxx.png）" style={{ ...btn, width: 260, cursor: 'text' }} />
            <button type="button" data-admin="ann-create" style={btn}>发布公告</button>
          </div>
        </Card>

        <Card title={`内容块 / Banner（${blocks.length}）`}>
          <Table
            head={['slot', '标题', '媒体', '排序', '状态', '操作']}
            rows={blocks.map((b: any) => [
              String(b.slot ?? ''),
              String(b.title ?? '—'),
              <span key="m" style={{ fontSize: 11, wordBreak: 'break-all' }}>{String(b.media_url ?? '—')}</span>,
              String(b.sort_order ?? 0),
              b.enabled ? <span key="e" style={{ color: '#22c55e' }}>显示</span> : <span key="e" style={{ color: '#9aa6b2' }}>隐藏</span>,
              <button type="button" data-admin="block-delete" data-id={b.id} style={btn}>删除</button>,
            ])}
          />
          <div style={{ display: 'flex', gap: 8, marginTop: 10, flexWrap: 'wrap' }}>
            <input id="block-new-slot" placeholder="slot（如 hero-banner）" style={{ ...btn, width: 180, cursor: 'text' }} />
            <input id="block-new-title" placeholder="标题" style={{ ...btn, width: 180, cursor: 'text' }} />
            <input id="block-new-media" placeholder="图片/视频地址" style={{ ...btn, width: 240, cursor: 'text' }} />
            <button type="button" data-admin="block-create" style={btn}>新增内容块</button>
          </div>
        </Card>

        <Card title="首页演示卡（今天想创作点什么）">
          <div style={{ fontSize: 12, color: '#6b7280', marginBottom: 10 }}>
            这里改的是首页中间那张演示卡的文案与按钮；留空则回落到默认文案。
          </div>
          <div style={{ display: 'grid', gap: 8 }}>
            <input id="hero-prompt" defaultValue={String(setMap.hero_prompt ?? '')} placeholder="演示提示词，例如 身穿迷你宇航" style={{ ...btn, width: '100%', cursor: 'text' }} />
            <input id="hero-model" defaultValue={String(setMap.hero_model ?? '')} placeholder="模型名，例如 官方特价minimax h3 2k画质 1.9r" style={{ ...btn, width: '100%', cursor: 'text' }} />
            <input id="hero-price" defaultValue={String(setMap.hero_price ?? '')} placeholder="价格，例如 19 币" style={{ ...btn, width: '100%', cursor: 'text' }} />
            <input id="hero-cta" defaultValue={String(setMap.hero_cta ?? '')} placeholder="按钮文案，例如 前往生成视频页面 →" style={{ ...btn, width: '100%', cursor: 'text' }} />
            <div>
              <button type="button" data-admin="hero-save" style={btn}>保存首页演示卡</button>
            </div>
          </div>
        </Card>

        <Card title="右下角悬浮客服（微信 / Telegram / 在线客服 / 意见反馈）">
          <div style={{ fontSize: 12, color: '#6b7280', marginBottom: 10 }}>
            这里改的是每个账号右下角那个小球展开后的四个入口；留空的项前台会自动隐藏。
          </div>
          <div style={{ display: 'grid', gap: 8 }}>
            <input id="contact-wechat-id" defaultValue={String(contactWechat.id ?? '')} placeholder="微信号，例如 sanhe-ai" style={{ ...btn, width: '100%', cursor: 'text' }} />
            <input id="contact-wechat-qr" defaultValue={String(contactWechat.qrUrl ?? '')} placeholder="微信二维码图片地址（https://… 或 /uploads/…）" style={{ ...btn, width: '100%', cursor: 'text' }} />
            <input id="contact-wechat-note" defaultValue={String(contactWechat.note ?? '')} placeholder="微信备注，例如 加好友备注「充值」" style={{ ...btn, width: '100%', cursor: 'text' }} />
            <input id="contact-tg-name" defaultValue={String(contactTelegram.username ?? '')} placeholder="Telegram 用户名，例如 sanhe_support" style={{ ...btn, width: '100%', cursor: 'text' }} />
            <input id="contact-tg-url" defaultValue={String(contactTelegram.url ?? '')} placeholder="Telegram 链接，例如 https://t.me/sanhe_support" style={{ ...btn, width: '100%', cursor: 'text' }} />
            <input id="contact-offline" defaultValue={String(contactChat.offlineMessage ?? '')} placeholder="客服离线时的欢迎语，例如 如需充值请联系管理员" style={{ ...btn, width: '100%', cursor: 'text' }} />
            <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12, color: '#374151' }}>
              <input id="contact-online" type="checkbox" defaultChecked={contactChat.online !== false} />
              客服在线（关闭后小球显示离线状态）
            </label>
            <div>
              <button type="button" data-admin="contact-save" style={btn}>保存悬浮客服</button>
            </div>
          </div>
        </Card>

        <Card title={`站点设置（${settings.length}）`}>
          <Table
            head={['key', 'value', '更新于']}
            rows={settings.map((s: any) => [
              String(s.key ?? ''),
              <span key="v" style={{ fontSize: 11, wordBreak: 'break-all' }}>{String(s.value ?? '').slice(0, 160)}</span>,
              String(s.updated_at ?? '').slice(0, 19).replace('T', ' '),
            ])}
          />
          <div style={{ display: 'flex', gap: 8, marginTop: 10, flexWrap: 'wrap' }}>
            <input id="setting-new-key" placeholder="key（如 theme_color）" style={{ ...btn, width: 190, cursor: 'text' }} />
            <input id="setting-new-value" placeholder="value" style={{ ...btn, width: 260, cursor: 'text' }} />
            <button type="button" data-admin="setting-save" style={btn}>保存设置</button>
          </div>
        </Card>
      </>,
    );
  }

  // ---------------------------------------------------------------- 概览
  if (tab === 'overview') {
    const s = data.stats ?? {};
    const g = s.generations ?? {};
    const sys = data.system ?? {};
    const rt = sys.runtime ?? {};
    const daily = pickList(data.daily);
    return shell(
      <>
        <Stats
          items={[
            ['用户数', s.users ?? '—'],
            ['流通积分', s.creditsOutstanding ?? '—'],
            ['任务总数', g.total ?? '—'],
            ['成功 / 失败', `${g.done ?? 0} / ${g.failed ?? 0}`],
            ['成功率', g.successRate != null ? `${g.successRate}%` : '—'],
            ['消耗积分', g.creditsSpent ?? '—'],
          ]}
        />
        <Card title="按模型用量">
          <Table
            head={['模型', '次数', '消耗积分']}
            rows={(s.byModel ?? []).map((m: any) => [m.model ?? '—', m.count ?? 0, m.creditsSpent ?? 0])}
          />
        </Card>
        <Card title="运行时">
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '6px 18px', fontSize: 12.5 }}>
            {[
              ['版本', rt.version], ['Node', rt.node], ['运行时长', rt.uptimeSec != null ? `${Math.round(rt.uptimeSec / 60)} 分钟` : null],
              ['内存', rt.memoryMB != null ? `${rt.memoryMB} MB` : null], ['存储驱动', rt.driver], ['数据库', rt.sqlitePath],
              ['环境', rt.env], ['需要人机验证', rt.captchaRequired ? '是' : '否'], ['严格登出', rt.strictLogout ? '是' : '否'],
            ].map(([k, v]) => (
              <div key={String(k)} style={{ display: 'flex', gap: 8 }}>
                <span style={{ color: 'var(--text-secondary, #9aa6b2)', minWidth: 88 }}>{k}</span>
                <span style={{ wordBreak: 'break-all' }}>{v ?? '—'}</span>
              </div>
            ))}
          </div>
          <div style={{ marginTop: 10, display: 'flex', alignItems: 'center', gap: 10 }}>
            <button type="button" data-admin="mail-test" style={{ ...btn, background: 'var(--bg-secondary)', color: 'var(--text-primary)' }}>发送测试邮件</button>
            <span id="admin-mail-tip" style={{ fontSize: 12, color: 'var(--text-secondary, #9aa6b2)' }}>验证 SMTP 通道是否可用，发到指定邮箱</span>
          </div>
        </Card>
        {(() => {
          const m: any = data.monitor ?? {};
          const last: any = m.last ?? null;
          const st: any = m.stats ?? {};
          const al: any[] = Array.isArray(m.alerts) ? m.alerts : [];
          const ALERT_LABELS: Record<string, string> = {
            api_unhealthy: '接口不健康',
            api_not_ready: '依赖未就绪',
            database_unavailable: '数据库不可用',
            cache_unavailable: '缓存不可用',
            queue_backlog: '任务积压',
            payment_stale: '支付掉单',
          };
          const fmt = (ts?: string) => (ts ? new Date(ts).toLocaleString('zh-CN', { hour12: false }) : '—');
          return (
            <Card title="巡检与告警">
              <div style={{ display: 'flex', gap: 18, flexWrap: 'wrap', fontSize: 12.5, alignItems: 'center' }}>
                <span>最近巡检：{fmt(last?.ts)}</span>
                <span>
                  状态：
                  {last ? (
                    last.ok ? <b style={{ color: '#1a8f4c' }}>正常</b> : <b style={{ color: '#c62828' }}>异常</b>
                  ) : '—'}
                </span>
                <span>24 小时告警：{st.alerts24h ?? 0}</span>
                <span>近 24 次样本：{st.samples ?? 0}</span>
              </div>
              <div style={{ marginTop: 6, fontSize: 12, color: 'var(--text-secondary, #9aa6b2)' }}>
                计划任务「SanHe Monitor」每 5 分钟巡检一次；日志目录 {m.dir ?? '—'}
              </div>
              {al.length > 0 ? (
                <div style={{ marginTop: 12 }}>
                  <Table
                    head={['时间', '级别', '内容']}
                    rows={al.slice(0, 8).map((x: any) => {
                      const codes: string[] = Array.isArray(x.alerts) ? x.alerts : [];
                      const critical = codes.some((c) => c === 'database_unavailable' || c === 'cache_unavailable' || c === 'api_unhealthy');
                      return [
                        fmt(x.ts),
                        critical ? '严重' : '警告',
                        codes.map((c) => ALERT_LABELS[c] ?? c).join('、') || '—',
                      ];
                    })}
                  />
                </div>
              ) : (
                <div style={{ marginTop: 12, fontSize: 12.5, color: '#1a8f4c' }}>近 20 次记录没有告警。</div>
              )}
            </Card>
          );
        })()}
        {daily.length > 0 && (() => {
          // 表头原来直接取数据字段名（day/generations/creditsSpent…），中文化
          const REPORT_LABELS: Record<string, string> = {
            day: '日期',
            generations: '生成数',
            creditsSpent: '消耗积分',
            newUsers: '新增用户',
            redemptions: '兑换次数',
            redeemedAmount: '兑换积分',
          };
          const keys = Object.keys(daily[0]).slice(0, 6);
          return (
            <Card title="每日报表">
              <Table
                head={keys.map((k: string) => REPORT_LABELS[k] ?? k)}
                rows={daily.slice(0, 14).map((d: any) => keys.map((k) => String(d[k] ?? '—')))}
              />
            </Card>
          );
        })()}
      </>,
    );
  }

  // ---------------------------------------------------------------- 用户
  if (tab === 'users') {
    const usersPayload = (data.users && typeof data.users === 'object' ? data.users : {}) as any;
    const users = pickList(data.users);
    const canGrant = permissions.includes('*') || permissions.includes('users.credits');
    const qd = usersPayload.quotaDefaults as
      | { videoDaily?: number | null; videoMonthly?: number | null; imageDaily?: number | null; imageMonthly?: number | null }
      | null
      | undefined;
    const groups = (Array.isArray(usersPayload.groups) ? usersPayload.groups : []) as Array<{
      name: string; userCount: number; totalCount: number; doneCount: number; imageCount: number; videoCount: number; netCredits: number; totalCredits: number;
    }>;
    const modelBreakdown = (Array.isArray(usersPayload.modelBreakdown) ? usersPayload.modelBreakdown : []) as Array<{
      model: string; type: string; totalCount: number; doneCount: number; failCount: number; netCredits: number; userCount: number;
    }>;
    const range = (usersPayload.range || {}) as { fromDate?: string; toDate?: string; preset?: string };
    const sort = String(usersPayload.sort || 'spent_desc');
    const groupFilter = String(usersPayload.groupFilter || '');
    const fmtDef = (v: number | null | undefined) => (v === null || v === undefined ? '不限' : v === 0 ? '禁止' : `${v} 币`);
    const totalSpentInView = Math.round(users.reduce((acc: number, u: any) => acc + Number(u.usage?.netCredits || 0), 0) * 10) / 10;
    const totalGensInView = users.reduce((acc: number, u: any) => acc + Number(u.usage?.totalCount || 0), 0);
    const activeChip: React.CSSProperties = {
      ...btn,
      borderColor: 'var(--accent-pink, #ff2f92)',
      color: 'var(--accent-pink, #ff2f92)',
      background: 'color-mix(in srgb, var(--accent-pink, #ff2f92) 12%, transparent)',
      fontWeight: 600,
    };

    return shell(
      <Card
        title={`用户（${users.length} 人 · 期间生成 ${totalGensInView} 次 · 净消耗 ${totalSpentInView} 币）`}
        extra={<input id="admin-user-search" placeholder="搜索邮箱 / 名称 / ID / 分组" defaultValue="" style={{ ...btn, height: 30, width: 230, cursor: 'text' }} />}
      >
        {/* 日期筛选 + 分组筛选 + 排序 + 导出 CSV */}
        <div
          id="admin-users-filter-bar"
          data-existing-groups={JSON.stringify(
            groups.filter((g) => g.name !== '未分组').map((g) => ({ name: g.name, count: g.userCount })),
          )}
          style={{
            display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap',
            padding: '10px 12px', marginBottom: 10, borderRadius: 10,
            border: '1px solid var(--border, #e6e6ea)', background: 'var(--bg-secondary, #f1f1f3)',
          }}
        >
          <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-secondary, #5a5a62)' }}>统计日期：</span>
          <button type="button" style={range.preset === 'today' ? activeChip : btn} data-admin="user-filter-preset" data-preset="today">今日</button>
          <button type="button" style={btn} data-admin="user-filter-preset" data-preset="7d">近 7 天</button>
          <button type="button" style={range.preset === 'month' ? activeChip : btn} data-admin="user-filter-preset" data-preset="month">本月</button>
          <button type="button" style={range.preset === 'all' ? activeChip : btn} data-admin="user-filter-preset" data-preset="all">全部</button>
          <input id="admin-u-from" type="date" defaultValue={range.fromDate || ''} style={{ ...btn, height: 30, cursor: 'text', background: 'var(--bg-card, #161616)' }} />
          <span style={{ fontSize: 12, opacity: 0.6 }}>至</span>
          <input id="admin-u-to" type="date" defaultValue={range.toDate || ''} style={{ ...btn, height: 30, cursor: 'text', background: 'var(--bg-card, #161616)' }} />
          <AdminSelect
            id="admin-u-group"
            defaultValue={groupFilter}
            ariaLabel="按分组筛选"
            minWidth={136}
            autoClickSelector='[data-admin="user-filter-apply"]'
            style={{ minHeight: 30, height: 30, padding: '0 10px', fontSize: 12.5, background: 'var(--bg-card, #161616)' }}
            options={[
              { value: '', label: '全部分组' },
              ...groups.filter((g) => g.name !== '未分组').map((g) => ({ value: g.name, label: `${g.name}（${g.userCount}人）` })),
              { value: '__ungrouped__', label: '未分组' },
            ]}
          />
          <AdminSelect
            id="admin-u-sort"
            defaultValue={sort}
            ariaLabel="排序方式"
            minWidth={166}
            autoClickSelector='[data-admin="user-filter-apply"]'
            style={{ minHeight: 30, height: 30, padding: '0 10px', fontSize: 12.5, background: 'var(--bg-card, #161616)' }}
            options={[
              { value: 'spent_desc', label: '按消耗从高到低' },
              { value: 'spent_asc', label: '按消耗从低到高' },
              { value: 'count_desc', label: '按生成次数从高到低' },
              { value: 'credits_desc', label: '按剩余积分从高到低' },
              { value: 'created_desc', label: '按注册时间最新' },
            ]}
          />
          <button type="button" style={{ ...activeChip, height: 30 }} data-admin="user-filter-apply">应用筛选</button>
          <button type="button" style={{ ...btn, height: 30, marginLeft: 'auto' }} data-admin="export-users-csv">导出 Excel(CSV)</button>
        </div>

        {/* 分组汇总卡片（点击任意分组一键筛选） */}
        {groups.length > 0 ? (
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 10 }}>
            {groups.map((g) => {
              const targetVal = g.name === '未分组' ? '__ungrouped__' : g.name;
              const isCur = groupFilter === targetVal;
              return (
                <button
                  key={g.name}
                  type="button"
                  data-admin="user-filter-group"
                  data-group={isCur ? '' : targetVal}
                  style={{
                    textAlign: 'left',
                    padding: '8px 12px',
                    borderRadius: 10,
                    cursor: 'pointer',
                    border: isCur ? '1.5px solid var(--accent-pink, #ff2f92)' : '1px solid var(--border, #e6e6ea)',
                    background: isCur
                      ? 'color-mix(in srgb, var(--accent-pink, #ff2f92) 10%, var(--bg-card, #fff))'
                      : 'var(--bg-card, #fff)',
                    color: 'var(--text-primary)',
                    minWidth: 148,
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginBottom: 3 }}>
                    <strong style={{ fontSize: 12.5 }}>{g.name}</strong>
                    <span style={{ fontSize: 11, opacity: 0.7 }}>{g.userCount} 人</span>
                  </div>
                  <div style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>
                    消耗 <strong style={{ color: 'var(--accent-pink, #ff2f92)' }}>{g.netCredits}</strong> 币 · {g.totalCount} 次
                  </div>
                  <div style={{ fontSize: 11, opacity: 0.68 }}>
                    余币 {g.totalCredits} · 图 {g.imageCount} / 视 {g.videoCount}
                  </div>
                </button>
              );
            })}
          </div>
        ) : null}

        {/* 当前筛选范围的按模型消耗明细 */}
        {modelBreakdown.length > 0 ? (
          <details style={{ marginBottom: 10, border: '1px solid var(--border, #e6e6ea)', borderRadius: 10, padding: '8px 12px', background: 'var(--bg-secondary, #f1f1f3)' }}>
            <summary style={{ cursor: 'pointer', fontSize: 12.5, fontWeight: 600 }}>
              当前范围「按模型消耗明细」（共 {modelBreakdown.length} 个模型，点击展开/收起）
            </summary>
            <div style={{ marginTop: 8 }}>
              <Table
                head={['模型', '类型', '总调用', '成功', '失败', '净消耗（币）', '使用人数']}
                rows={modelBreakdown.map((m) => [
                  <code key="m" style={{ fontSize: 12 }}>{m.model}</code>,
                  m.type === 'video' ? '视频' : '生图',
                  m.totalCount,
                  m.doneCount,
                  m.failCount,
                  <strong key="c">{m.netCredits}</strong>,
                  `${m.userCount} 人`,
                ])}
              />
            </div>
          </details>
        ) : null}

        {/* 批量改额度 + 批量分组 + 全员默认日/月视频与生图额度 */}
        {canGrant ? (
          <div
            style={{
              display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap',
              padding: '10px 12px', marginBottom: 12, borderRadius: 10,
              border: '1px solid var(--border, #e6e6ea)', background: 'var(--bg-secondary, #f1f1f3)',
            }}
          >
            <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12.5, cursor: 'pointer' }}>
              <input type="checkbox" data-admin-pick-all="1" />
              全选
            </label>
            <span style={{ fontSize: 12.5, color: 'var(--text-secondary, #5a5a62)' }}>
              已选 <b data-admin-pick-count="1">0</b> 人
            </span>
            <input
              id="admin-batch-amount"
              type="number"
              defaultValue={1000}
              placeholder="增量，如 1000 或 -500"
              style={{ ...btn, height: 30, width: 170, cursor: 'text' }}
            />
            <button type="button" style={btn} data-admin="batch-grant">批量改额度</button>
            <button type="button" style={btn} data-admin="batch-group">批量分组</button>
            <button type="button" style={btn} data-admin="batch-clear">清空选择</button>
            <span style={{ width: 1, height: 18, background: 'var(--border, #d4d4d8)', margin: '0 2px' }} />
            <span style={{ fontSize: 12, color: 'var(--text-secondary, #5a5a62)' }}>
              全员默认：视频(日 {fmtDef(qd?.videoDaily)} / 月 {fmtDef(qd?.videoMonthly)}) · 生图(日 {fmtDef(qd?.imageDaily)} / 月 {fmtDef(qd?.imageMonthly)})
            </span>
            <button
              type="button"
              style={btn}
              data-admin="quota-defaults"
              data-vd={qd?.videoDaily ?? -1}
              data-vm={qd?.videoMonthly ?? -1}
              data-id={qd?.imageDaily ?? -1}
              data-im={qd?.imageMonthly ?? -1}
            >
              调整全局默认额度
            </button>
          </div>
        ) : null}
        <Table
          head={canGrant
            ? ['', '邮箱', '名称', '分组', '期间消耗', '剩余积分', '生图额度(日/月)', '视频额度(日/月)', '最近登录', '操作']
            : ['邮箱', '名称', '分组', '期间消耗', '剩余积分', '生图额度(日/月)', '视频额度(日/月)', '最近登录', '操作']}
          rows={users.map((u: any) => {
            const vq = u.videoQuota;
            const iq = u.imageQuota;
            const us = u.usage || { totalCount: 0, doneCount: 0, failCount: 0, imageCount: 0, videoCount: 0, netCredits: 0 };
            const fmtLim = (v: number | null | undefined) => (v === null || v === undefined ? '不限' : v === 0 ? '禁用' : `${v}`);
            const renderQuota = (qObj: any, key: string) =>
              qObj
                ? qObj.dailyLimit === 0 || qObj.monthlyLimit === 0
                  ? <span key={key} style={{ color: '#ef4444', fontWeight: 600, fontSize: 12 }}>已禁止</span>
                  : (
                    <span key={key} style={{ fontSize: 12, lineHeight: 1.45, display: 'inline-block', whiteSpace: 'nowrap' }}>
                      日 {qObj.dailyUsed}/{fmtLim(qObj.dailyLimit)}<br />
                      <span style={{ opacity: 0.72 }}>月 {qObj.monthlyUsed}/{fmtLim(qObj.monthlyLimit)}</span>
                    </span>
                  )
                : '—';
            const iqNode = renderQuota(iq, 'iq');
            const vqNode = renderQuota(vq, 'vq');
            return [
            ...(canGrant ? [<input key="pick" type="checkbox" data-admin-user-pick={u.id} />] : []),
            <span
              key="e"
              data-csv-row={JSON.stringify({
                email: u.email,
                name: u.name || '',
                group: u.groupName || '未分组',
                netCredits: us.netCredits,
                totalCount: us.totalCount,
                imageCount: us.imageCount,
                videoCount: us.videoCount,
                credits: u.credits ?? 0,
                lastLoginAt: fmt(u.lastLoginAt),
              })}
              style={{ whiteSpace: 'nowrap' }}
            >
              {u.email}
            </span>,
            u.name ?? '—',
            u.groupName
              ? <span key="grp" style={{ display: 'inline-block', padding: '2px 8px', borderRadius: 999, fontSize: 11.5, fontWeight: 600, background: 'color-mix(in srgb, var(--accent-pink, #ff2f92) 12%, transparent)', color: 'var(--accent-pink, #ff2f92)', whiteSpace: 'nowrap' }}>{u.groupName}</span>
              : <span key="grp" style={{ display: 'inline-block', padding: '2px 8px', borderRadius: 999, fontSize: 11.5, border: '1px solid var(--border, #2a3340)', color: 'var(--text-secondary, #9aa6b2)', whiteSpace: 'nowrap' }}>未分组</span>,
            <span key="us" style={{ fontSize: 12, lineHeight: 1.45, display: 'inline-block', whiteSpace: 'nowrap' }}>
              <strong style={{ color: us.netCredits > 0 ? 'var(--accent-pink, #ff2f92)' : undefined }}>{us.netCredits} 币</strong><br />
              <span style={{ opacity: 0.72 }}>图 {us.imageCount} · 视 {us.videoCount}{us.failCount ? ` · 败 ${us.failCount}` : ''}</span>
            </span>,
            <strong key="c" style={{ whiteSpace: 'nowrap' }}>{u.credits ?? 0}</strong>,
            iqNode,
            vqNode,
            <span key="ll" style={{ whiteSpace: 'nowrap', fontSize: 12 }}>{fmt(u.lastLoginAt)}</span>,
            <span key="a" style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              <button
                type="button"
                style={activeChip}
                data-admin="user-usage-detail"
                data-user={u.id}
                data-email={u.email}
                data-name={u.name || ''}
              >
                消耗明细
              </button>
              <button
                type="button"
                style={btn}
                data-admin="user-group"
                data-user={u.id}
                data-email={u.email}
                data-group={u.groupName || ''}
              >
                改分组
              </button>
              {permissions.includes('*') || permissions.includes('users.credits') ? <>
                <button type="button" style={btn} data-admin="grant" data-user={u.id} data-email={u.email}>改额度</button>
                <button
                  type="button"
                  style={btn}
                  data-admin="image-quota"
                  data-user={u.id}
                  data-email={u.email}
                  data-daily={iq?.rawDailyLimit ?? ''}
                  data-monthly={iq?.rawMonthlyLimit ?? ''}
                >
                  生图额度
                </button>
                <button
                  type="button"
                  style={btn}
                  data-admin="video-quota"
                  data-user={u.id}
                  data-email={u.email}
                  data-daily={vq?.rawDailyLimit ?? ''}
                  data-monthly={vq?.rawMonthlyLimit ?? ''}
                >
                  视频额度
                </button>
              </> : null}
              {permissions.includes('*') || permissions.includes('users.write') ? <>
                <button type="button" style={btn} data-admin="plan" data-user={u.id} data-plan={u.plan ?? 'free'}>改套餐</button>
                <button type="button" style={btn} data-admin="reset-password" data-user={u.id} data-email={u.email}>重置密码</button>
              </> : null}
              {permissions.includes('*') || permissions.includes('users.roles') ? <>
                <button type="button" style={btn} data-admin="toggle-admin" data-user={u.id} data-on={u.isAdmin ? '1' : '0'}>
                  {u.isAdmin ? '取消管理员' : '设为管理员'}
                </button>
                {u.isAdmin ? <button type="button" style={btn} data-admin="role" data-user={u.id} data-role={u.adminRole ?? 'superadmin'}>改角色</button> : null}
              </> : null}
            </span>,
          ];})}
        />
        <div id="admin-msg" style={{ fontSize: 12.5, minHeight: 18, color: 'var(--text-secondary, #9aa6b2)' }} />
      </Card>,
    );
  }

  // ---------------------------------------------------------------- 待审
  if (tab === 'pending') {
    const teamApps = pickList(data.teamApps);
    const refs = pickList(data.referrals);
    return shell(
      <>
        <Card title={`团队开通申请（${teamApps.length}）`}>
          <Table
            head={['组织', '申请人', '说明', '提交时间', '操作']}
            rows={teamApps.map((a: any) => [
              a.org?.name ?? a.orgName ?? '—',
              `${a.user?.name ?? ''} ${a.user?.email ?? ''}`.trim() || '—',
              a.reason ?? '—',
              fmt(a.createdAt),
              <span key="a" style={{ display: 'flex', gap: 6 }}>
                <button type="button" style={btn} data-admin="team-approve" data-id={a.id}>通过</button>
                <button type="button" style={btn} data-admin="team-reject" data-id={a.id}>拒绝</button>
              </span>,
            ])}
          />
        </Card>
        <Card title={`邀请登机牌申请（${refs.length}）`}>
          <Table
            head={['邀请码', '申请人', '分享计划', '提交时间', '操作']}
            rows={refs.map((r: any) => [
              r.code ?? '—',
              `${r.user?.name ?? ''} ${r.user?.email ?? ''}`.trim() || '—',
              r.shareIntent ?? '—',
              fmt(r.appliedAt ?? r.createdAt),
              <span key="a" style={{ display: 'flex', gap: 6 }}>
                <button type="button" style={btn} data-admin="ref-approve" data-id={r.id}>签发</button>
                <button type="button" style={btn} data-admin="ref-reject" data-id={r.id}>驳回</button>
              </span>,
            ])}
          />
        </Card>
        <div id="admin-msg" style={{ fontSize: 12.5, minHeight: 18, color: 'var(--text-secondary, #9aa6b2)' }} />
      </>,
    );
  }

  // ---------------------------------------------------------------- 兑换码
  if (tab === 'codes') {
    const codes = pickList(data.codes);
    return shell(
      <Card
        title={`兑换码（${codes.length}）`}
        extra={
          <span style={{ display: 'flex', gap: 8 }}>
            <input id="admin-code-credits" type="number" min={1} defaultValue={100} style={{ ...btn, height: 30, width: 90, cursor: 'text' }} />
            <input id="admin-code-count" type="number" min={1} max={100} defaultValue={1} style={{ ...btn, height: 30, width: 70, cursor: 'text' }} />
            <button type="button" style={{ ...btn, height: 30 }} data-admin="gen-codes">生成</button>
          </span>
        }
      >
        <Table
          head={['兑换码', '积分数', '状态', '使用者', '创建时间', '操作']}
          rows={codes.map((c: any) => [
            <code key="c">{c.code}</code>,
            c.credits ?? c.amount ?? '—',
            c.status ?? (c.usedBy || c.used_by ? 'used' : 'active'),
            c.usedBy ?? c.used_by ?? '—',
            fmt(c.createdAt ?? c.created_at),
            <button key="a" type="button" style={btn} data-admin="del-code" data-code={c.code}>作废</button>,
          ])}
        />
        <div id="admin-msg" style={{ fontSize: 12.5, minHeight: 18, color: 'var(--text-secondary, #9aa6b2)' }} />
      </Card>,
    );
  }

  // ---------------------------------------------------------------- 客服
  if (tab === 'support') {
    const threads = pickList(data.support);
    return shell(
      <Card title={`客服会话（${threads.length}）`}>
        <Table
          head={['用户', '状态', '未读', '最后消息', '更新时间', '操作']}
          rows={threads.map((t: any) => [
            t.user?.email ?? t.email ?? t.userId ?? '—',
            t.status ?? 'open',
            t.unreadCount ?? t.unread ?? 0,
            String(t.lastMessage ?? t.preview ?? '').slice(0, 60) || '—',
            fmt(t.updatedAt ?? t.lastMessageAt),
            <span key="a" style={{ display: 'flex', gap: 6 }}>
              <button type="button" style={btn} data-admin="support-reply" data-id={t.id}>回复</button>
              <button type="button" style={btn} data-admin="support-close" data-id={t.id}>关闭</button>
            </span>,
          ])}
        />
        <div id="admin-msg" style={{ fontSize: 12.5, minHeight: 18, color: 'var(--text-secondary, #9aa6b2)' }} />
      </Card>,
    );
  }

  // ---------------------------------------------------------------- 反馈
  if (tab === 'feedback') {
    const fb = pickList(data.feedback);
    return shell(
      <Card title={`意见反馈（${fb.length}）`}>
        <Table
          head={['用户', '类型', '内容', '状态', '提交时间', '操作']}
          rows={fb.map((f: any) => [
            f.user?.email ?? f.email ?? f.userId ?? '—',
            f.kind ?? f.type ?? '—',
            String(f.content ?? f.body ?? '').slice(0, 70) || '—',
            f.status ?? 'open',
            fmt(f.createdAt),
            <span key="a" style={{ display: 'flex', gap: 6 }}>
              <button type="button" style={btn} data-admin="fb-status" data-id={f.id} data-status="resolved">标记已处理</button>
              <button type="button" style={btn} data-admin="fb-status" data-id={f.id} data-status="ignored">忽略</button>
            </span>,
          ])}
        />
        <div id="admin-msg" style={{ fontSize: 12.5, minHeight: 18, color: 'var(--text-secondary, #9aa6b2)' }} />
      </Card>,
    );
  }

  // ---------------------------------------------------------------- 生图反馈（👍/👎 + 截图 + 全量溯源）
  if (tab === 'gen-feedback') {
    const items = pickList(data.genFeedback);
    const counts = data.genFeedback?.counts ?? {
      total: items.length,
      up: items.filter((i: any) => i.rating === 'up').length,
      down: items.filter((i: any) => i.rating === 'down').length,
      open: items.filter((i: any) => i.status === 'open').length,
    };
    const thumbStyle: React.CSSProperties = {
      width: 68,
      height: 68,
      objectFit: 'cover',
      borderRadius: 8,
      border: '1px solid var(--border, #2a3340)',
      display: 'block',
    };
    return shell(
      <div style={{ display: 'grid', gap: 14 }}>
        <Stats
          items={[
            ['反馈总数', counts.total],
            ['👍 好评', <span key="u" style={{ color: '#009a29' }}>{counts.up}</span>],
            ['👎 差评/问题', <span key="d" style={{ color: '#e53935' }}>{counts.down}</span>],
            ['待处理', counts.open],
          ]}
        />
        <Card title={`生图质量反馈与全量溯源（${items.length}）`}>
          {!items.length ? (
            <div style={{ padding: '24px 0', textAlign: 'center', fontSize: 13, color: 'var(--text-secondary, #9aa6b2)' }}>
              暂无生图反馈，运营在电商画布点击 👍/👎 提交后会自动出现在这里。
            </div>
          ) : (
            <div style={{ display: 'grid', gap: 12 }}>
              {items.map((it: any) => {
                const isUp = it.rating === 'up';
                const params = it.params || {};
                const paramParts = [
                  params.ratio ? `比例 ${params.ratio}` : '',
                  params.resolution ? `分辨率 ${params.resolution}` : '',
                  params.quality ? `画质 ${params.quality}` : '',
                  params.costCredits != null ? `${params.costCredits} 积分` : '',
                ].filter(Boolean);
                return (
                  <div
                    key={it.id}
                    style={{
                      border: '1px solid var(--border, #2a3340)',
                      borderRadius: 10,
                      padding: 14,
                      display: 'grid',
                      gap: 10,
                      background: 'var(--bg-secondary, rgba(255,255,255,0.02))',
                    }}
                  >
                    <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
                        <span
                          style={{
                            padding: '2px 8px',
                            borderRadius: 999,
                            fontSize: 12,
                            fontWeight: 600,
                            background: isUp ? 'rgba(0,154,41,.14)' : 'rgba(229,57,53,.14)',
                            color: isUp ? '#009a29' : '#e53935',
                          }}
                        >
                          {isUp ? '👍 好评' : '👎 问题'}
                        </span>
                        <strong style={{ fontSize: 13 }}>{it.modelName || it.model || '未知模型'}</strong>
                        {it.provider ? (
                          <span style={{ fontSize: 12, padding: '1px 7px', borderRadius: 6, border: '1px solid var(--border, #2a3340)', opacity: 0.9 }}>
                            厂商：{it.provider}
                          </span>
                        ) : null}
                        {paramParts.length ? (
                          <span style={{ fontSize: 12, color: 'var(--text-secondary, #9aa6b2)' }}>
                            {paramParts.join(' · ')}
                          </span>
                        ) : null}
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12 }}>
                        <span style={{ color: 'var(--text-secondary, #9aa6b2)' }}>
                          {it.userEmail || it.userId} · {fmt(it.createdAt)} · 状态：{it.status}
                        </span>
                        {it.status !== 'resolved' ? (
                          <button type="button" style={btn} data-admin="gfb-status" data-id={it.id} data-status="resolved">
                            标记已处理
                          </button>
                        ) : (
                          <button type="button" style={btn} data-admin="gfb-status" data-id={it.id} data-status="open">
                            重开
                          </button>
                        )}
                      </div>
                    </div>

                    {(Array.isArray(it.tags) && it.tags.length > 0) || it.note ? (
                      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 6, fontSize: 12.5 }}>
                        {(it.tags || []).map((t: string) => (
                          <span
                            key={t}
                            style={{
                              padding: '2px 8px',
                              borderRadius: 6,
                              background: 'var(--bg-card-hover, rgba(255,255,255,0.06))',
                              fontSize: 11.5,
                            }}
                          >
                            #{t}
                          </span>
                        ))}
                        {it.note ? <span style={{ color: 'inherit' }}>备注：{it.note}</span> : null}
                      </div>
                    ) : null}

                    <div style={{ fontSize: 12, color: 'var(--text-secondary, #9aa6b2)', lineHeight: 1.6, wordBreak: 'break-word' }}>
                      <div><strong>提示词：</strong>{it.prompt || '（无）'}</div>
                      {it.model || it.upstreamTaskId || it.generationId ? (
                        <div style={{ fontSize: 11.5, marginTop: 2, opacity: 0.85 }}>
                          模型ID：{it.model || '—'} · 生成ID：{it.generationId || '—'} · 上游任务号：{it.upstreamTaskId || '—'}
                        </div>
                      ) : null}
                    </div>

                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 16, alignItems: 'flex-start' }}>
                      <div>
                        <div style={{ fontSize: 11, color: 'var(--text-secondary, #9aa6b2)', marginBottom: 4 }}>
                          上传原图（{(it.referenceUrls || []).length}）
                        </div>
                        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                          {(it.referenceUrls || []).length ? (
                            it.referenceUrls.map((u: string, idx: number) => (
                              <a key={idx} href={u} target="_blank" rel="noreferrer" title="点击查看原图">
                                <img src={u} alt={`原图${idx + 1}`} style={thumbStyle} />
                              </a>
                            ))
                          ) : (
                            <span style={{ fontSize: 11.5, opacity: 0.55 }}>无参考图（文生图）</span>
                          )}
                        </div>
                      </div>

                      <div>
                        <div style={{ fontSize: 11, color: 'var(--text-secondary, #9aa6b2)', marginBottom: 4 }}>
                          AI 成品图
                        </div>
                        {it.resultUrl ? (
                          <a href={it.resultUrl} target="_blank" rel="noreferrer" title="点击查看成品图">
                            <img src={it.resultUrl} alt="成品图" style={thumbStyle} />
                          </a>
                        ) : (
                          <span style={{ fontSize: 11.5, opacity: 0.55 }}>无成品图</span>
                        )}
                      </div>

                      {(it.screenshots || []).length > 0 ? (
                        <div>
                          <div style={{ fontSize: 11, color: '#ff2f92', marginBottom: 4 }}>
                            用户附带截图（{it.screenshots.length}）
                          </div>
                          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                            {it.screenshots.map((u: string, idx: number) => (
                              <a key={idx} href={u} target="_blank" rel="noreferrer" title="点击查看用户截图">
                                <img src={u} alt={`截图${idx + 1}`} style={{ ...thumbStyle, borderColor: '#ff2f92' }} />
                              </a>
                            ))}
                          </div>
                        </div>
                      ) : null}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
          <div id="admin-msg" style={{ fontSize: 12.5, minHeight: 18, color: 'var(--text-secondary, #9aa6b2)' }} />
        </Card>
      </div>,
    );
  }

  // ---------------------------------------------------------------- 密钥
  if (tab === 'keys') {
    const keys = pickList(data.keys);
    const revokedCount = keys.filter((k: any) => k.revokedAt || k.status === 'revoked').length;
    return shell(
      <Card
        title={`API 密钥（${keys.length}）`}
        extra={
          revokedCount ? (
            <button type="button" style={{ ...btn, height: 30 }} data-admin="purge-keys">
              清理已撤销（{revokedCount}）
            </button>
          ) : null
        }
      >
        <Table
          head={['名称', '掩码', '归属', '状态', '每日上限', '今日', '创建时间', '操作']}
          rows={keys.map((k: any) => {
            const revoked = Boolean(k.revokedAt) || k.status === 'revoked';
            return [
              k.name ?? '—',
              k.prefix ?? k.masked ?? '—',
              k.owner?.email ?? k.user?.email ?? k.userId ?? '—',
              revoked ? '已撤销' : '有效',
              k.dailyCap == null ? '不限' : String(k.dailyCap),
              String(k.callsToday ?? 0),
              fmt(k.createdAt),
              revoked ? (
                <button key="d" type="button" style={{ ...btn, color: '#c62828', borderColor: '#f0c9c9' }} data-admin="delete-key" data-id={k.id}>删除</button>
              ) : (
                <span key="a" style={{ display: 'inline-flex', gap: 6 }}>
                  <button type="button" style={btn} data-admin="key-cap" data-id={k.id} data-cap={k.dailyCap ?? ''}>改上限</button>
                  <button type="button" style={btn} data-admin="revoke-key" data-id={k.id}>撤销</button>
                </span>
              ),
            ];
          })}
        />
        <div id="admin-msg" style={{ fontSize: 12.5, minHeight: 18, color: 'var(--text-secondary, #9aa6b2)' }} />
      </Card>,
    );
  }

  // ---------------------------------------------------------------- 站点
  if (tab === 'sites') {
    const sites = pickList(data.sites);
    return shell(
      <>
        <Card
          title={`站点（${sites.length}）`}
          extra={
            <span style={{ display: 'flex', gap: 8 }}>
              <input id="admin-site-slug" placeholder="slug" style={{ ...btn, height: 30, width: 110, cursor: 'text' }} />
              <input id="admin-site-name" placeholder="名称" style={{ ...btn, height: 30, width: 130, cursor: 'text' }} />
              <input id="admin-site-domain" placeholder="域名（可选）" style={{ ...btn, height: 30, width: 150, cursor: 'text' }} />
              <button type="button" style={{ ...btn, height: 30 }} data-admin="create-site">新建站点</button>
            </span>
          }
        >
          <Table
            head={['Slug', '名称', '域名', '状态', '用户数', '创建时间', '操作']}
            rows={sites.map((s: any) => [
              <code key="s">{s.slug}</code>,
              s.name ?? '—',
              s.domain ?? '—',
              s.status ?? 'active',
              s.users ?? 0,
              fmt(s.createdAt),
              <span key="a" style={{ display: 'flex', gap: 6 }}>
                <button type="button" style={btn} data-admin="toggle-site" data-id={s.id} data-status={s.status ?? 'active'}>
                  {s.status === 'disabled' ? '启用' : '停用'}
                </button>
                <button type="button" style={btn} data-admin="rename-site" data-id={s.id} data-name={s.name ?? ''}>改名</button>
              </span>,
            ])}
          />
          <div id="admin-msg" style={{ fontSize: 12.5, minHeight: 18, color: 'var(--text-secondary, #9aa6b2)' }} />
        </Card>
      </>,
    );
  }

  // ---------------------------------------------------------------- 组织
  if (tab === 'orgs') {
    const orgs = pickList(data.orgs);
    return shell(
      <>
        <Card title={`组织（${orgs.length}）`}>
          <Table
            head={['名称', '所有者', '成员', '团队额度', '状态', '创建时间', '操作']}
            rows={orgs.map((o: any) => [
              <strong key="n">{o.name ?? '—'}</strong>,
              o.owner?.email ?? '—',
              o.memberCount ?? 0,
              `${o.credits ?? 0}`,
              o.status ?? 'active',
              fmt(o.createdAt),
              <span key="a" style={{ display: 'flex', gap: 6 }}>
                <button type="button" style={btn} data-admin="org-credits" data-id={o.id} data-credits={o.credits ?? 0}>改额度</button>
                <button type="button" style={btn} data-admin="org-status" data-id={o.id} data-status={o.status ?? 'active'}>
                  {o.status === 'suspended' ? '启用' : '停用'}
                </button>
              </span>,
            ])}
          />
          <div id="admin-msg" style={{ fontSize: 12.5, minHeight: 18, color: 'var(--text-secondary, #9aa6b2)' }} />
        </Card>
      </>,
    );
  }

  // ---------------------------------------------------------------- 上游渠道
  if (tab === 'providers') {
    const providers = pickList(data.providers);
    const selStyle: React.CSSProperties = { ...btn, height: 30, cursor: 'text' };
    return shell(
      <>
        <Card
          title={`上游渠道（${providers.length}）`}
          extra={
            <span style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <input id="admin-provider-name" placeholder="名称" style={{ ...selStyle, width: 110 }} />
              <AdminSelect
                id="admin-provider-style"
                ariaLabel="渠道风格"
                defaultValue="wangpai-v1"
                minWidth={130}
                options={[
                  { value: 'wangpai-v1', label: 'wangpai-v1' },
                  { value: 'volcengine', label: 'volcengine' },
                  { value: 'openai', label: 'openai' },
                  { value: 'wangpai', label: 'wangpai' },
                  { value: 'other', label: 'other' },
                ]}
              />
              <input id="admin-provider-base" placeholder="baseUrl" style={{ ...selStyle, width: 230 }} />
              <input id="admin-provider-ref" placeholder="密钥环境变量名" style={{ ...selStyle, width: 150 }} />
              <button type="button" style={btn} data-admin="create-provider">新建渠道</button>
            </span>
          }
        >
          <Table
            head={['名称', '风格', 'Base URL', '密钥', '状态', '模型范围', '操作']}
            rows={providers.map((p: any) => [
              <strong key="n">{p.name}</strong>,
              <code key="s">{p.style}</code>,
              <span key="u" style={{ fontSize: 11.5 }}>{p.baseUrl}</span>,
              p.hasCredential ? '已配置' : '未配置',
              p.status,
              Array.isArray(p.models) && p.models.length ? `${p.models.length} 个` : '全部',
              <span key="a" style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
                <button type="button" style={btn} data-admin="test-provider" data-id={p.id}>测试</button>
                <button type="button" style={btn} data-admin="toggle-provider" data-id={p.id} data-status={p.status}>
                  {p.status === 'active' ? '停用' : '启用'}
                </button>
                <span data-test-tip style={{ fontSize: 11.5, color: 'var(--text-secondary, #9aa6b2)', minWidth: 0 }} />
              </span>,
            ])}
          />
          <div id="admin-msg" style={{ fontSize: 12.5, minHeight: 18, color: 'var(--text-secondary, #9aa6b2)' }} />
        </Card>
      </>,
    );
  }

  // ---------------------------------------------------------------- 上游模型（拉取 / 映射 / 上下架）
  if (tab === 'catalog') {
    const providers = pickList(data.providers);
    const options = providers.map((p: any) => ({ value: p.id, label: p.name || p.id }));
    return shell(
      <Card
        title="上游模型 · 映射与上架"
        extra={
          <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            <AdminSelect id="admin-catalog-provider" ariaLabel="选择上游渠道" options={options} defaultValue={options[0]?.value ?? ''} minWidth={200} />
            <button type="button" style={{ ...btn, height: 30 }} data-admin="catalog-load">拉取模型</button>
          </div>
        }
      >
        <div id="admin-catalog-body" style={{ fontSize: 13, color: 'var(--text-secondary, #9aa6b2)' }}>
          选择渠道后点「拉取模型」：列出该渠道的全部模型，可逐个映射对外别名、成本与售价，再启用或停用。
        </div>
        <div id="admin-msg" style={{ fontSize: 12.5, minHeight: 18, color: 'var(--text-secondary, #9aa6b2)' }} />
      </Card>,
    );
  }

  // ---------------------------------------------------------------- 自有 API 模型定价
  if (tab === 'pricing') {
    const pricing = pickList(data.pricing);
    const unitLabel = (unit?: string) => (unit === 'image' ? '/ 张' : unit === 'second' ? '/ 秒' : '/ 1K');
    return shell(
      <>
        <Card
          title={`模型定价（${pricing.length}）`}
          extra={
            <span style={{ fontSize: 12, color: 'var(--text-secondary, #9aa6b2)' }}>
              只列出已上架的别名；要上架更多模型请到
              <a href="/admin?tab=catalog" style={{ color: '#d1006e', marginLeft: 4 }}>上游模型</a>
            </span>
          }
        >
          <Table
            head={['对外别名', '上游模型', '渠道', '成本', '售价', '毛利', '状态', '操作']}
            rows={pricing.map((m: any) => [
              <code key="a">{m.alias}</code>,
              <span key="u" style={{ fontSize: 12 }}>{m.upstreamModel}</span>,
              m.providerName ?? m.providerId ?? '—',
              `${m.costPrice} ${unitLabel(m.unit)}`,
              <strong key="s" style={{ color: '#d1006e' }}>{m.sellPrice} {unitLabel(m.unit)}</strong>,
              m.margin === null ? '—' : `${m.margin}%`,
              m.status === 'active' ? '启用' : '停用',
              <span key="o" style={{ display: 'flex', gap: 6 }}>
                <button type="button" style={btn} data-admin="pricing-price" data-id={m.id} data-cost={m.costPrice} data-sell={m.sellPrice}>改价</button>
                <button type="button" style={btn} data-admin="pricing-toggle" data-id={m.id} data-status={m.status}>
                  {m.status === 'active' ? '停用' : '启用'}
                </button>
              </span>,
            ])}
          />
          <div id="admin-msg" style={{ fontSize: 12.5, minHeight: 18, color: 'var(--text-secondary, #9aa6b2)' }} />
        </Card>
      </>,
    );
  }

  // ---------------------------------------------------------------- 自有 API 用量
  if (tab === 'margin') {
    const margin: any = data.margin ?? {};
    const days = Number(margin.days || 30);
    const totals = margin.totals ?? { revenue: 0, cost: 0, margin: 0, rate: null, lossCount: 0, unknown: 0, calls: 0 };
    const models: any[] = margin.models ?? [];
    const daily: any[] = margin.daily ?? [];
    const aliases: any[] = margin.aliases ?? [];
    const pct = (v: number | null) => (v === null || v === undefined ? '—' : `${(v * 100).toFixed(1)}%`);
    const money = (v: number | null) => (v === null || v === undefined ? '未设置' : Number(v).toFixed(2));
    const unitLabel = (u: string) => (u === 'second' ? '秒' : u === '1k_tokens' ? '1K tokens' : '张');
    const pill = (d: number) => ({
      display: 'inline-flex', alignItems: 'center', height: 30, padding: '0 12px', borderRadius: 999,
      border: '1px solid ' + (days === d ? 'var(--accent-pink-line)' : 'var(--border)'),
      background: days === d ? 'color-mix(in srgb, var(--accent-pink) 12%, var(--bg-card))' : 'var(--bg-secondary)',
      color: days === d ? 'var(--accent-pink)' : 'var(--text-secondary)', fontSize: 12.5, textDecoration: 'none',
    } as React.CSSProperties);
    return shell(
      <>
        <Card
          title="成本毛利（网页端生成）"
          extra={
            <span style={{ display: 'flex', gap: 6 }}>
              <a href="/admin?tab=margin&days=7" style={pill(7)}>近 7 天</a>
              <a href="/admin?tab=margin&days=30" style={pill(30)}>近 30 天</a>
              <a href="/admin?tab=margin&days=90" style={pill(90)}>近 90 天</a>
            </span>
          }
        >
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 12, marginBottom: 14 }}>
            {[
              ['收入（已核算）', totals.revenue, 'var(--text-primary)'],
              ['上游成本（币）', totals.cost, 'var(--text-primary)'],
              ['毛利（币）', totals.margin, totals.margin < 0 ? '#c62828' : '#1a8f4c'],
              ['毛利率', pct(totals.rate), totals.rate !== null && totals.rate < 0 ? '#c62828' : '#1a8f4c'],
              ['亏损模型', totals.lossCount, totals.lossCount > 0 ? '#c62828' : 'var(--text-primary)'],
            ].map(([label, value, color]) => (
              <div key={String(label)} style={{ border: '1px solid var(--border-subtle)', borderRadius: 10, padding: '12px 14px', background: 'var(--bg-secondary)' }}>
                <div style={{ fontSize: 12, color: 'var(--text-secondary, #9aa6b2)' }}>{label}</div>
                <div style={{ fontSize: 22, fontWeight: 700, marginTop: 2, color: color as string }}>{value as React.ReactNode}</div>
              </div>
            ))}
          </div>
          <div style={{ fontSize: 12, color: 'var(--text-secondary, #9aa6b2)', margin: '0 0 8px' }}>
            收入按实际扣费（10 积分 = 1 币）；成本取决于你录入的单张/每秒上游价，未录入的模型只统计收入、不参与毛利。
            {Number(totals.unknownRevenue || 0) > 0 && (
              <span style={{ color: '#b26a00' }}> 另有 {Number(totals.unknownRevenue).toFixed(2)} 币来自未设置成本的模型。</span>
            )}
          </div>
          <Table
            head={['模型', '类型', '调用', '用量', '收入', '成本', '毛利', '毛利率', '操作']}
            rows={models.map((m) => [
              <span key="n" title={m.id}>{m.name}</span>,
              m.type === 'video' ? '视频' : m.type === 'audio' ? '音频' : m.type === 'text' ? '文本' : '图片',
              Number(m.calls).toLocaleString('zh-CN'),
              `${Number(m.units).toFixed(m.unit === 'second' ? 1 : 0)} ${unitLabel(m.unit)}`,
              Number(m.revenue).toFixed(2),
              money(m.cost),
              m.margin === null ? '—' : <span style={{ color: m.margin < 0 ? '#c62828' : '#1a8f4c', fontWeight: 600 }}>{Number(m.margin).toFixed(2)}</span>,
              m.rate === null ? '—' : <span style={{ color: m.rate < 0 ? '#c62828' : '#1a8f4c' }}>{pct(m.rate)}</span>,
              <button
                key="e"
                type="button"
                data-admin="model-cost"
                data-id={m.id}
                data-unit={m.unit}
                data-cost={m.costPrice ?? ''}
                style={btn}
              >
                {m.costPrice === null ? '录入成本' : '改成本'}
              </button>,
            ])}
          />
        </Card>

        <Card title="按天毛利">
          <Table
            head={['日期', '调用', '收入', '成本', '毛利']}
            rows={daily.map((d) => [
              d.day,
              Number(d.calls).toLocaleString('zh-CN'),
              Number(d.revenue).toFixed(2),
              Number(d.cost).toFixed(2),
              <span key="m" style={{ color: d.margin < 0 ? '#c62828' : '#1a8f4c' }}>{Number(d.margin).toFixed(2)}</span>,
            ])}
          />
        </Card>

        <AdminEcomPresets />

        <Card title="自有 API 别名毛利（按定价表）">
          <Table
            head={['别名', '单位', '成本', '售价', '毛利率', '调用', '实收（币）', '状态']}
            rows={aliases.map((a) => [
              a.alias,
              unitLabel(a.unit),
              Number(a.costPrice).toFixed(2),
              Number(a.sellPrice).toFixed(2),
              <span key="r" style={{ color: (a.rate ?? 0) < 0 ? '#c62828' : '#1a8f4c' }}>{pct(a.rate)}</span>,
              a.calls ? `${a.calls}` : '—',
              a.calls ? Number(a.revenue).toFixed(2) : '—',
              a.status === 'active' ? '启用' : '停用',
            ])}
          />
        </Card>
      </>
    );
  }

  if (tab === 'usage') {
    const usage: any = data.usage ?? {};
    const days = Number(usage.days || 7);
    const daily: any[] = usage.daily ?? [];
    const perKey: any[] = usage.perKey ?? [];
    const totals = usage.totals ?? { calls: 0, credits: 0, promptTokens: 0, completionTokens: 0 };
    const pill = (d: number) => ({
      display: 'inline-flex', alignItems: 'center', height: 30, padding: '0 12px', borderRadius: 999,
      border: '1px solid ' + (days === d ? 'var(--accent-pink-line)' : 'var(--border)'),
      background: days === d ? 'color-mix(in srgb, var(--accent-pink) 12%, var(--bg-card))' : 'var(--bg-secondary)',
      color: days === d ? 'var(--accent-pink)' : 'var(--text-secondary)', fontSize: 12.5, textDecoration: 'none',
    } as React.CSSProperties);
    return shell(
      <>
        <Card
          title="API 用量"
          extra={
            <span style={{ display: 'flex', gap: 6 }}>
              <a href="/admin?tab=usage&days=7" style={pill(7)}>近 7 天</a>
              <a href="/admin?tab=usage&days=30" style={pill(30)}>近 30 天</a>
            </span>
          }
        >
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 12, marginBottom: 16 }}>
            {[
              ['调用次数', totals.calls],
              ['扣费（币）', totals.credits],
              ['输入 tokens', totals.promptTokens],
              ['输出 tokens', totals.completionTokens],
            ].map(([label, value]) => (
              <div key={String(label)} style={{ border: '1px solid var(--border-subtle)', borderRadius: 10, padding: '12px 14px', background: 'var(--bg-secondary)' }}>
                <div style={{ fontSize: 12, color: 'var(--text-secondary, #9aa6b2)' }}>{label}</div>
                <div style={{ fontSize: 22, fontWeight: 700, marginTop: 2 }}>{Number(value).toLocaleString('zh-CN')}</div>
              </div>
            ))}
          </div>
          <div style={{ fontSize: 12.5, color: 'var(--text-secondary, #9aa6b2)', margin: '4px 0 8px' }}>按天</div>
          <Table
            head={['日期', '调用', '扣费', '输入 tokens', '输出 tokens']}
            rows={daily.map((d) => [
              d.day,
              d.calls.toLocaleString('zh-CN'),
              d.credits.toLocaleString('zh-CN'),
              d.promptTokens.toLocaleString('zh-CN'),
              d.completionTokens.toLocaleString('zh-CN'),
            ])}
          />
          <div style={{ fontSize: 12.5, color: 'var(--text-secondary, #9aa6b2)', margin: '16px 0 8px' }}>按 Key</div>
          <Table
            head={['Key', '归属', '调用', '扣费', '输入 / 输出 tokens', '最近使用']}
            rows={perKey.map((k) => [
              <span key="n"><strong>{k.name || '未命名'}</strong><div style={{ fontSize: 11, color: 'var(--text-secondary, #9aa6b2)' }}>{k.prefix}</div></span>,
              k.owner ?? '—',
              k.calls.toLocaleString('zh-CN'),
              k.credits.toLocaleString('zh-CN'),
              `${k.promptTokens.toLocaleString('zh-CN')} / ${k.completionTokens.toLocaleString('zh-CN')}`,
              k.lastDay ?? '—',
            ])}
          />
        </Card>
      </>,
    );
  }

  // ---------------------------------------------------------------- 支付设置
  if (tab === 'payments') {
    const q = data.paymentQr?.settings ?? {};
    const orders = pickList(data.paymentOrders);
    const all = data.paymentOrders?.statusAll === true;
    const input: React.CSSProperties = {
      width: '100%', height: 34, border: '1px solid var(--border)', borderRadius: 8,
      padding: '0 10px', fontSize: 13, background: 'var(--bg-secondary)', color: 'var(--text-primary)',
    };
    return shell(
      <>
        <Card
          title="收款码与提示"
          extra={<a href="/admin?tab=payments" style={{ fontSize: 12.5, color: '#d1006e', textDecoration: 'none' }}>刷新</a>}
        >
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 14 }}>
            {[
              ['wechat', '微信收款码', 'pay_wechat_qr', 'pay_wechat_name'],
              ['alipay', '支付宝收款码', 'pay_alipay_qr', 'pay_alipay_name'],
            ].map(([m, label, urlKey, nameKey]) => (
              <div key={m} style={{ border: '1px solid var(--border-subtle)', borderRadius: 10, padding: 12 }}>
                <div style={{ fontWeight: 600, fontSize: 13.5, marginBottom: 8 }}>{label}</div>
                <input id={urlKey} defaultValue={q[urlKey] ?? ''} placeholder="图片地址（上传后自动填入）" style={input} />
                <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
                  <input id={nameKey} defaultValue={q[nameKey] ?? ''} placeholder="收款人名称（可选）" style={{ ...input, flex: 1 }} />
                  <label style={{ height: 34, padding: '0 12px', border: '1px solid var(--border)', borderRadius: 8, lineHeight: '32px', fontSize: 12.5, cursor: 'pointer', whiteSpace: 'nowrap' }}>
                    上传
                    <input type="file" accept="image/*" data-admin-file={m} style={{ display: 'none' }} />
                  </label>
                </div>
                <div style={{ marginTop: 8, minHeight: 96, background: 'var(--bg-secondary)', borderRadius: 8, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  {q[urlKey]
                    ? <img data-admin-qr-preview={m} src={q[urlKey]} alt="" style={{ maxWidth: '100%', maxHeight: 140, objectFit: 'contain' }} />
                    : (
                      <>
                        <span data-admin-qr-empty={m} style={{ fontSize: 12, color: '#9aa6b2' }}>未上传</span>
                        <img data-admin-qr-preview={m} alt="" style={{ display: 'none', maxWidth: '100%', maxHeight: 140, objectFit: 'contain' }} />
                      </>
                    )}
                </div>
              </div>
            ))}
          </div>
          <div style={{ marginTop: 12 }}>
            <div style={{ fontSize: 12.5, color: 'var(--text-secondary, #9aa6b2)', marginBottom: 6 }}>付款提示文案</div>
            <input id="pay_note" defaultValue={q.pay_note ?? ''} placeholder="扫码付款后点击「我已完成付款」，管理员核对后自动加币。" style={input} />
          </div>
          <div style={{ marginTop: 12, display: 'flex', gap: 8, alignItems: 'center' }}>
            <button type="button" data-admin="payment-qr-save" style={{ height: 34, padding: '0 16px', border: 0, borderRadius: 8, background: '#e6007a', color: '#fff', fontWeight: 600, cursor: 'pointer' }}>保存收款设置</button>
            <span id="admin-msg" style={{ fontSize: 12.5, color: '#6b6b76' }} />
          </div>
        </Card>

        <Card
          title={`待确认订单${orders.length ? `（${orders.length}）` : ''}`}
          extra={
            <span style={{ display: 'flex', gap: 6 }}>
              <a href="/admin?tab=payments" style={{ fontSize: 12.5, color: '#d1006e', textDecoration: 'none' }}>待确认</a>
              <a href="/admin?tab=payments&status=all" style={{ fontSize: 12.5, color: '#6b6b76', textDecoration: 'none' }}>全部</a>
            </span>
          }
        >
          <Table
            head={['订单', '用户', '金额', '币', '方式', '状态', '创建时间', '操作']}
            rows={orders.map((o: any) => [
              <span key="id" style={{ fontFamily: 'monospace', fontSize: 11.5 }}>{String(o.id).slice(0, 12)}…</span>,
              o.user,
              `¥${Number(o.price).toFixed(2)}`,
              String(o.coins),
              o.method === 'alipay' ? '支付宝' : o.method === 'wechat' ? '微信' : '—',
              o.status === 'paid' ? '已到账' : o.status === 'claimed' ? '待确认' : o.status === 'cancelled' ? '已取消' : '待付款',
              String(o.createdAt ?? '').slice(0, 16).replace('T', ' '),
              o.status === 'claimed' || o.status === 'pending' ? (
                <span key="op" style={{ display: 'flex', gap: 6 }}>
                  <button type="button" data-admin="payment-confirm" data-id={o.id} style={{ height: 28, padding: '0 10px', border: 0, borderRadius: 6, background: '#1a8f4c', color: '#fff', fontSize: 12, cursor: 'pointer' }}>确认到账</button>
                  <button type="button" data-admin="payment-reject" data-id={o.id} style={{ height: 28, padding: '0 10px', border: '1px solid var(--border)', borderRadius: 6, background: 'var(--bg-secondary)', color: '#c62828', fontSize: 12, cursor: 'pointer' }}>驳回</button>
                </span>
              ) : '—',
            ])}
          />
          <div style={{ marginTop: 10, fontSize: 12, color: 'var(--text-secondary, #9aa6b2)' }}>
            用户扫码转账后会在前台点「我已完成付款」，订单进入「待确认」；核对账单后点「确认到账」即入账。
          </div>
        </Card>
      </>,
    );
  }

  // ---------------------------------------------------------------- 审计
  if (tab === 'audit') {
    const logs = pickList(data.audit);
    return shell(
      <Card
        title={`审计日志（${logs.length}）`}
        extra={<input id="admin-audit-filter" placeholder="筛选操作者 / 动作 / 目标" defaultValue="" style={{ ...btn, height: 30, width: 240, cursor: 'text' }} />}
      >
        <Table
          head={['时间', '操作者', '动作', '目标', '详情']}
          rows={logs.map((l: any) => [
            fmt(l.createdAt ?? l.created_at),
            l.actorId ?? l.actor_id ?? '—',
            l.action ?? '—',
            typeof l.target === 'string' ? l.target : JSON.stringify(l.target ?? '—'),
            <span key="d" style={{ wordBreak: 'break-all', opacity: 0.85 }}>
              {(() => {
                const value = l.detail ?? '';
                const text = typeof value === 'string' ? value : JSON.stringify(value);
                return <span title={text}>{(text || '').slice(0, 90)}</span>;
              })()}
            </span>,
          ])}
        />
      </Card>,
    );
  }

  return shell(<div style={{ ...box, fontSize: 13 }}>未知分区：{tab}</div>);
}
