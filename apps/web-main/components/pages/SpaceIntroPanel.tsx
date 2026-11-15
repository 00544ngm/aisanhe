'use client';

import * as React from 'react';
import { PARTICLE_DEFAULTS, PARTICLE_PRESETS, type ParticleConfig } from './particle-assets';
import { CanvasIntroParticles } from './CanvasIntroParticles';

/**
 * 管理台 → 空间动画
 *
 * 把《文字粒子化调节台.html》里那套滑杆搬进后台：
 * 参数存到 site_settings 的 `space_intro` 键，前台空间页读它来渲染粒子字标。
 */

const SLIDERS: Array<[keyof ParticleConfig, string, number, number, number]> = [
  ['count', '粒子数量', 1500, 16000, 500],
  ['size', '粒子大小', 0.5, 3.5, 0.1],
  ['scale', '整体大小', 0.5, 1.3, 0.05],
  ['float', '漂浮幅度', 0, 6, 0.5],
  ['jit', '尘埃感', 0, 12, 0.5],
  ['spring', '回弹速度', 0.01, 0.2, 0.01],
  ['mr', '鼠标半径', 30, 250, 10],
  ['mf', '鼠标力度', 0, 15, 0.5],
  ['alpha', '透明度', 0.2, 1, 0.05],
  ['tgap', '文字与字标间距', 10, 160, 5],
  ['dur', '入场时长', 300, 3000, 100],
  ['ld', '逐行延迟', 0, 1500, 50],
  ['rnd', '随机错峰', 0, 1, 0.05],
  ['gamma', '图片取点对比度', 0.4, 4, 0.1],
];

const COLORS = ['墨黑', '粉紫蓝', '金橙', '青蓝', '纯白'];
const ENTRIES = ['飞入聚拢', '扫描显现', '中心爆开', '底部升起', '顶部落下', '星尘渐显'];
const TPOS: Array<[ParticleConfig['tpos'], string]> = [
  ['below', '字标下方'],
  ['above', '字标上方'],
  ['right', '字标右侧'],
];

/** 节点连线端口效果（取自《节点连接口效果调节台.html》） */
export type WireConfig = {
  lz: number; rz: number; follow: number; mag: number;
  glow: number; fade: number; ps: number; acc: string; drag: number;
};

const WIRE_DEFAULTS: WireConfig = {
  lz: 170, rz: 220, follow: 0.14, mag: 0.25, glow: 18, fade: 0.18, ps: 20, acc: '#e0409a', drag: 1,
};

const WIRE_SLIDERS: Array<[keyof WireConfig, string, number, number, number]> = [
  ['lz', '左侧触发范围', 60, 260, 10],
  ['rz', '右侧触发范围', 60, 300, 10],
  ['follow', '跟随缓动', 0.05, 0.5, 0.01],
  ['mag', '磁吸强度', 0, 0.6, 0.05],
  ['glow', '光晕强度', 0, 40, 2],
  ['fade', '淡入速度', 0.05, 0.5, 0.01],
  ['ps', '端口大小', 12, 30, 1],
];

const WIRE_COLORS: Array<[string, string]> = [
  ['粉', '#e0409a'],
  ['蓝', '#4a8cff'],
  ['绿', '#2fd08a'],
  ['橙', '#ff9f3d'],
];

type Saved = { enabled: boolean; config: ParticleConfig };

export function SpaceIntroPanel() {
  const [cfg, setCfg] = React.useState<ParticleConfig>({ ...PARTICLE_DEFAULTS, color: 4 });
  const [wire, setWire] = React.useState<WireConfig>({ ...WIRE_DEFAULTS });
  const [enabled, setEnabled] = React.useState(true);
  const [loading, setLoading] = React.useState(true);
  const [saving, setSaving] = React.useState(false);
  const [msg, setMsg] = React.useState('');
  const [previewCfg, setPreviewCfg] = React.useState<ParticleConfig>(cfg);
  const [replay, setReplay] = React.useState(0);

  // 预览防抖：拖滑杆时不要每帧重建 9000 个粒子
  React.useEffect(() => {
    const t = setTimeout(() => setPreviewCfg(cfg), 500);
    return () => clearTimeout(t);
  }, [cfg]);

  const setLine = (i: 0 | 1 | 2, patch: Record<string, unknown>) => {
    setCfg((c) => ({ ...c, ...patch } as ParticleConfig));
  };

  React.useEffect(() => {
    void (async () => {
      try {
        const r = await fetch('/api/admin/content/site-settings', { credentials: 'include' });
        if (!r.ok) {
          setMsg(`读取失败（HTTP ${r.status}）`);
          return;
        }
        const data = await r.json();
        const row = (data.settings || []).find((s: { key: string }) => s.key === 'space_intro');
        if (row?.value) {
          const raw = typeof row.value === 'string' ? JSON.parse(row.value) : row.value;
          const saved = (typeof raw === 'string' ? JSON.parse(raw) : raw) as Saved;
          if (saved?.config) setCfg({ ...PARTICLE_DEFAULTS, ...saved.config });
          if (typeof saved?.enabled === 'boolean') setEnabled(saved.enabled);
        }
        const wireRow = (data.settings || []).find((s: { key: string }) => s.key === 'node_wire');
        if (wireRow?.value) {
          const raw = typeof wireRow.value === 'string' ? JSON.parse(wireRow.value) : wireRow.value;
          const saved = (typeof raw === 'string' ? JSON.parse(raw) : raw) as WireConfig;
          if (saved && typeof saved === 'object') setWire({ ...WIRE_DEFAULTS, ...saved });
        }
      } catch (e) {
        setMsg(`读取异常：${e instanceof Error ? e.message : String(e)}`);
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  const save = async () => {
    setSaving(true);
    setMsg('');
    try {
      const r = await fetch('/api/admin/content/site-settings', {
        method: 'PUT',
        credentials: 'include',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ settings: { space_intro: { enabled, config: cfg }, node_wire: wire } }),
      });
      setMsg(r.ok ? '已保存，前台刷新即可看到效果' : `保存失败（HTTP ${r.status}）`);
    } catch (e) {
      setMsg(`保存异常：${e instanceof Error ? e.message : String(e)}`);
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <div style={{ padding: 20, color: 'var(--text-secondary, #9a9a9a)' }}>正在读取配置…</div>;

  return (
    <div style={{ display: 'grid', gap: 16, maxWidth: 880 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
        <label style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontWeight: 600 }}>
          <input type="checkbox" checked={enabled} onChange={(e) => setEnabled(e.target.checked)} />
          进入空间时播放粒子动画
        </label>
        <span style={{ color: 'var(--text-secondary, #9a9a9a)', fontSize: 12 }}>
          关掉后，空间页直接显示"空间已就绪"文字
        </span>
        <span style={{ flex: 1 }} />
        <button
          type="button"
          onClick={() => setCfg({ ...PARTICLE_DEFAULTS, color: 4 })}
          style={{ padding: '6px 14px', borderRadius: 8, cursor: 'pointer' }}
        >
          恢复默认
        </button>
        <button
          type="button"
          onClick={save}
          disabled={saving}
          style={{ padding: '6px 18px', borderRadius: 8, cursor: 'pointer', background: '#ff58ae', color: '#fff', border: 0, fontWeight: 600 }}
        >
          {saving ? '保存中…' : '保存'}
        </button>
      </div>

      {msg ? <div style={{ fontSize: 13, color: '#ff9ad0' }}>{msg}</div> : null}

      <section style={{ border: '1px solid var(--border, #2a3340)', borderRadius: 12, padding: 16 }}>
        <h3 style={{ margin: '0 0 12px', fontSize: 14 }}>文案（最多三行，每行单独调）</h3>
        <div style={{ display: 'grid', gap: 12 }}>
          {([0, 1, 2] as const).map((i) => {
            const t = String((cfg as unknown as Record<string, unknown>)[`t${i}`] ?? '');
            const s = Number((cfg as unknown as Record<string, unknown>)[`s${i}`] ?? 0);
            const l = Number((cfg as unknown as Record<string, unknown>)[`l${i}`] ?? 0);
            const wKey = `w${i}`;
            const w = String((cfg as unknown as Record<string, unknown>)[wKey] ?? '400');
            const g = Number((cfg as unknown as Record<string, unknown>)[`g${i}`] ?? 0);
            return (
              <div key={i} style={{ display: 'grid', gap: 6, paddingBottom: 10, borderBottom: '1px dashed var(--border, #2a3340)' }}>
                <label style={{ display: 'grid', gridTemplateColumns: '90px 1fr', alignItems: 'center', gap: 8 }}>
                  <span style={{ fontSize: 12, color: 'var(--text-secondary, #9a9a9a)' }}>第 {i + 1} 行</span>
                  <input
                    value={t}
                    placeholder={i === 0 ? 'AI' : '留空则不显示'}
                    onChange={(e) => setLine(i, { [`t${i}`]: e.target.value })}
                    style={{ padding: '7px 10px', borderRadius: 8, border: '1px solid var(--border, #2a3340)', background: 'transparent', color: 'inherit' }}
                  />
                </label>
                <div style={{ display: 'grid', gridTemplateColumns: '90px 1fr 56px 1fr 56px', gap: 8, alignItems: 'center' }}>
                  <span style={{ fontSize: 12, color: 'var(--text-secondary, #9a9a9a)' }}>字号 / 字距</span>
                  <input type="range" min={12} max={96} step={1} value={s} onChange={(e) => setLine(i, { [`s${i}`]: Number(e.target.value) })} />
                  <span style={{ fontSize: 12, textAlign: 'right' }}>{s}</span>
                  <input type="range" min={0} max={1} step={0.02} value={l} onChange={(e) => setLine(i, { [`l${i}`]: Number(e.target.value) })} />
                  <span style={{ fontSize: 12, textAlign: 'right' }}>{l}</span>
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: '90px 1fr 56px 1fr 56px', gap: 8, alignItems: 'center' }}>
                  <span style={{ fontSize: 12, color: 'var(--text-secondary, #9a9a9a)' }}>行距 / 字重</span>
                  <input type="range" min={0} max={40} step={2} value={g} onChange={(e) => setLine(i, { [`g${i}`]: Number(e.target.value) })} />
                  <span style={{ fontSize: 12, textAlign: 'right' }}>{g}</span>
                  <select
                    value={w}
                    onChange={(e) => setLine(i, { [`w${i}`]: e.target.value })}
                    style={{ gridColumn: '4 / 6', padding: '6px 8px', borderRadius: 8, border: '1px solid var(--border, #2a3340)', background: 'transparent', color: 'inherit' }}
                  >
                    <option value="300">细 300</option>
                    <option value="400">常规 400</option>
                    <option value="600">中粗 600</option>
                    <option value="700">粗 700</option>
                  </select>
                </div>
              </div>
            );
          })}
          <label style={{ display: 'grid', gridTemplateColumns: '90px 1fr', alignItems: 'center', gap: 8 }}>
            <span style={{ fontSize: 12, color: 'var(--text-secondary, #9a9a9a)' }}>文字位置</span>
            <select
              value={cfg.tpos}
              onChange={(e) => setCfg({ ...cfg, tpos: e.target.value as ParticleConfig['tpos'] })}
              style={{ padding: '7px 10px', borderRadius: 8, border: '1px solid var(--border, #2a3340)', background: 'transparent', color: 'inherit' }}
            >
              {TPOS.map(([v, label]) => <option key={v} value={v}>{label}</option>)}
            </select>
          </label>
        </div>
      </section>

      <section style={{ border: '1px solid var(--border, #2a3340)', borderRadius: 12, padding: 16 }}>
        <h3 style={{ margin: '0 0 12px', fontSize: 14 }}>显示</h3>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {([
            ['渐变方向', cfg.dir === 0 ? '横向' : '纵向', () => setCfg({ ...cfg, dir: cfg.dir === 0 ? 1 : 0 })],
            ['背景', cfg.bg === 0 ? '深色' : '浅色', () => setCfg({ ...cfg, bg: cfg.bg === 0 ? 1 : 0 })],
            ['鼠标', cfg.mode === 1 ? '推开' : '吸引', () => setCfg({ ...cfg, mode: cfg.mode === 1 ? -1 : 1 })],
            ['循环播放', cfg.loop === 1 ? '开' : '关', () => setCfg({ ...cfg, loop: cfg.loop === 1 ? 0 : 1 })],
          ] as Array<[string, string, () => void]>).map(([label, value, onClick]) => (
            <button
              key={label}
              type="button"
              onClick={onClick}
              style={{
                padding: '6px 14px', borderRadius: 999, cursor: 'pointer', fontSize: 12,
                border: '1px solid var(--border, #2a3340)', background: 'transparent', color: 'inherit',
              }}
            >
              {label}：<strong>{value}</strong>
            </button>
          ))}
        </div>
      </section>

      <section style={{ border: '1px solid var(--border, #2a3340)', borderRadius: 12, padding: 16 }}>
        <h3 style={{ margin: '0 0 12px', fontSize: 14 }}>预览</h3>
        <div style={{ height: 240, borderRadius: 10, overflow: 'hidden', border: '1px solid var(--border, #2a3340)', background: '#0b0e12' }}>
          <CanvasIntroParticles key={replay} config={previewCfg} />
        </div>
        <div style={{ display: 'flex', gap: 8, marginTop: 10, flexWrap: 'wrap' }}>
          <button type="button" onClick={() => setReplay((v) => v + 1)} style={{ padding: '6px 14px', borderRadius: 8, cursor: 'pointer' }}>
            播放入场
          </button>
          <button
            type="button"
            onClick={() => setMsg(JSON.stringify(cfg, null, 1))}
            style={{ padding: '6px 14px', borderRadius: 8, cursor: 'pointer' }}
          >
            导出参数 JSON
          </button>
          <span style={{ fontSize: 12, color: 'var(--text-secondary, #9a9a9a)', alignSelf: 'center' }}>
            预览是实时生效的（拖动滑杆半秒后重播）
          </span>
        </div>
      </section>

      <section style={{ border: '1px solid var(--border, #2a3340)', borderRadius: 12, padding: 16 }}>
        <h3 style={{ margin: '0 0 12px', fontSize: 14 }}>配色与入场</h3>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 12 }}>
          {COLORS.map((name, i) => (
            <button
              key={name}
              type="button"
              onClick={() => setCfg({ ...cfg, color: i })}
              style={{
                padding: '6px 14px', borderRadius: 999, cursor: 'pointer',
                border: `1px solid ${cfg.color === i ? '#ff58ae' : 'var(--border, #2a3340)'}`,
                background: cfg.color === i ? 'rgba(255,88,174,.16)' : 'transparent',
                color: 'inherit', fontSize: 12,
              }}
            >
              {name}
              <span
                aria-hidden="true"
                style={{
                  display: 'inline-block', width: 10, height: 10, borderRadius: 3, marginLeft: 8,
                  background: `rgb(${PARTICLE_PRESETS[i][0][1].join(',')})`,
                }}
              />
            </button>
          ))}
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {ENTRIES.map((name, i) => (
            <button
              key={name}
              type="button"
              onClick={() => setCfg({ ...cfg, fx: i })}
              style={{
                padding: '6px 14px', borderRadius: 999, cursor: 'pointer',
                border: `1px solid ${cfg.fx === i ? '#ff58ae' : 'var(--border, #2a3340)'}`,
                background: cfg.fx === i ? 'rgba(255,88,174,.16)' : 'transparent',
                color: 'inherit', fontSize: 12,
              }}
            >
              {name}
            </button>
          ))}
        </div>
      </section>

      <section style={{ border: '1px solid var(--border, #2a3340)', borderRadius: 12, padding: 16 }}>
        <h3 style={{ margin: '0 0 4px', fontSize: 14 }}>节点连线端口</h3>
        <p style={{ margin: '0 0 12px', fontSize: 12, color: 'var(--text-secondary, #9a9a9a)' }}>
          画布里鼠标靠近节点：左侧输入口淡入并吸向指针，右侧输出口发光并跟随，按住可拖出连线。
        </p>

        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 10, alignItems: 'center' }}>
          <span style={{ fontSize: 12, color: 'var(--text-secondary, #9a9a9a)', width: 130 }}>主题色</span>
          {WIRE_COLORS.map(([name, hex]) => (
            <button
              key={hex}
              type="button"
              onClick={() => setWire({ ...wire, acc: hex })}
              style={{
                padding: '6px 14px', borderRadius: 999, cursor: 'pointer',
                border: `1px solid ${wire.acc === hex ? hex : 'var(--border, #2a3340)'}`,
                background: wire.acc === hex ? `${hex}22` : 'transparent',
                color: 'inherit', fontSize: 12,
              }}
            >
              {name}
              <span aria-hidden="true" style={{ display: 'inline-block', width: 10, height: 10, borderRadius: 999, marginLeft: 8, background: hex }} />
            </button>
          ))}
          <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12, marginLeft: 12 }}>
            <input
              type="checkbox"
              checked={wire.drag === 1}
              onChange={(e) => setWire({ ...wire, drag: e.target.checked ? 1 : 0 })}
            />
            允许拖拽连线
          </label>
        </div>

        <div style={{ display: 'grid', gap: 10 }}>
          {WIRE_SLIDERS.map(([key, label, min, max, step]) => (
            <label key={String(key)} style={{ display: 'grid', gridTemplateColumns: '130px 1fr 64px', alignItems: 'center', gap: 10 }}>
              <span style={{ fontSize: 12, color: 'var(--text-secondary, #9a9a9a)' }}>{label}</span>
              <input
                type="range"
                min={min}
                max={max}
                step={step}
                value={Number(wire[key]) || 0}
                onChange={(e) => setWire({ ...wire, [key]: Number(e.target.value) })}
              />
              <span style={{ fontSize: 12, textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}>{String(wire[key])}</span>
            </label>
          ))}
        </div>
      </section>

      <section style={{ border: '1px solid var(--border, #2a3340)', borderRadius: 12, padding: 16 }}>
        <h3 style={{ margin: '0 0 12px', fontSize: 14 }}>参数</h3>
        <div style={{ display: 'grid', gap: 10 }}>
          {SLIDERS.map(([key, label, min, max, step]) => (
            <label key={String(key)} style={{ display: 'grid', gridTemplateColumns: '130px 1fr 64px', alignItems: 'center', gap: 10 }}>
              <span style={{ fontSize: 12, color: 'var(--text-secondary, #9a9a9a)' }}>{label}</span>
              <input
                type="range"
                min={min}
                max={max}
                step={step}
                value={Number(cfg[key]) || 0}
                onChange={(e) => setCfg({ ...cfg, [key]: Number(e.target.value) })}
              />
              <span style={{ fontSize: 12, textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}>
                {String(cfg[key])}
              </span>
            </label>
          ))}
        </div>
      </section>
    </div>
  );
}
