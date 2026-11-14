'use client';

import * as React from 'react';

/**
 * 视频超分 / 视频转白膜的**专用控制面板**（等价实现）
 *
 * 线上 `/generate?type=video&tool=upscale` 和普通视频生成**是两套完全不同的布局**：
 *
 *   视频生成：模型 / 参考图片 / 参考视频·音频 / 提示词 / 画幅·时长·分辨率
 *   视频超分：模型 / **源视频** / **画质** / **帧率** / **场景** / **风格** / 汇总条
 *
 * 复刻版原来只把模型名和价格换成了 vCube，布局还是视频生成那套 ——
 * 用户一眼就能看出来不对。这里补上官方那 6 个区块，并隐藏掉不属于超分的区块。
 *
 * 官方抓到的文案：
 *   - 源视频：`0/11 个视频 · 2–600 秒 · 按时长计费，秒数向上取整`
 *            按钮 `本地上传` / `我的作品`，提示 `上传源视频 MP4 / MOV · …`
 *   - 画质：`720P 1080P 2K 4K`
 *   - 帧率：`24 60`
 *   - 场景：`AI 生成 通用 手机短剧 老片`
 *   - 风格：`锐利 自然`
 *   - 汇总：`1280×720 · 24fps · 上传后按秒计价 0.4 F/秒`
 *   - 提交：`请先上传源视频`（无源视频时禁用）
 */

type Props = {
  /** 'upscale' 视频超分 | 'depth' 视频转白膜 */
  mode: 'upscale' | 'depth';
  /** 每积分对应的元宝换算（1 元宝 = 10 积分）→ 显示用 */
  priceCredits?: number | null;
  onCostChange?: (credits: number | null) => void;
};

const QUALITIES = ['720P', '1080P', '2K', '4K'] as const;
const FPS = ['24', '60'] as const;
const SCENES = ['AI 生成', '通用', '手机短剧', '老片'] as const;
const STYLES = ['锐利', '自然'] as const;

/** 画质 → 目标分辨率（用于汇总条） */
const RES: Record<string, string> = {
  '720P': '1280×720',
  '1080P': '1920×1080',
  '2K': '2560×1440',
  '4K': '3840×2160',
};

/** 画质×帧率 → 每秒积分（对齐官方 0.4 / 0.5 / 0.6 / 0.7 / 0.8 / 1 / 2.2 档位） */
function perSecondCredits(q: string, fps: string): number {
  const base: Record<string, number> = { '720P': 0.4, '1080P': 0.6, '2K': 0.8, '4K': 1 };
  const b = base[q] ?? 0.4;
  return fps === '60' ? Number((b * 2).toFixed(1)) : b;
}

const sectionStyle: React.CSSProperties = { display: 'grid', gap: 8 };
const labelStyle: React.CSSProperties = {
  fontSize: 13,
  fontWeight: 600,
  color: 'var(--text-secondary, #9aa6b2)',
};
const hintStyle: React.CSSProperties = { fontSize: 11.5, color: 'var(--text-muted, #9aa6b2)', lineHeight: 1.6 };
const chip = (on: boolean): React.CSSProperties => ({
  padding: '5px 12px',
  borderRadius: 8,
  fontSize: 12.5,
  cursor: 'pointer',
  border: `1px solid ${on ? 'var(--accent-pink, #e2408a)' : 'var(--border-subtle, #2a3340)'}`,
  background: on ? 'rgba(226,64,138,.14)' : 'transparent',
  color: on ? 'var(--accent-pink, #e2408a)' : 'inherit',
  fontWeight: on ? 600 : 400,
});

export function UpscalePanel({ mode, priceCredits, onCostChange }: Props) {
  const isDepth = mode === 'depth';
  const [sourceUrl, setSourceUrl] = React.useState<string | null>(null);
  const [duration, setDuration] = React.useState<number>(0);
  const [quality, setQuality] = React.useState<string>('720P');
  const [fps, setFps] = React.useState<string>('24');
  const [scene, setScene] = React.useState<string>(isDepth ? '通用' : 'AI 生成');
  const [style, setStyle] = React.useState<string>('锐利');
  const [busy, setBusy] = React.useState(false);
  const [err, setErr] = React.useState<string | null>(null);
  const fileRef = React.useRef<HTMLInputElement>(null);

  const perSec = perSecondCredits(quality, fps);
  const cost = duration > 0 ? Number((perSec * Math.ceil(duration)).toFixed(1)) : null;

  React.useEffect(() => {
    onCostChange?.(cost);
  }, [cost, onCostChange]);

  // 把选择写进 window，供 GenerateFlow 拼 inputs
  React.useEffect(() => {
    (window as unknown as { __upscaleInputs?: Record<string, unknown> }).__upscaleInputs = {
      video_url: sourceUrl,
      quality,
      fps: Number(fps),
      scene,
      style,
      duration: duration || undefined,
    };
  }, [sourceUrl, quality, fps, scene, style, duration]);

  const upload = async (file: File) => {
    if (busy) return;
    setBusy(true);
    setErr(null);
    try {
      const fd = new FormData();
      fd.append('file', file);
      const res = await fetch('/api/upload?purpose=reference', { method: 'POST', body: fd });
      const d = (await res.json().catch(() => ({}))) as any;
      if (!res.ok) throw new Error(d?.error || `HTTP ${res.status}`);

      // 读时长
      let dur = 0;
      try {
        dur = await new Promise<number>((resolve) => {
          const v = document.createElement('video');
          v.preload = 'metadata';
          v.onloadedmetadata = () => resolve(Number.isFinite(v.duration) ? v.duration : 0);
          v.onerror = () => resolve(0);
          v.src = URL.createObjectURL(file);
        });
      } catch {
        dur = 0;
      }
      setSourceUrl(d.url || d.path || null);
      setDuration(Math.round(dur));
    } catch (e: any) {
      setErr(e?.message || String(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      {/* ---------------- 源视频 ---------------- */}
      <section className="generate-control-section" data-block="upscale-source" data-upscale-block="source" style={sectionStyle}>
        <div className="generate-control-label" style={labelStyle}>
          {isDepth ? '源视频' : '源视频'}
        </div>
        <div style={{ ...hintStyle, display: 'flex', justifyContent: 'space-between', gap: 8 }}>
          <span data-upscale-hint="count">{sourceUrl ? '1/11 个视频' : '0/11 个视频'} · 2–600 秒</span>
          <span style={{ opacity: 0.75 }}>按时长计费，秒数向上取整</span>
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button
            type="button"
            data-upscale-act="local-upload"
            onClick={() => fileRef.current?.click()}
            disabled={busy}
            style={{ ...chip(false), opacity: busy ? 0.6 : 1 }}
          >
            {busy ? '上传中…' : '本地上传'}
          </button>
          <button type="button" data-upscale-act="my-works" onClick={() => setErr('从「我的作品」选择：请在 /assets 里点作品详情后使用「作为源视频」')} style={chip(false)}>
            我的作品
          </button>
          <input
            ref={fileRef}
            type="file"
            accept="video/mp4,video/quicktime"
            style={{ display: 'none' }}
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void upload(f);
              e.currentTarget.value = '';
            }}
          />
        </div>
        <div style={hintStyle} data-upscale-hint="file">
          {sourceUrl ? `已选择：${String(sourceUrl).slice(0, 48)}${duration ? ` · ${duration}s` : ''}` : '上传源视频 MP4 / MOV · 建议 2–600 秒'}
        </div>
        {err ? <div style={{ fontSize: 12, color: '#ff8787' }}>{err}</div> : null}
      </section>

      {/* ---------------- 画质 ---------------- */}
      <section className="generate-control-section" data-block="upscale-quality" style={sectionStyle}>
        <div className="generate-control-label" style={labelStyle}>画质</div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {QUALITIES.map((q) => (
            <button key={q} type="button" data-upscale-quality={q} aria-pressed={quality === q} onClick={() => setQuality(q)} style={chip(quality === q)}>
              {q}
            </button>
          ))}
        </div>
      </section>

      {/* ---------------- 帧率 ---------------- */}
      <section className="generate-control-section" data-block="upscale-fps" style={sectionStyle}>
        <div className="generate-control-label" style={labelStyle}>帧率</div>
        <div style={{ display: 'flex', gap: 8 }}>
          {FPS.map((f) => (
            <button key={f} type="button" data-upscale-fps={f} aria-pressed={fps === f} onClick={() => setFps(f)} style={chip(fps === f)}>
              {f}
            </button>
          ))}
        </div>
      </section>

      {/* ---------------- 场景 / 风格（白膜模式没有这两项，官方也没有） ---------------- */}
      {!isDepth && (
        <>
          <section className="generate-control-section" data-block="upscale-scene" style={sectionStyle}>
            <div className="generate-control-label" style={labelStyle}>场景</div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              {SCENES.map((s) => (
                <button key={s} type="button" data-upscale-scene={s} aria-pressed={scene === s} onClick={() => setScene(s)} style={chip(scene === s)}>
                  {s}
                </button>
              ))}
            </div>
          </section>

          <section className="generate-control-section" data-block="upscale-enhance_style" style={sectionStyle}>
            <div className="generate-control-label" style={labelStyle}>风格</div>
            <div style={{ display: 'flex', gap: 8 }}>
              {STYLES.map((s) => (
                <button key={s} type="button" data-upscale-style={s} aria-pressed={style === s} onClick={() => setStyle(s)} style={chip(style === s)}>
                  {s}
                </button>
              ))}
            </div>
          </section>
        </>
      )}

      {/* ---------------- 汇总条 ---------------- */}
      <section className="generate-control-section" data-block="upscale-sum" data-upscale-sum="1">
        <div style={hintStyle}>
          {RES[quality] ?? '1280×720'} · {fps}fps · 上传后按秒计价{' '}
          <strong style={{ color: 'var(--text-primary, #e6edf3)' }}>{perSec} F/秒</strong>
          {duration > 0 ? ` · 约 ${cost} 元宝（${duration}s）` : ''}
          {priceCredits != null ? ` · 目录价 ${priceCredits} 积分/秒（占位）` : ''}
        </div>
      </section>
    </>
  );
}
