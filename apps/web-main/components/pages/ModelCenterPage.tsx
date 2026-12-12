'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { RefreshCw, Search, X, Sparkles, ArrowRight, Image as ImageIcon } from 'lucide-react';

type SampleEntry = {
  url: string;
  width?: number | null;
  height?: number | null;
  ratioMatch34?: boolean;
  sec?: number;
};

type BarPoint = {
  ok: boolean;
  at: string | null;
  sec: number | null;
};

type ModelHealthItem = {
  id: string;
  name: string;
  category: 'image' | 'video' | 'audio' | 'text';
  priceCredits?: number;
  supportsRef?: boolean;
  route?: string;
  total: number;
  succeeded: number;
  successRate: number | null;
  avgDurationSec: number | null;
  lastTaskAt: string | null;
  health: 'normal' | 'fluctuating' | 'abnormal' | 'insufficient';
  bars: BarPoint[];
  samples?: {
    tags?: string[];
    t2i?: SampleEntry;
    combo?: SampleEntry;
  } | null;
};

type HealthResponse = {
  ok: boolean;
  updatedAt: string;
  summary: { total: number; normal: number; fluctuating: number; abnormal: number; insufficient: number };
  models: ModelHealthItem[];
};

const HEALTH_META = {
  normal: { label: '正常', color: '#16a34a', bg: '#dcfce7', sub: '成功率 ≥95%' },
  fluctuating: { label: '波动', color: '#d97706', bg: '#fef3c7', sub: '成功率 80%–95%' },
  abnormal: { label: '异常', color: '#dc2626', bg: '#fee2e2', sub: '成功率低于 80%' },
  insufficient: { label: '数据不足', color: '#6b7280', bg: '#f3f4f6', sub: '少于 5 条样本' },
} as const;

const CAT_LABEL: Record<string, string> = {
  all: '全部',
  image: '图片',
  video: '视频',
  text: '文本',
  audio: '音频',
};

function formatDuration(sec: number | null): string {
  if (sec === null || !Number.isFinite(sec)) return '—';
  if (sec < 60) return `平均 ${sec.toFixed(1)} 秒`;
  const m = Math.floor(sec / 60);
  const s = Math.round(sec % 60);
  return `平均 ${m} 分 ${s} 秒`;
}

function formatRelative(iso: string | null): string {
  if (!iso) return '暂无任务';
  const diff = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
  if (diff < 60) return '刚刚';
  if (diff < 3600) return `最近任务 ${Math.floor(diff / 60)} 分钟前`;
  if (diff < 86400) return `最近任务 ${Math.floor(diff / 3600)} 小时前`;
  return `最近任务 ${Math.floor(diff / 86400)} 天前`;
}

function formatBeijingTime(iso: string | null): string {
  if (!iso) return '时间未知';
  try {
    const d = new Date(iso);
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    const hh = String(d.getHours()).padStart(2, '0');
    const mi = String(d.getMinutes()).padStart(2, '0');
    return `${mm}/${dd} ${hh}:${mi} 北京时间`;
  } catch {
    return '时间未知';
  }
}

function UptimeStrip({ bars }: { bars: BarPoint[] }) {
  const slots = 50;
  const padCount = Math.max(0, slots - bars.length);
  const [hoverIdx, setHoverIdx] = React.useState<number | null>(null);

  const activeBar = hoverIdx !== null && hoverIdx >= padCount ? bars[hoverIdx - padCount] : null;
  const barIndex = hoverIdx !== null && hoverIdx >= padCount ? hoverIdx - padCount : -1;

  // Build 9-item neighborhood centered on barIndex
  const neighborhood: Array<{ ok: boolean | null; center: boolean }> = [];
  if (barIndex >= 0) {
    for (let offset = -4; offset <= 4; offset += 1) {
      const idx = barIndex + offset;
      neighborhood.push({
        ok: idx >= 0 && idx < bars.length ? bars[idx].ok : null,
        center: offset === 0,
      });
    }
  }

  // Horizontal anchor percentage clamped so popover stays inside card
  const anchorPct = hoverIdx !== null ? Math.min(82, Math.max(18, ((hoverIdx + 0.5) / slots) * 100)) : 50;

  return (
    <div
      style={{ position: 'relative', padding: '4px 0' }}
      onMouseLeave={() => setHoverIdx(null)}
      onClick={(e) => e.stopPropagation()}
    >
      <div style={{ display: 'grid', gridTemplateColumns: `repeat(${slots}, 1fr)`, gap: 1.5, height: 16, alignItems: 'center' }}>
        {Array.from({ length: slots }).map((_, slotIdx) => {
          const isReal = slotIdx >= padCount;
          const pt = isReal ? bars[slotIdx - padCount] : null;
          const dist = hoverIdx !== null && isReal ? Math.abs(slotIdx - hoverIdx) : 99;
          const scaleY = !isReal ? 1 : dist === 0 ? 1.85 : dist === 1 ? 1.45 : dist === 2 ? 1.18 : 1;
          const bg = !pt ? 'rgba(156,163,175,0.18)' : pt.ok ? '#16a34a' : '#ef4444';
          return (
            <span
              key={slotIdx}
              onMouseEnter={() => { if (isReal) setHoverIdx(slotIdx); else setHoverIdx(null); }}
              style={{
                display: 'block',
                height: 12,
                borderRadius: 2,
                background: bg,
                transform: `scaleY(${scaleY})`,
                transition: 'transform 0.12s ease',
                cursor: isReal ? 'pointer' : 'default',
                position: 'relative',
                zIndex: dist === 0 ? 3 : dist === 1 ? 2 : 1,
              }}
            />
          );
        })}
      </div>

      {activeBar ? (
        <div
          style={{
            position: 'absolute',
            left: `${anchorPct}%`,
            top: 'calc(100% + 6px)',
            transform: 'translateX(-50%)',
            zIndex: 40,
            width: 210,
            background: 'var(--bg-elevated, var(--bg-card, #161616))',
            borderRadius: 10,
            border: '1px solid #e5e7eb',
            boxShadow: '0 10px 28px rgba(15, 23, 42, 0.16)',
            padding: '10px 12px',
            pointerEvents: 'none',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 }}>
            <span
              style={{
                fontSize: 11.5,
                fontWeight: 600,
                padding: '2px 8px',
                borderRadius: 6,
                background: activeBar.ok ? '#dcfce7' : '#fee2e2',
                color: activeBar.ok ? '#15803d' : '#dc2626',
              }}
            >
              {activeBar.ok ? '成功' : '失败'}
            </span>
            <span style={{ fontSize: 11, color: '#6b7280' }}>
              {activeBar.sec !== null ? `耗时 ${activeBar.sec} 秒` : `第 ${barIndex + 1} 条`}
            </span>
          </div>
          <div style={{ fontSize: 12.5, fontWeight: 650, color: '#111827', marginBottom: 8 }}>
            {formatBeijingTime(activeBar.at)}
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(9, 1fr)', gap: 3, marginBottom: 5 }}>
            {neighborhood.map((n, i) => (
              <span
                key={i}
                style={{
                  height: 11,
                  borderRadius: 3,
                  background: n.ok === null ? '#e5e7eb' : n.ok ? '#16a34a' : '#ef4444',
                  outline: n.center ? '2px solid #111827' : 'none',
                  outlineOffset: 1,
                }}
              />
            ))}
          </div>
          <div style={{ fontSize: 10.5, color: '#9ca3af' }}>前后 9 条，中间是这一条</div>
        </div>
      ) : null}
    </div>
  );
}

function DotMatrix({ count, color }: { count: number; color: string }) {
  const dots = Math.min(24, Math.max(0, count));
  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(6, 7px)', gap: 3, alignContent: 'center' }}>
      {Array.from({ length: Math.max(6, Math.ceil(dots / 6) * 6) }).map((_, i) => (
        <span
          key={i}
          style={{
            width: 7,
            height: 7,
            borderRadius: 2,
            background: i < dots ? color : 'rgba(156,163,175,0.22)',
          }}
        />
      ))}
    </div>
  );
}

export function ModelCenterPage() {
  const router = useRouter();
  const [data, setData] = React.useState<HealthResponse | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState('');
  const [search, setSearch] = React.useState('');
  const [category, setCategory] = React.useState<'all' | 'image' | 'video' | 'text'>('all');
  const [healthFilter, setHealthFilter] = React.useState<'all' | 'normal' | 'fluctuating' | 'abnormal' | 'insufficient'>('all');
  const [selected, setSelected] = React.useState<ModelHealthItem | null>(null);
  const [lightbox, setLightbox] = React.useState<{ url: string; caption: string } | null>(null);
  const [countdown, setCountdown] = React.useState(30);

  const load = React.useCallback(async () => {
    try {
      const res = await fetch('/api/generate/model-health', { credentials: 'include' });
      const json = (await res.json().catch(() => null)) as HealthResponse & { error?: string } | null;
      if (!res.ok || !json?.ok) throw new Error(json?.error || `HTTP ${res.status}`);
      setData(json);
      setError('');
      setCountdown(30);
      setSelected((prev) => {
        if (!prev) return json.models.find((m) => m.samples?.t2i || m.samples?.combo) || json.models[0] || null;
        return json.models.find((m) => m.id === prev.id) || prev;
      });
    } catch (e) {
      setError(e instanceof Error ? e.message : '加载失败');
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    void load();
  }, [load]);

  React.useEffect(() => {
    const timer = setInterval(() => {
      setCountdown((c) => {
        if (c <= 1) {
          void load();
          return 30;
        }
        return c - 1;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [load]);

  React.useEffect(() => {
    if (!lightbox) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setLightbox(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [lightbox]);

  const models = data?.models || [];
  const counts = React.useMemo(() => {
    const c = { all: models.length, image: 0, video: 0, text: 0 };
    for (const m of models) {
      if (m.category === 'image') c.image += 1;
      else if (m.category === 'video') c.video += 1;
      else if (m.category === 'text') c.text += 1;
    }
    return c;
  }, [models]);

  const filtered = React.useMemo(() => {
    const kw = search.trim().toLowerCase();
    return models.filter((m) => {
      if (category !== 'all' && m.category !== category) return false;
      if (healthFilter !== 'all' && m.health !== healthFilter) return false;
      if (kw && !m.name.toLowerCase().includes(kw) && !m.id.toLowerCase().includes(kw)) return false;
      return true;
    });
  }, [models, category, healthFilter, search]);

  const useModelNow = (m: ModelHealthItem) => {
    if (m.category === 'video') {
      router.push('/generate?type=video');
      return;
    }
    try {
      window.sessionStorage.setItem('wangpai.ec.pickModel', m.name);
    } catch { /* ignore */ }
    router.push('/ecommerce');
  };

  const summary = data?.summary || { total: 0, normal: 0, fluctuating: 0, abnormal: 0, insufficient: 0 };
  const updatedTime = data?.updatedAt
    ? new Date(data.updatedAt).toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit', hour12: false })
    : '--:--';

  return (
    <div style={{ padding: '18px 22px 32px', maxWidth: 1600, margin: '0 auto', color: 'var(--text-primary, #111827)' }}>
      {/* Header */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12, marginBottom: 16 }}>
        <div>
          <h1 style={{ fontSize: 20, fontWeight: 700, margin: 0, lineHeight: 1.3 }}>模型中心</h1>
          <div style={{ fontSize: 12.5, color: 'var(--text-secondary, #6b7280)', marginTop: 4 }}>
            实时统计每个模型最近 50 条任务成功率与平均耗时 · 点击任意模型卡片查看同题实测样图
          </div>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <span style={{ fontSize: 12, color: 'var(--text-secondary, #6b7280)', display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <span style={{ width: 7, height: 7, borderRadius: '50%', background: '#16a34a', display: 'inline-block' }} />
            更新于 {updatedTime} · {countdown} 秒后刷新
          </span>
          <button
            type="button"
            onClick={() => void load()}
            style={{
              height: 32,
              padding: '0 12px',
              borderRadius: 8,
              border: '1px solid var(--border-subtle, #e5e7eb)',
              background: 'var(--bg-card, #fff)',
              color: 'var(--text-primary, #111827)',
              fontSize: 12.5,
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              cursor: 'pointer',
            }}
          >
            <RefreshCw size={13} />
            刷新
          </button>
        </div>
      </div>

      {/* 4 KPI Summary Cards */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: 12, marginBottom: 16 }}>
        {(['normal', 'fluctuating', 'abnormal', 'insufficient'] as const).map((k) => {
          const meta = HEALTH_META[k];
          const val = summary[k];
          const active = healthFilter === k;
          return (
            <button
              key={k}
              type="button"
              onClick={() => setHealthFilter((prev) => (prev === k ? 'all' : k))}
              style={{
                textAlign: 'left',
                padding: '14px 16px',
                borderRadius: 12,
                background: 'var(--bg-card, #fff)',
                border: active ? `1.5px solid ${meta.color}` : '1px solid var(--border-subtle, #e5e7eb)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 12,
                cursor: 'pointer',
              }}
            >
              <div>
                <div style={{ fontSize: 12, color: 'var(--text-secondary, #6b7280)', display: 'flex', alignItems: 'center', gap: 6 }}>
                  <span style={{ width: 6, height: 6, borderRadius: '50%', background: meta.color }} />
                  {meta.label}
                </div>
                <div style={{ fontSize: 28, fontWeight: 700, color: meta.color, lineHeight: 1.25, marginTop: 4 }}>{val}</div>
                <div style={{ fontSize: 11.5, color: 'var(--text-secondary, #9ca3af)', marginTop: 2 }}>{meta.sub}</div>
              </div>
              <DotMatrix count={val} color={meta.color} />
            </button>
          );
        })}
      </div>

      {/* Search & Category Tabs */}
      <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 10, marginBottom: 16 }}>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            height: 36,
            padding: '0 12px',
            borderRadius: 10,
            border: '1px solid var(--border-subtle, #e5e7eb)',
            background: 'var(--bg-card, #fff)',
            minWidth: 240,
          }}
        >
          <Search size={14} style={{ color: '#9ca3af' }} />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="搜索模型名称或 ID…"
            style={{
              border: 0,
              outline: 'none',
              background: 'transparent',
              fontSize: 13,
              color: 'var(--text-primary, #111827)',
              width: '100%',
            }}
          />
        </div>
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          {(['all', 'image', 'video', 'text'] as const).map((cat) => {
            const on = category === cat;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setCategory(cat)}
                style={{
                  height: 36,
                  padding: '0 16px',
                  borderRadius: 10,
                  border: on ? '1px solid #fbcfe8' : '1px solid var(--border-subtle, #e5e7eb)',
                  background: on ? 'rgba(255, 47, 146, 0.14)' : 'var(--bg-card, #fff)',
                  color: on ? '#9d174d' : 'var(--text-secondary, #4b5563)',
                  fontWeight: on ? 600 : 500,
                  fontSize: 13,
                  cursor: 'pointer',
                }}
              >
                {CAT_LABEL[cat]} {counts[cat]}
              </button>
            );
          })}
          {healthFilter !== 'all' ? (
            <button
              type="button"
              onClick={() => setHealthFilter('all')}
              style={{
                height: 36,
                padding: '0 12px',
                borderRadius: 10,
                border: '1px dashed #d1d5db',
                background: 'transparent',
                color: '#6b7280',
                fontSize: 12,
                cursor: 'pointer',
              }}
            >
              清除状态筛选 ×
            </button>
          ) : null}
        </div>
      </div>

      {error ? (
        <div style={{ padding: 14, borderRadius: 10, background: 'rgba(239, 68, 68, 0.12)', border: '1px solid rgba(239, 68, 68, 0.3)', color: '#f87171', marginBottom: 14, fontSize: 13 }}>
          {error}
        </div>
      ) : null}

      {/* Main Split: Model Grid + Right Sample Drawer */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: selected ? 'minmax(0, 1fr) 390px' : 'minmax(0, 1fr)',
          gap: 16,
          alignItems: 'start',
        }}
      >
        {/* Model Grid */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(265px, 1fr))', gap: 12 }}>
          {loading ? (
            <div style={{ gridColumn: '1 / -1', padding: 40, textAlign: 'center', color: '#9ca3af' }}>正在加载模型状态…</div>
          ) : !filtered.length ? (
            <div style={{ gridColumn: '1 / -1', padding: 40, textAlign: 'center', color: '#9ca3af' }}>没有匹配的模型</div>
          ) : (
            filtered.map((m) => {
              const meta = HEALTH_META[m.health];
              const isSelected = selected?.id === m.id;
              const hasSamples = Boolean(m.samples?.t2i || m.samples?.combo);
              return (
                <article
                  key={m.id}
                  onClick={() => setSelected(m)}
                  style={{
                    background: 'var(--bg-card, #fff)',
                    borderRadius: 12,
                    border: isSelected ? '1.5px solid #ff2f92' : '1px solid var(--border-subtle, #e5e7eb)',
                    boxShadow: isSelected ? '0 4px 18px rgba(255,47,146,0.12)' : 'none',
                    padding: '13px 14px',
                    cursor: 'pointer',
                    transition: 'border-color 0.15s, box-shadow 0.15s',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 8,
                  }}
                >
                  {/* Top: Name + Sample badge */}
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
                    <div
                      title={m.name}
                      style={{
                        fontSize: 13.5,
                        fontWeight: 650,
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {m.name}
                    </div>
                    {hasSamples ? (
                      <span
                        style={{
                          flexShrink: 0,
                          fontSize: 11,
                          padding: '2px 7px',
                          borderRadius: 99,
                          background: 'rgba(255, 47, 146, 0.14)',
                          color: '#be185d',
                          border: '1px solid #fbcfe8',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 3,
                        }}
                      >
                        <ImageIcon size={10} />
                        看样图
                      </span>
                    ) : null}
                  </div>

                  {/* Middle: Rate + Avg Duration */}
                  <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 8 }}>
                    <div style={{ display: 'flex', alignItems: 'baseline', gap: 6 }}>
                      <span style={{ fontSize: 22, fontWeight: 750, color: m.successRate !== null ? 'var(--text-primary, #111827)' : '#9ca3af' }}>
                        {m.successRate !== null ? `${m.successRate}%` : '—'}
                      </span>
                      <span style={{ fontSize: 11.5, color: '#9ca3af' }}>
                        {m.succeeded}/{m.total}
                      </span>
                    </div>
                    <span style={{ fontSize: 11.5, color: 'var(--text-secondary, #6b7280)' }}>{formatDuration(m.avgDurationSec)}</span>
                  </div>

                  {/* 50-bar Uptime Strip with wave hover & detail tooltip */}
                  <UptimeStrip bars={m.bars} />

                  {/* Bottom: Status pill + Category + Last task */}
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6, marginTop: 2 }}>
                    <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                      <span
                        style={{
                          fontSize: 11,
                          padding: '2px 7px',
                          borderRadius: 99,
                          background: meta.bg,
                          color: meta.color,
                          fontWeight: 600,
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 4,
                        }}
                      >
                        <span style={{ width: 5, height: 5, borderRadius: '50%', background: meta.color }} />
                        {meta.label}
                      </span>
                      <span style={{ fontSize: 11.5, color: '#9ca3af' }}>{CAT_LABEL[m.category] || m.category}</span>
                      {m.priceCredits !== undefined ? (
                        <span style={{ fontSize: 11.5, color: '#7c3aed', fontWeight: 500 }}>{m.priceCredits}币</span>
                      ) : null}
                    </div>
                    <span style={{ fontSize: 11, color: '#9ca3af', whiteSpace: 'nowrap' }}>{formatRelative(m.lastTaskAt)}</span>
                  </div>
                </article>
              );
            })
          )}
        </div>

        {/* Right Side Sample Preview Drawer */}
        {selected ? (
          <aside
            style={{
              position: 'sticky',
              top: 72,
              background: 'var(--bg-card, #fff)',
              borderRadius: 14,
              border: '1px solid var(--border-subtle, #e5e7eb)',
              boxShadow: '0 8px 30px rgba(15, 23, 42, 0.08)',
              padding: 16,
              display: 'flex',
              flexDirection: 'column',
              gap: 14,
            }}
          >
            {/* Drawer Header */}
            <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 8 }}>
              <div style={{ minWidth: 0 }}>
                <div style={{ fontSize: 15.5, fontWeight: 700, wordBreak: 'break-word' }}>{selected.name}</div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 6 }}>
                  <span
                    style={{
                      fontSize: 11,
                      padding: '2px 8px',
                      borderRadius: 99,
                      background: HEALTH_META[selected.health].bg,
                      color: HEALTH_META[selected.health].color,
                      fontWeight: 600,
                    }}
                  >
                    ● {HEALTH_META[selected.health].label}
                    {selected.successRate !== null ? ` · ${selected.successRate}%` : ''}
                  </span>
                  {selected.priceCredits !== undefined ? (
                    <span style={{ fontSize: 11, padding: '2px 8px', borderRadius: 99, background: '#f5f3ff', color: '#6d28d9', fontWeight: 600 }}>
                      {selected.priceCredits} 币/张
                    </span>
                  ) : null}
                  {selected.category === 'image' ? (
                    <span
                      style={{
                        fontSize: 11,
                        padding: '2px 8px',
                        borderRadius: 99,
                        background: selected.supportsRef === false ? '#fef3c7' : '#eff6ff',
                        color: selected.supportsRef === false ? '#92400e' : '#1d4ed8',
                      }}
                    >
                      {selected.supportsRef === false ? '仅文生图' : '支持参考图'}
                    </span>
                  ) : null}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelected(null)}
                aria-label="关闭预览"
                style={{
                  width: 28,
                  height: 28,
                  borderRadius: 8,
                  border: '1px solid var(--border-subtle, #e5e7eb)',
                  background: 'transparent',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  color: '#6b7280',
                  flexShrink: 0,
                }}
              >
                <X size={14} />
              </button>
            </div>

            {/* Capability Tags */}
            {selected.samples?.tags?.length ? (
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                {selected.samples.tags.map((t) => (
                  <span
                    key={t}
                    style={{
                      fontSize: 11.5,
                      padding: '3px 9px',
                      borderRadius: 6,
                      background: 'var(--bg-secondary, #f3f4f6)',
                      color: 'var(--text-secondary, #4b5563)',
                    }}
                  >
                    {t}
                  </span>
                ))}
              </div>
            ) : null}

            {/* Real Benchmark Samples */}
            <div>
              <div style={{ fontSize: 12.5, fontWeight: 650, marginBottom: 8, display: 'flex', alignItems: 'center', gap: 5 }}>
                <Sparkles size={13} style={{ color: '#ff2f92' }} />
                同题实测样图（点击放大）
              </div>
              {selected.samples?.t2i || selected.samples?.combo ? (
                <div style={{ display: 'grid', gridTemplateColumns: selected.samples.t2i && selected.samples.combo ? '1fr 1fr' : '1fr', gap: 10 }}>
                  {selected.samples.t2i ? (
                    <div style={{ border: '1px solid var(--border-subtle, #e5e7eb)', borderRadius: 10, overflow: 'hidden', background: 'var(--bg-secondary, #fafafa)' }}>
                      <div style={{ fontSize: 11.5, fontWeight: 600, padding: '6px 8px', borderBottom: '1px solid #f0f0f3', color: '#374151' }}>
                        文生图 3:4
                      </div>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={selected.samples.t2i.url}
                        alt={`${selected.name} 文生图实测`}
                        onClick={() => setLightbox({ url: selected.samples!.t2i!.url, caption: `${selected.name} · 文生图 3:4 实测样图` })}
                        style={{ width: '100%', aspectRatio: '3/4', objectFit: 'cover', display: 'block', cursor: 'zoom-in', background: '#111' }}
                      />
                      <div style={{ padding: '5px 8px', fontSize: 11, color: '#6b7280', display: 'flex', justifyContent: 'space-between' }}>
                        <span>{selected.samples.t2i.width || '?'}×{selected.samples.t2i.height || '?'}</span>
                        <span>{selected.samples.t2i.sec ? `${selected.samples.t2i.sec}s` : ''}</span>
                      </div>
                    </div>
                  ) : null}
                  {selected.samples.combo ? (
                    <div style={{ border: '1px solid var(--border-subtle, #e5e7eb)', borderRadius: 10, overflow: 'hidden', background: 'var(--bg-secondary, #fafafa)' }}>
                      <div style={{ fontSize: 11.5, fontWeight: 600, padding: '6px 8px', borderBottom: '1px solid #f0f0f3', color: '#374151' }}>
                        A+B 套装 3:4
                      </div>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={selected.samples.combo.url}
                        alt={`${selected.name} 双图套装实测`}
                        onClick={() => setLightbox({ url: selected.samples!.combo!.url, caption: `${selected.name} · A+B 双图套装 3:4 实测样图` })}
                        style={{ width: '100%', aspectRatio: '3/4', objectFit: 'cover', display: 'block', cursor: 'zoom-in', background: '#111' }}
                      />
                      <div style={{ padding: '5px 8px', fontSize: 11, color: '#6b7280', display: 'flex', justifyContent: 'space-between' }}>
                        <span>{selected.samples.combo.width || '?'}×{selected.samples.combo.height || '?'}</span>
                        <span>{selected.samples.combo.sec ? `${selected.samples.combo.sec}s` : ''}</span>
                      </div>
                    </div>
                  ) : null}
                </div>
              ) : (
                <div
                  style={{
                    padding: '24px 12px',
                    borderRadius: 10,
                    background: 'var(--bg-secondary, #f9fafb)',
                    border: '1px dashed var(--border-subtle, #e5e7eb)',
                    textAlign: 'center',
                    fontSize: 12,
                    color: '#9ca3af',
                  }}
                >
                  该模型暂未收录实测样图
                </div>
              )}

              {/* Show A+B reference thumbnails when combo sample exists */}
              {selected.samples?.combo ? (
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 10, padding: 8, borderRadius: 8, background: 'var(--bg-secondary, #f9fafb)' }}>
                  <span style={{ fontSize: 11, color: '#6b7280', flexShrink: 0 }}>套装原图：</span>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src="/model-samples/combo-ref-a.jpg"
                    alt="原图 A"
                    onClick={() => setLightbox({ url: '/model-samples/combo-ref-a.jpg', caption: '套装测试原图 A（主品：车载腰靠）' })}
                    style={{ width: 34, height: 34, borderRadius: 5, objectFit: 'cover', cursor: 'zoom-in', border: '1px solid #e5e7eb' }}
                  />
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src="/model-samples/combo-ref-b.jpg"
                    alt="原图 B"
                    onClick={() => setLightbox({ url: '/model-samples/combo-ref-b.jpg', caption: '套装测试原图 B（辅品：车载头枕）' })}
                    style={{ width: 34, height: 34, borderRadius: 5, objectFit: 'cover', cursor: 'zoom-in', border: '1px solid #e5e7eb' }}
                  />
                  <span style={{ fontSize: 11, color: '#9ca3af' }}>腰靠(A) + 头枕(B)</span>
                </div>
              ) : null}
            </div>

            {/* CTA */}
            <button
              type="button"
              onClick={() => useModelNow(selected)}
              style={{
                width: '100%',
                height: 40,
                borderRadius: 10,
                border: 0,
                background: 'linear-gradient(135deg, #ff2f92, #ff5aa9)',
                color: '#fff',
                fontSize: 13.5,
                fontWeight: 600,
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 6,
              }}
            >
              使用此模型去生图
              <ArrowRight size={15} />
            </button>
          </aside>
        ) : null}
      </div>

      {/* Lightbox */}
      {lightbox ? (
        <div
          role="dialog"
          aria-label="放大查看样图"
          onClick={() => setLightbox(null)}
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 4000,
            background: 'rgba(0,0,0,0.85)',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 24,
            gap: 10,
          }}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={lightbox.url}
            alt={lightbox.caption}
            onClick={(e) => e.stopPropagation()}
            style={{ maxWidth: '92vw', maxHeight: '84vh', objectFit: 'contain', borderRadius: 8 }}
          />
          <div style={{ color: '#e5e7eb', fontSize: 13 }}>{lightbox.caption}（点击空白或按 Esc 关闭）</div>
        </div>
      ) : null}
    </div>
  );
}
