'use client';

import * as React from 'react';
import { createPortal } from 'react-dom';
import type { SuitePlanItem } from './suitePrompts';

/**
 * 统一「编辑方案」宽屏弹窗（模仿套图 / 详情套图 / 素材套图共用）
 * 对齐 6 列表格交互（序号 / 模仿图或屏位 / 新图画面描述 / 是否体现商品 / 指定参考商品图 / 删除），
 * 视觉 100% 遵循站点深浅自适应纯中性骨架风 + 克制暗玫瑰点缀。
 */
export function PlanEditorModal({
  open,
  title,
  productImages,
  plans,
  perPlanCount = 1,
  running = false,
  regeneratingId = null,
  onChangePlan,
  onDeletePlan,
  onRegeneratePlan,
  onClose,
  onConfirm,
}: {
  open: boolean;
  title: string;
  productImages: string[];
  plans: SuitePlanItem[];
  perPlanCount?: number;
  running?: boolean;
  regeneratingId?: string | null;
  onChangePlan: (id: string, patch: Partial<SuitePlanItem>) => void;
  onDeletePlan: (id: string) => void;
  onRegeneratePlan?: (id: string) => void;
  onClose: () => void;
  onConfirm: () => void;
}) {
  const [pickerRowId, setPickerRowId] = React.useState<string | null>(null);
  const [hoverPreview, setHoverPreview] = React.useState<{ src: string; left: number; top: number } | null>(null);

  React.useEffect(() => {
    if (!open) {
      setPickerRowId(null);
      setHoverPreview(null);
      return;
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (pickerRowId) setPickerRowId(null);
        else onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, pickerRowId, onClose]);

  if (!open || typeof document === 'undefined') return null;

  const validPlans = plans.filter((p) => p.prompt.trim());
  const totalImages = validPlans.length * Math.max(1, perPlanCount);

  const showZoom = (src: string, rect: DOMRect) => {
    const size = 240;
    const left = Math.max(12, Math.min(rect.right + 10, window.innerWidth - size - 12));
    const top = Math.max(12, Math.min(rect.top, window.innerHeight - size - 12));
    setHoverPreview({ src, left, top });
  };

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      className="ec-plan-backdrop"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !running) onClose();
      }}
    >
      <div className="ec-plan-modal" onClick={(e) => e.stopPropagation()}>
        {/* 顶栏 */}
        <header className="ec-plan-head">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <strong>{title}</strong>
            <span className="ec-plan-badge">{plans.length} 条方案</span>
          </div>
          <button
            type="button"
            className="ec-plan-close"
            aria-label="关闭"
            title="关闭 (Esc)"
            onClick={onClose}
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M18 6 6 18" />
              <path d="m6 6 12 12" />
            </svg>
          </button>
        </header>

        {/* 主体可滚动区 */}
        <div className="ec-plan-body">
          {/* 商品原图横排 */}
          {productImages.length > 0 ? (
            <div className="ec-plan-goods-bar">
              <div className="ec-plan-sublabel">商品原图（{productImages.length} 张，悬浮可看大图）</div>
              <div className="ec-plan-goods-row">
                {productImages.map((src, idx) => (
                  <div
                    key={`goods-${idx}-${src.slice(-12)}`}
                    className="ec-plan-goods-thumb"
                    onMouseEnter={(e) => showZoom(src, (e.currentTarget as HTMLElement).getBoundingClientRect())}
                    onMouseLeave={() => setHoverPreview(null)}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={src} alt={`商品原图 ${idx + 1}`} />
                    <span>图 {idx + 1}</span>
                  </div>
                ))}
              </div>
            </div>
          ) : null}

          {/* 套图方案 6 列表格 */}
          <div className="ec-plan-sublabel" style={{ marginTop: 14, marginBottom: 8 }}>
            套图方案
            <span style={{ fontWeight: 400, color: 'var(--text-muted)', marginLeft: 8 }}>
              （如需体现内部构造、商品细节或使用场景，可为单条手动指定商品参考图）
            </span>
          </div>

          {plans.length === 0 ? (
            <div className="ec-plan-empty">方案列表已清空，请关闭弹窗重新构思方案。</div>
          ) : (
            <div className="ec-plan-table-wrap">
              <table className="ec-plan-table">
                <thead>
                  <tr>
                    <th style={{ width: 52 }}>序号</th>
                    <th style={{ width: 132 }}>{plans.some((p) => p.referenceImage) ? '模仿图' : '屏位 / 类型'}</th>
                    <th>新图画面描述</th>
                    <th style={{ width: 110 }}>是否体现商品</th>
                    <th style={{ width: 168 }}>指定参考商品图</th>
                    <th style={{ width: 64 }}>操作</th>
                  </tr>
                </thead>
                <tbody>
                  {plans.map((plan, idx) => {
                    const isPicking = pickerRowId === plan.id;
                    return (
                      <tr key={plan.id}>
                        <td className="ec-plan-td-center">{idx + 1}</td>
                        <td>
                          {plan.referenceImage ? (
                            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6 }}>
                              <div
                                className="ec-plan-ref-thumb"
                                onMouseEnter={(e) => showZoom(plan.referenceImage!, (e.currentTarget as HTMLElement).getBoundingClientRect())}
                                onMouseLeave={() => setHoverPreview(null)}
                              >
                                {/* eslint-disable-next-line @next/next/no-img-element */}
                                <img src={plan.referenceImage} alt={plan.type} />
                              </div>
                              {plan.themeTag ? (
                                <span
                                  className="ec-plan-type-pill"
                                  title={`已锁定主题：${plan.themeTag}`}
                                  style={{ maxWidth: 124, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', fontSize: 11 }}
                                >
                                  {plan.themeTag}
                                </span>
                              ) : null}
                            </div>
                          ) : (
                            <div className="ec-plan-type-cell">
                              <span className="ec-plan-type-pill">{plan.type}</span>
                              {plan.purpose ? <p className="ec-plan-purpose">{plan.purpose}</p> : null}
                            </div>
                          )}
                        </td>
                        <td>
                          {plan.referenceImage ? (
                            <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 6 }}>
                              <span style={{ fontSize: 11, color: 'var(--text-muted)', flexShrink: 0 }}>主题/场景：</span>
                              <input
                                type="text"
                                value={plan.themeTag || ''}
                                placeholder="自动识别的竞品图主题（可手动微调）"
                                onChange={(e) => onChangePlan(plan.id, { themeTag: e.target.value })}
                                style={{
                                  flex: 1,
                                  height: 24,
                                  padding: '0 8px',
                                  borderRadius: 6,
                                  border: '1px solid var(--border)',
                                  background: 'var(--bg-secondary)',
                                  color: 'var(--text-primary)',
                                  fontSize: 11.5,
                                  outline: 'none',
                                }}
                              />
                            </div>
                          ) : null}
                          <textarea
                            className="ec-plan-textarea"
                            rows={4}
                            value={plan.prompt}
                            placeholder="填写该屏的画面构图、光影、文案与产品要求…"
                            onChange={(e) => onChangePlan(plan.id, { prompt: e.target.value })}
                          />
                        </td>
                        <td className="ec-plan-td-center">
                          <button
                            type="button"
                            className="ec-plan-bool-btn"
                            data-on={plan.needProduct ? '1' : '0'}
                            title="点击切换是否在画面中体现上传商品"
                            onClick={() => onChangePlan(plan.id, { needProduct: !plan.needProduct })}
                          >
                            {plan.needProduct ? '是' : '否'}
                          </button>
                        </td>
                        <td>
                          <div style={{ position: 'relative', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6 }}>
                            {plan.selectedGoods.length > 0 ? (
                              <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap', justifyContent: 'center' }}>
                                {plan.selectedGoods.map((g, gi) => (
                                  /* eslint-disable-next-line @next/next/no-img-element */
                                  <img
                                    key={`${plan.id}-g-${gi}`}
                                    src={g}
                                    alt="已选参考"
                                    style={{ width: 32, height: 32, borderRadius: 6, objectFit: 'cover', border: '1px solid var(--border)' }}
                                  />
                                ))}
                              </div>
                            ) : null}
                            <button
                              type="button"
                              className="ec-plan-pick-btn"
                              onClick={() => setPickerRowId(isPicking ? null : plan.id)}
                            >
                              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                                <rect width="18" height="18" x="3" y="3" rx="2" ry="2" />
                                <circle cx="9" cy="9" r="2" />
                                <path d="m21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21" />
                              </svg>
                              <span>{plan.selectedGoods.length ? `已选 ${plan.selectedGoods.length} 张` : '指定参考图'}</span>
                            </button>
                            {isPicking && productImages.length > 0 ? (
                              <div className="ec-plan-picker-pop">
                                <div className="ec-plan-picker-title">点选本屏参考商品图（不选则默认全部）</div>
                                <div className="ec-plan-picker-grid">
                                  {productImages.map((src, pi) => {
                                    const active = plan.selectedGoods.includes(src);
                                    return (
                                      <button
                                        key={`pick-${pi}`}
                                        type="button"
                                        className="ec-plan-picker-item"
                                        data-active={active ? '1' : '0'}
                                        onClick={() => {
                                          const next = active
                                            ? plan.selectedGoods.filter((u) => u !== src)
                                            : [...plan.selectedGoods, src];
                                          onChangePlan(plan.id, { selectedGoods: next });
                                        }}
                                      >
                                        {/* eslint-disable-next-line @next/next/no-img-element */}
                                        <img src={src} alt={`图 ${pi + 1}`} />
                                        {active ? <i>✓</i> : null}
                                      </button>
                                    );
                                  })}
                                </div>
                                <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 6 }}>
                                  <button
                                    type="button"
                                    className="ec-ghost"
                                    style={{ height: 24, padding: '0 8px', fontSize: 11 }}
                                    onClick={() => onChangePlan(plan.id, { selectedGoods: [] })}
                                  >
                                    恢复默认
                                  </button>
                                  <button
                                    type="button"
                                    className="ec-ghost"
                                    style={{ height: 24, padding: '0 10px', fontSize: 11 }}
                                    onClick={() => setPickerRowId(null)}
                                  >
                                    完成
                                  </button>
                                </div>
                              </div>
                            ) : null}
                          </div>
                        </td>
                        <td className="ec-plan-td-center">
                          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                            {onRegeneratePlan && plan.referenceImage ? (
                              <button
                                type="button"
                                className="ec-ghost"
                                disabled={running || Boolean(regeneratingId)}
                                title="单独重新拆解这一张竞品图"
                                style={{ height: 26, padding: '0 7px', fontSize: 11, whiteSpace: 'nowrap' }}
                                onClick={() => onRegeneratePlan(plan.id)}
                              >
                                {regeneratingId === plan.id ? '重拆中…' : '重拆'}
                              </button>
                            ) : null}
                            <button
                              type="button"
                              className="ec-plan-del-btn"
                              title="删除该条方案"
                              aria-label="删除该条方案"
                              onClick={() => onDeletePlan(plan.id)}
                            >
                              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                                <path d="M3 6h18" />
                                <path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6" />
                                <path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2" />
                                <line x1="10" x2="10" y1="11" y2="17" />
                                <line x1="14" x2="14" y1="11" y2="17" />
                              </svg>
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* 底栏 */}
        <footer className="ec-plan-foot">
          <span className="ec-plan-foot-meta">
            有效方案 <strong>{validPlans.length}</strong> 条 · 共生成 <strong>{totalImages}</strong> 张图
          </span>
          <div style={{ display: 'flex', gap: 10 }}>
            <button type="button" className="ec-plan-cancel-btn" onClick={onClose} disabled={running}>
              取消
            </button>
            <button
              type="button"
              className="ec-plan-confirm-btn"
              disabled={running || validPlans.length === 0}
              onClick={onConfirm}
            >
              {running ? '批量出图中…' : `开始设计（生成 ${totalImages} 张）`}
            </button>
          </div>
        </footer>
      </div>

      {hoverPreview ? (
        <div className="wp-tilt-hover-preview" style={{ left: hoverPreview.left, top: hoverPreview.top, zIndex: 4200 }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={hoverPreview.src} alt="预览" />
        </div>
      ) : null}
    </div>,
    document.body,
  );
}
