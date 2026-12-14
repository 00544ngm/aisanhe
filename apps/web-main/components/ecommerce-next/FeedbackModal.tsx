'use client';

import React, { useEffect, useRef, useState } from 'react';
import { fileToDataUrl, submitGenFeedback, type GenImage } from './api';

const UP_TAGS = ['效果很满意', '光影构图好', '主体还原准', '细节清晰', '可作模板'];
const DOWN_TAGS = ['图不相关/跑偏', '主体变形', '文字/Logo乱码', '比例不对', '画质模糊', '背景杂乱', '其他'];

export function FeedbackModal({
  tile,
  initialRating,
  onClose,
  onSubmitted,
}: {
  tile: GenImage;
  initialRating: 'up' | 'down';
  onClose: () => void;
  onSubmitted: (rating: 'up' | 'down') => void;
}) {
  const [rating, setRating] = useState<'up' | 'down'>(initialRating);
  const [selectedTags, setSelectedTags] = useState<string[]>([]);
  const [note, setNote] = useState('');
  const [screenshots, setScreenshots] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const fileRef = useRef<HTMLInputElement | null>(null);

  const tagOptions = rating === 'up' ? UP_TAGS : DOWN_TAGS;

  const toggleTag = (t: string) => {
    setSelectedTags((prev) => (prev.includes(t) ? prev.filter((x) => x !== t) : [...prev, t]));
  };

  const addFiles = async (files: FileList | File[]) => {
    const arr = Array.from(files).filter((f) => f.type.startsWith('image/'));
    if (!arr.length) return;
    const room = Math.max(0, 3 - screenshots.length);
    if (!room) {
      setErr('最多附带 3 张截图');
      return;
    }
    setErr('');
    const added: string[] = [];
    for (const f of arr.slice(0, room)) {
      try {
        const dataUrl = await fileToDataUrl(f, 1440, 0.85);
        added.push(dataUrl);
      } catch { /* ignore */ }
    }
    if (added.length) setScreenshots((prev) => [...prev, ...added].slice(0, 3));
  };

  // 支持全局 Ctrl+V 直接粘贴截图
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const items = e.clipboardData?.items;
      if (!items) return;
      const imgs: File[] = [];
      for (let i = 0; i < items.length; i += 1) {
        const it = items[i];
        if (it.kind === 'file' && it.type.startsWith('image/')) {
          const f = it.getAsFile();
          if (f) imgs.push(f);
        }
      }
      if (imgs.length) {
        e.preventDefault();
        void addFiles(imgs);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('paste', onPaste);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('paste', onPaste);
      window.removeEventListener('keydown', onKey);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [screenshots.length]);

  const handleSubmit = async () => {
    if (busy) return;
    setBusy(true);
    setErr('');
    try {
      await submitGenFeedback({
        generationId: tile.id,
        rating,
        tags: selectedTags,
        note: note.trim(),
        screenshots,
        modelName: tile.model,
        prompt: tile.prompt,
        resultUrl: tile.url,
      });
      onSubmitted(rating);
      onClose();
    } catch (e) {
      setErr(e instanceof Error ? e.message : '提交失败，请重试');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="生图质量反馈"
      onClick={onClose}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 9500,
        background: 'rgba(0, 0, 0, 0.62)',
        backdropFilter: 'blur(3px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 16,
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          width: '100%',
          maxWidth: 480,
          background: 'var(--bg-card, #161616)',
          color: 'var(--text-primary, #f3f4f6)',
          border: '1px solid var(--border, #2a3340)',
          borderRadius: 14,
          boxShadow: '0 22px 60px rgba(0, 0, 0, 0.45)',
          overflow: 'hidden',
          fontSize: 13,
        }}
      >
        {/* Header */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '14px 18px',
            borderBottom: '1px solid var(--border-subtle, var(--border, #2a3340))',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <strong style={{ fontSize: 15, color: 'var(--text-primary, inherit)' }}>生图效果反馈</strong>
            <div
              style={{
                display: 'inline-flex',
                border: '1px solid var(--border, #2a3340)',
                borderRadius: 8,
                overflow: 'hidden',
                background: 'var(--bg-primary, transparent)',
              }}
            >
              <button
                type="button"
                onClick={() => { setRating('up'); setSelectedTags([]); }}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 5,
                  border: 0,
                  padding: '5px 11px',
                  fontSize: 12,
                  cursor: 'pointer',
                  background: rating === 'up' ? 'var(--bg-card-hover, rgba(128,128,128,0.14))' : 'transparent',
                  color: rating === 'up' ? 'var(--text-primary)' : 'var(--text-secondary)',
                  fontWeight: rating === 'up' ? 600 : 400,
                }}
              >
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M7 10v12" /><path d="M15 5.88 14 10h5.83a2 2 0 0 1 1.92 2.56l-2.33 8A2 2 0 0 1 17.5 22H4a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2h2.76a2 2 0 0 0 1.79-1.11L12 2a3.13 3.13 0 0 1 3 3.88Z" />
                </svg>
                好用
              </button>
              <button
                type="button"
                onClick={() => { setRating('down'); setSelectedTags([]); }}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 5,
                  border: 0,
                  borderLeft: '1px solid var(--border)',
                  padding: '5px 11px',
                  fontSize: 12,
                  cursor: 'pointer',
                  background: rating === 'down' ? 'var(--bg-card-hover, rgba(128,128,128,0.14))' : 'transparent',
                  color: rating === 'down' ? 'var(--text-primary)' : 'var(--text-secondary)',
                  fontWeight: rating === 'down' ? 600 : 400,
                }}
              >
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M17 14V2" /><path d="M9 18.12 10 14H4.17a2 2 0 0 1-1.92-2.56l2.33-8A2 2 0 0 1 6.5 2H20a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-2.76a2 2 0 0 0-1.79 1.11L12 22a3.13 3.13 0 0 1-3-3.88Z" />
                </svg>
                有问题
              </button>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭"
            style={{
              border: 0,
              background: 'transparent',
              fontSize: 18,
              color: 'var(--text-secondary, #9aa6b2)',
              cursor: 'pointer',
              lineHeight: 1,
            }}
          >
            ×
          </button>
        </div>

        {/* Body */}
        <div style={{ padding: '14px 18px', display: 'flex', flexDirection: 'column', gap: 12 }}>
          {/* Preview strip */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 10,
              padding: 8,
              borderRadius: 8,
              background: 'var(--bg-secondary, var(--bg-primary, rgba(128,128,128,0.08)))',
              border: '1px solid var(--border-subtle, var(--border, #2a3340))',
            }}
          >
            {tile.url ? (
              <img
                src={tile.url}
                alt=""
                style={{
                  width: 44,
                  height: 44,
                  objectFit: 'cover',
                  borderRadius: 6,
                  flexShrink: 0,
                  background: 'var(--bg-primary, #111)',
                }}
              />
            ) : null}
            <div style={{ minWidth: 0, flex: 1 }}>
              <div
                style={{
                  fontSize: 12,
                  fontWeight: 600,
                  color: 'var(--text-primary, inherit)',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap',
                }}
              >
                {tile.model || '当前模型'}
              </div>
              <div
                style={{
                  fontSize: 11,
                  color: 'var(--text-secondary, #9aa6b2)',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap',
                  marginTop: 2,
                }}
              >
                {tile.prompt || '（自动关联厂商、参数、提示词与原参考图）'}
              </div>
            </div>
          </div>

          {/* Quick tags */}
          <div>
            <div style={{ fontSize: 12, color: 'var(--text-secondary, #9aa6b2)', marginBottom: 6, fontWeight: 500 }}>
              {rating === 'up' ? '哪里做得好？（选填，可多选）' : '遇到什么问题？（选填，可多选）'}
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
              {tagOptions.map((t) => {
                const active = selectedTags.includes(t);
                return (
                  <button
                    key={t}
                    type="button"
                    onClick={() => toggleTag(t)}
                    style={{
                      padding: '4px 10px',
                      borderRadius: 999,
                      fontSize: 12,
                      cursor: 'pointer',
                      border: `1px solid ${active ? (rating === 'up' ? '#22c55e' : '#f87171') : 'var(--border, #2a3340)'}`,
                      background: active
                        ? rating === 'up'
                          ? 'rgba(34, 197, 94, 0.16)'
                          : 'rgba(239, 68, 68, 0.16)'
                        : 'var(--bg-primary, transparent)',
                      color: active
                        ? rating === 'up'
                          ? '#22c55e'
                          : '#f87171'
                        : 'var(--text-primary, inherit)',
                      fontWeight: active ? 600 : 400,
                    }}
                  >
                    {t}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Note */}
          <div>
            <div style={{ fontSize: 12, color: 'var(--text-secondary, #9aa6b2)', marginBottom: 6, fontWeight: 500 }}>
              补充备注（选填）
            </div>
            <textarea
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder={
                rating === 'up'
                  ? '选填：记录好用的点、适合沉淀成模板的原因…'
                  : '选填：简单描述哪里画歪/不相关，也可以不写直接下方粘贴截图…'
              }
              style={{
                width: '100%',
                minHeight: 68,
                padding: '8px 10px',
                borderRadius: 8,
                border: '1px solid var(--border, #2a3340)',
                background: 'var(--bg-primary, #0d0d0d)',
                color: 'var(--text-primary, #f3f4f6)',
                fontSize: 12.5,
                resize: 'vertical',
                outline: 'none',
                boxSizing: 'border-box',
              }}
            />
          </div>

          {/* Screenshots paste/upload */}
          <div>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 }}>
              <span style={{ fontSize: 12, color: 'var(--text-secondary, #9aa6b2)', fontWeight: 500 }}>
                附带截图（选填，支持直接 Ctrl+V 粘贴，最多 3 张）
              </span>
              {screenshots.length < 3 && (
                <button
                  type="button"
                  onClick={() => fileRef.current?.click()}
                  style={{
                    border: 0,
                    background: 'transparent',
                    color: 'var(--accent-pink, #ff58ae)',
                    fontSize: 12,
                    cursor: 'pointer',
                    padding: 0,
                  }}
                >
                  ＋ 选择图片
                </button>
              )}
            </div>
            <input
              ref={fileRef}
              type="file"
              accept="image/*"
              multiple
              hidden
              onChange={(e) => {
                if (e.target.files) void addFiles(e.target.files);
                e.currentTarget.value = '';
              }}
            />
            {screenshots.length === 0 ? (
              <div
                onClick={() => fileRef.current?.click()}
                style={{
                  border: '1px dashed var(--border, #2a3340)',
                  borderRadius: 8,
                  padding: '14px 12px',
                  textAlign: 'center',
                  color: 'var(--text-secondary, #9aa6b2)',
                  fontSize: 12,
                  cursor: 'pointer',
                  background: 'var(--bg-secondary, var(--bg-primary, transparent))',
                }}
              >
                直接按 <strong style={{ color: 'var(--text-primary, inherit)' }}>Ctrl + V</strong> 粘贴微信/系统截图，或点击此处上传图片
              </div>
            ) : (
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                {screenshots.map((src, i) => (
                  <div key={i} style={{ position: 'relative', width: 84, height: 84 }}>
                    <img
                      src={src}
                      alt={`截图 ${i + 1}`}
                      style={{
                        width: 84,
                        height: 84,
                        objectFit: 'cover',
                        borderRadius: 8,
                        border: '1px solid var(--border, #2a3340)',
                      }}
                    />
                    <button
                      type="button"
                      onClick={() => setScreenshots((prev) => prev.filter((_, idx) => idx !== i))}
                      aria-label="删除截图"
                      style={{
                        position: 'absolute',
                        top: -6,
                        right: -6,
                        width: 20,
                        height: 20,
                        borderRadius: '50%',
                        border: 0,
                        background: '#ef4444',
                        color: '#fff',
                        fontSize: 12,
                        cursor: 'pointer',
                        lineHeight: '20px',
                        padding: 0,
                      }}
                    >
                      ×
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div style={{ fontSize: 11, color: 'var(--text-secondary, #9aa6b2)', opacity: 0.85 }}>
            提交时系统会自动附带：上游厂商、模型、比例/参数、提示词、原参考图及成品图，方便后台直接溯源排查。
          </div>

          {err ? (
            <div
              style={{
                padding: '7px 10px',
                borderRadius: 6,
                background: 'rgba(239, 68, 68, 0.14)',
                border: '1px solid rgba(239, 68, 68, 0.35)',
                color: '#f87171',
                fontSize: 12,
              }}
            >
              {err}
            </div>
          ) : null}
        </div>

        {/* Footer */}
        <div
          style={{
            display: 'flex',
            justifyContent: 'flex-end',
            gap: 8,
            padding: '12px 18px',
            borderTop: '1px solid var(--border-subtle, var(--border, #2a3340))',
            background: 'var(--bg-secondary, transparent)',
          }}
        >
          <button
            type="button"
            onClick={onClose}
            style={{
              height: 34,
              padding: '0 14px',
              borderRadius: 8,
              border: '1px solid var(--border, #2a3340)',
              background: 'transparent',
              color: 'var(--text-primary, inherit)',
              fontSize: 13,
              cursor: 'pointer',
            }}
          >
            取消
          </button>
          <button
            type="button"
            onClick={() => void handleSubmit()}
            disabled={busy}
            style={{
              height: 34,
              padding: '0 18px',
              borderRadius: 8,
              border: '1px solid var(--text-primary)',
              background: 'var(--text-primary)',
              color: 'var(--bg-card)',
              fontSize: 13,
              fontWeight: 600,
              cursor: busy ? 'not-allowed' : 'pointer',
              opacity: busy ? 0.6 : 1,
            }}
          >
            {busy ? '提交中…' : '提交反馈'}
          </button>
        </div>
      </div>
    </div>
  );
}
