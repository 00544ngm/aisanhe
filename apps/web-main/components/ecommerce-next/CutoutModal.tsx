'use client';

import React from 'react';
import { submitImage, urlToDataUrl } from './api';
import { downloadLayeredPsd, extractForegroundCutout } from './psdExport';

/** 一键抠图 + 导出透明 PNG / 分层 PSD 弹窗 */
export function CutoutModal({
  src,
  model,
  onClose,
  notify,
}: {
  src: string;
  model: string;
  onClose: () => void;
  notify: (msg: string) => void;
}) {
  const [sourceDataUrl, setSourceDataUrl] = React.useState('');
  const [workingSrc, setWorkingSrc] = React.useState('');
  const [bgMode, setBgMode] = React.useState<'auto' | 'white'>('auto');
  const [tolerance, setTolerance] = React.useState(32);
  const [feather, setFeather] = React.useState(1);
  const [busy, setBusy] = React.useState(true);
  const [aiBusy, setAiBusy] = React.useState(false);
  const [error, setError] = React.useState('');
  const [previewUrl, setPreviewUrl] = React.useState('');
  const [dims, setDims] = React.useState<{ w: number; h: number } | null>(null);
  const canvasesRef = React.useRef<{ original: HTMLCanvasElement; cutout: HTMLCanvasElement } | null>(null);

  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  // 1. 先将图片安全转为 dataURL 避免跨域污染 canvas
  React.useEffect(() => {
    let alive = true;
    setBusy(true);
    urlToDataUrl(src)
      .then((d) => {
        if (!alive) return;
        setSourceDataUrl(d);
        setWorkingSrc(d);
      })
      .catch((e) => {
        if (!alive) return;
        setError(e instanceof Error ? e.message : '读取图片失败');
        setBusy(false);
      });
    return () => { alive = false; };
  }, [src]);

  // 2. 实时计算抠图预览
  React.useEffect(() => {
    if (!workingSrc) return;
    let alive = true;
    setBusy(true);
    extractForegroundCutout(workingSrc, { tolerance, feather, bgMode })
      .then((res) => {
        if (!alive) return;
        canvasesRef.current = { original: res.originalCanvas, cutout: res.cutoutCanvas };
        setPreviewUrl(res.cutoutDataUrl);
        setDims({ w: res.width, h: res.height });
        setError('');
      })
      .catch((e) => {
        if (!alive) return;
        setError(e instanceof Error ? e.message : '抠图处理失败');
      })
      .finally(() => {
        if (alive) setBusy(false);
      });
    return () => { alive = false; };
  }, [workingSrc, tolerance, feather, bgMode]);

  // 复杂背景时，可先走 AI 纯白底隔离，再精准去白底
  const runAiIsolate = async () => {
    if (!sourceDataUrl || aiBusy) return;
    setAiBusy(true);
    setError('');
    try {
      const made = await submitImage({
        module: 'image_to_image',
        model: model || 'HS · Seedream 5.5 · 多图版 · 文生/多图生',
        prompt:
          '保持参考图中的商品主体外形、结构、颜色、材质、Logo 与包装文字 100% 完全不变，仅将背景彻底替换为纯白 #FFFFFF 无阴影纯色背景，边缘极其清晰干净，不要任何道具、投影、水印或额外元素。',
        ratio: '1:1',
        size: '1024x1024',
        quality: 'high',
        references: [sourceDataUrl],
      });
      const whiteUrl = made[0]?.url;
      if (!whiteUrl) throw new Error('AI 去背未返回图片');
      const whiteDataUrl = await urlToDataUrl(whiteUrl);
      setBgMode('white');
      setTolerance(26);
      setWorkingSrc(whiteDataUrl);
      notify('AI 精准去背完成，可直接下载透明 PNG 或分层 PSD');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'AI 精准去背失败');
    } finally {
      setAiBusy(false);
    }
  };

  const downloadPng = () => {
    if (!previewUrl) return;
    const a = document.createElement('a');
    a.href = previewUrl;
    a.download = `sanhe-cutout-${Date.now()}.png`;
    a.click();
    notify('已开始下载透明 PNG');
  };

  const downloadPsd = () => {
    const c = canvasesRef.current;
    if (!c) return;
    downloadLayeredPsd({
      originalCanvas: c.original,
      cutoutCanvas: c.cutout,
      filename: `sanhe-cutout-${Date.now()}.psd`,
    });
    notify('已生成并开始下载分层 PSD（含原图背景 + 抠图主体双图层）');
  };

  return (
    <div className="ec-modal-mask" role="dialog" aria-modal="true" aria-label="一键抠图与导出 PSD" onClick={onClose}>
      <div className="ec-modal" style={{ maxWidth: 620 }} onClick={(e) => e.stopPropagation()}>
        <div className="ec-modal-head">
          <span>一键抠图 · 导出透明 PNG / 分层 PSD</span>
          <button type="button" className="ec-ghost" onClick={onClose}>关闭</button>
        </div>
        <div className="ec-modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {/* 棋盘格透明预览 */}
          <div
            style={{
              height: 320,
              borderRadius: 10,
              border: '1px solid #e5e7eb',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              overflow: 'hidden',
              backgroundImage:
                'linear-gradient(45deg, #e5e7eb 25%, transparent 25%), linear-gradient(-45deg, #e5e7eb 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #e5e7eb 75%), linear-gradient(-45deg, transparent 75%, #e5e7eb 75%)',
              backgroundSize: '16px 16px',
              backgroundPosition: '0 0, 0 8px, 8px -8px, -8px 0px',
              backgroundColor: '#fff',
              position: 'relative',
            }}
          >
            {previewUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={previewUrl} alt="抠图预览" style={{ maxWidth: '100%', maxHeight: '100%', objectFit: 'contain' }} />
            ) : (
              <span style={{ fontSize: 13, color: '#6b7280' }}>{busy ? '正在抠图处理…' : '暂无预览'}</span>
            )}
            {dims ? (
              <span style={{ position: 'absolute', right: 8, bottom: 8, fontSize: 11, background: 'rgba(0,0,0,.65)', color: '#fff', padding: '2px 7px', borderRadius: 6 }}>
                {dims.w}×{dims.h} · 透明通道
              </span>
            ) : null}
          </div>

          {/* 调节参数 */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, marginBottom: 4 }}>
                <span>背景容差</span>
                <b>{tolerance}</b>
              </div>
              <input
                type="range"
                min={8}
                max={90}
                value={tolerance}
                onChange={(e) => setTolerance(Number(e.target.value))}
                style={{ width: '100%' }}
              />
            </div>
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, marginBottom: 4 }}>
                <span>边缘羽化</span>
                <b>{feather} px</b>
              </div>
              <input
                type="range"
                min={0}
                max={4}
                value={feather}
                onChange={(e) => setFeather(Number(e.target.value))}
                style={{ width: '100%' }}
              />
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
            <span className="ec-card-hint" style={{ margin: 0 }}>
              纯色/白底图可直接调容差秒抠；复杂场景图可点右侧先走 AI 去背。
            </span>
            <button type="button" className="ec-ghost" disabled={aiBusy || !sourceDataUrl} onClick={runAiIsolate}>
              {aiBusy ? 'AI 去背中…' : '✨ AI 精准去背（复杂背景）'}
            </button>
          </div>

          {error ? <div className="ec-error" style={{ marginTop: 0 }}>{error}</div> : null}
        </div>
        <div className="ec-modal-foot" style={{ justifyContent: 'space-between' }}>
          <button type="button" className="ec-ghost" onClick={downloadPng} disabled={!previewUrl || busy}>
            下载透明 PNG
          </button>
          <div style={{ display: 'flex', gap: 8 }}>
            <button type="button" className="ec-ghost" onClick={onClose}>取消</button>
            <button
              type="button"
              className="ec-primary"
              style={{ width: 'auto', height: 36, padding: '0 18px', fontSize: 13 }}
              onClick={downloadPsd}
              disabled={!previewUrl || busy}
            >
              下载分层 PSD
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
