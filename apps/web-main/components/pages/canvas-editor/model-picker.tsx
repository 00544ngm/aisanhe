'use client';

import * as React from 'react';

export type PickerModel = { id: string; name: string; price?: number };

/**
 * 画布节点里的模型选择：锚定在触发按钮下方的小弹层。
 *
 * 为什么不照搬生成页那套：生成页的模型弹窗是「全屏虚化遮罩 + 居中 900px」，
 * 在画布上会把其他节点一起盖住，每次选模型都要进出一次模态，打断连续操作。
 * 这里做成贴着按钮往下展开的小卡片：不遮画布、点外面或 Esc 就收。
 *
 * 样式全部内联，不依赖 canvas 的全局 CSS（那份 CSS 是照官方逐字对齐的，
 * 往里面加新选择器容易和官方规则打架）。
 */
export function CanvasModelPicker({
  value,
  options,
  onChange,
  disabled = false,
}: {
  value: string;
  options: PickerModel[];
  onChange: (id: string) => void;
  disabled?: boolean;
}) {
  const [open, setOpen] = React.useState(false);
  const [dropUp, setDropUp] = React.useState(false);
  const [query, setQuery] = React.useState('');
  const [sort, setSort] = React.useState<'default' | 'price' | 'name'>('default');
  const rootRef = React.useRef<HTMLDivElement>(null);
  const searchRef = React.useRef<HTMLInputElement>(null);

  // 下方空间不够就往上展开，否则列表底部会被视口裁掉
  React.useLayoutEffect(() => {
    if (!open) return;
    const btn = rootRef.current?.querySelector('button');
    if (!btn) return;
    const rect = btn.getBoundingClientRect();
    setDropUp(window.innerHeight - rect.bottom < 340);
  }, [open]);

  const current = options.find((o) => o.id === value);
  const currentName = current?.name || value || '选择模型';
  const many = options.length > 6;

  React.useEffect(() => {
    if (!open) return;
    const onDown = (event: MouseEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    const timer = window.setTimeout(() => searchRef.current?.focus(), 40);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
      window.clearTimeout(timer);
    };
  }, [open]);

  const list = React.useMemo(() => {
    const needle = query.trim().toLowerCase();
    let arr = options.filter((o) => !needle || o.name.toLowerCase().includes(needle));
    if (sort === 'price') arr = [...arr].sort((a, b) => (a.price ?? 0) - (b.price ?? 0));
    else if (sort === 'name') arr = [...arr].sort((a, b) => a.name.localeCompare(b.name));
    return arr;
  }, [options, query, sort]);

  return (
    <div ref={rootRef} className="fly-model-picker nodrag nopan nowheel" style={{ position: 'relative' }}>
      <button
        type="button"
        className="nodrag canvas-composer-chip canvas-composer-chip--model"
        aria-haspopup="listbox"
        aria-expanded={open}
        title={currentName}
        data-node-model-btn="1"
        disabled={disabled || !options.length}
        onClick={(event) => { event.stopPropagation(); setOpen((v) => !v); }}
      >
        <svg className="lucide canvas-composer-chip__icon" width={16} height={16} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="m16 13 5.223 3.482a.5.5 0 0 0 .777-.416V7.87a.5.5 0 0 0-.752-.432L16 10.5" />
          <rect x={2} y={6} width={14} height={12} rx={2} />
        </svg>
        <span className="canvas-composer-chip__label" data-node-model="1" style={{ maxWidth: 190, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
          {currentName}
        </span>
        <svg width={13} height={13} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ flexShrink: 0, opacity: .6 }}>
          <path d="m6 9 6 6 6-6" />
        </svg>
      </button>

      {open ? (
        <div
          role="listbox"
          data-node-model-menu="1"
          style={{
            position: 'absolute',
            ...(dropUp ? { bottom: 'calc(100% + 8px)' } : { top: 'calc(100% + 8px)' }),
            left: 0,
            width: 340,
            maxHeight: 300,
            display: 'flex',
            flexDirection: 'column',
            background: '#17181c',
            border: '1px solid rgba(255,255,255,.12)',
            borderRadius: 12,
            boxShadow: '0 20px 52px rgba(0,0,0,.6)',
            overflow: 'hidden',
            zIndex: 70,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '9px 10px', borderBottom: '1px solid rgba(255,255,255,.08)' }}>
            {many ? (
              <input
                ref={searchRef}
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="搜索模型"
                style={{
                  flex: 1, minWidth: 0, height: 28, padding: '0 9px', fontSize: 12,
                  color: 'rgba(236,236,239,.92)', background: 'rgba(255,255,255,.05)',
                  border: '1px solid rgba(255,255,255,.1)', borderRadius: 7, outline: 'none',
                }}
              />
            ) : (
              <span style={{ flex: 1, fontSize: 11.5, color: 'rgba(236,236,239,.45)' }}>{options.length} 个可用模型</span>
            )}
            <button
              type="button"
              onClick={() => setSort((s) => (s === 'default' ? 'price' : s === 'price' ? 'name' : 'default'))}
              title="切换排序"
              style={{
                flexShrink: 0, height: 28, padding: '0 9px', fontSize: 11.5, cursor: 'pointer',
                color: 'rgba(236,236,239,.8)', background: 'rgba(255,255,255,.05)',
                border: '1px solid rgba(255,255,255,.1)', borderRadius: 7,
              }}
            >
              {sort === 'default' ? '默认' : sort === 'price' ? '价格↑' : '名称↑'}
            </button>
          </div>

          <div style={{ overflowY: 'auto', padding: 6, display: 'flex', flexDirection: 'column', gap: 2 }}>
            {list.map((option) => {
              const active = option.id === value;
              return (
                <button
                  key={option.id}
                  type="button"
                  role="option"
                  aria-selected={active}
                  data-node-model-option={option.id}
                  onClick={(event) => {
                    event.stopPropagation();
                    onChange(option.id);
                    setOpen(false);
                  }}
                  style={{
                    display: 'flex', alignItems: 'center', gap: 10, width: '100%',
                    padding: '8px 9px', borderRadius: 8, cursor: 'pointer', textAlign: 'left',
                    fontSize: 12.5, color: active ? '#fff' : 'rgba(236,236,239,.88)',
                    background: active ? 'rgba(255,87,174,.16)' : 'transparent',
                    border: active ? '1px solid rgba(255,87,174,.4)' : '1px solid transparent',
                  }}
                  onMouseEnter={(event) => { if (!active) event.currentTarget.style.background = 'rgba(255,255,255,.05)'; }}
                  onMouseLeave={(event) => { if (!active) event.currentTarget.style.background = 'transparent'; }}
                >
                  <span style={{ flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={option.name}>
                    {option.name}
                  </span>
                  {option.price != null ? (
                    <span style={{ flexShrink: 0, fontSize: 11.5, color: 'rgba(255,87,174,.9)', fontVariantNumeric: 'tabular-nums' }}>
                      {option.price} 元宝
                    </span>
                  ) : null}
                  <span style={{ flexShrink: 0, width: 14, color: 'rgba(255,87,174,.9)', fontWeight: 700 }}>{active ? '✓' : ''}</span>
                </button>
              );
            })}
            {!list.length ? (
              <div style={{ padding: '18px 10px', textAlign: 'center', fontSize: 12, color: 'rgba(236,236,239,.45)' }}>
                {options.length ? '没有匹配的模型' : '模型目录还没加载出来'}
              </div>
            ) : null}
          </div>
        </div>
      ) : null}
    </div>
  );
}
