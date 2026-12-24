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
  planning = false,
  planningProgress = null,
  generatingIds = [],
  submittedIds = [],
  regeneratingId = null,
  onChangePlan,
  onDeletePlan,
  onRegeneratePlan,
  onClose,
  onConfirm,
  onConfirmSelected,
  onRunSingle,
}: {
  open: boolean;
  title: string;
  productImages: string[];
  plans: SuitePlanItem[];
  perPlanCount?: number;
  running?: boolean;
  planning?: boolean;
  planningProgress?: { done: number; total: number; stage?: string } | null;
  generatingIds?: string[];
  submittedIds?: string[];
  regeneratingId?: string | null;
  onChangePlan: (id: string, patch: Partial<SuitePlanItem>) => void;
  onDeletePlan: (id: string) => void;
  onRegeneratePlan?: (id: string) => void;
  onClose: () => void;
  onConfirm: () => void;
  onConfirmSelected?: (ids: string[]) => void;
  onRunSingle?: (id: string) => void;
}) {
  const [pickerRowId, setPickerRowId] = React.useState<string | null>(null);
  const [hoverPreview, setHoverPreview] = React.useState<{ src: string; left: number; top: number } | null>(null);
  const [selectedIds, setSelectedIds] = React.useState<Set<string>>(() => new Set());
  const seenReadyRef = React.useRef<Set<string>>(new Set());
  const submittedSet = React.useMemo(() => new Set(submittedIds), [submittedIds]);

  // 每次打开弹窗或有新方案构思就绪时，自动勾上「尚未出过图的新就绪条目」；已出过图的默认不自动勾（仍可手动勾选再出）
  React.useEffect(() => {
    if (!open) {
      seenReadyRef.current = new Set();
      setSelectedIds(new Set());
      return;
    }
    const currentIds = new Set(plans.map((p) => p.id));
    setSelectedIds((prev) => {
      let changed = false;
      const next = new Set<string>();
      prev.forEach((id) => {
        if (currentIds.has(id)) next.add(id);
        else changed = true;
      });
      for (const p of plans) {
        if (p.prompt.trim() && !seenReadyRef.current.has(p.id)) {
          seenReadyRef.current.add(p.id);
          if (!submittedSet.has(p.id)) {
            next.add(p.id);
            changed = true;
          }
        }
      }
      return changed ? next : prev;
    });
  }, [open, plans, submittedSet]);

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
  const checkedValidPlans = validPlans.filter((p) => selectedIds.has(p.id));
  const selectedCount = onConfirmSelected ? checkedValidPlans.length : validPlans.length;
  const totalImages = selectedCount * Math.max(1, perPlanCount);
  const allReadySelected = validPlans.length > 0 && checkedValidPlans.length === validPlans.length;
  const generatingSet = new Set(generatingIds);

  const toggleSelectOne = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleSelectAll = () => {
    if (allReadySelected) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(validPlans.map((p) => p.id)));
    }
  };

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
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="ec-plan-modal" onClick={(e) => e.stopPropagation()}>
        {/* 顶栏 */}
        <header className="ec-plan-head">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <strong>{title}</strong>
            <span className="ec-plan-badge">{plans.length} 条方案</span>
            {planning && planningProgress ? (
              <span
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6,
                  padding: '2px 10px',
                  borderRadius: 999,
                  fontSize: 11.5,
                  fontWeight: 500,
                  background: 'color-mix(in srgb, var(--accent-pink, #ff2f92) 14%, transparent)',
                  color: 'var(--accent-pink, #ff2f92)',
                }}
              >
                <span>构思中 {planningProgress.done}/{planningProgress.total}</span>
                <span style={{ opacity: 0.85 }}>· 已就绪的可先勾选出图</span>
              </span>
            ) : null}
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
                    {onConfirmSelected ? (
                      <th style={{ width: 42, textAlign: 'center' }}>
                        <input
                          type="checkbox"
                          checked={allReadySelected}
                          disabled={validPlans.length === 0}
                          onChange={toggleSelectAll}
                          title={allReadySelected ? '取消全选' : '全选已就绪方案'}
                          style={{ accentColor: 'var(--accent-pink, #ff2f92)', width: 15, height: 15, cursor: 'pointer' }}
                        />
                      </th>
                    ) : null}
                    <th style={{ width: 52 }}>序号</th>
                    <th style={{ width: 132 }}>{plans.some((p) => p.referenceImage) ? '模仿图' : '屏位 / 类型'}</th>
                    <th>新图画面描述</th>
                    <th style={{ width: 100 }}>是否体现商品</th>
                    <th style={{ width: 162 }}>指定参考商品图</th>
                    <th style={{ width: onRunSingle ? 116 : 84 }}>操作</th>
                  </tr>
                </thead>
                <tbody>
                  {plans.map((plan, idx) => {
                    const isPicking = pickerRowId === plan.id;
                    const isReady = Boolean(plan.prompt.trim());
                    const isAnalyzing = !isReady && (plan.status === 'running' || (planning && plan.status === 'draft'));
                    const isRowGenerating = generatingSet.has(plan.id);
                    const isRowSubmitted = submittedSet.has(plan.id);
                    const isChecked = isReady && selectedIds.has(plan.id);
                    return (
                      <tr key={plan.id} style={isAnalyzing ? { opacity: 0.72 } : undefined}>
                        {onConfirmSelected ? (
                          <td className="ec-plan-td-center">
                            <input
                              type="checkbox"
                              checked={isChecked}
                              disabled={!isReady}
                              onChange={() => toggleSelectOne(plan.id)}
                              title={isReady ? (isChecked ? '取消选中' : isRowSubmitted ? '已出过图，可重新勾选再出' : '勾选此条出图') : '构思完成后可勾选'}
                              style={{ accentColor: 'var(--accent-pink, #ff2f92)', width: 15, height: 15, cursor: isReady ? 'pointer' : 'not-allowed' }}
                            />
                          </td>
                        ) : null}
                        <td className="ec-plan-td-center">
                          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4 }}>
                            <span>{idx + 1}</span>
                            {isRowSubmitted && !isRowGenerating ? (
                              <span
                                style={{
                                  fontSize: 10,
                                  lineHeight: 1.2,
                                  padding: '1px 5px',
                                  borderRadius: 999,
                                  background: 'rgba(16, 185, 129, 0.14)',
                                  color: '#10b981',
                                  fontWeight: 600,
                                  whiteSpace: 'nowrap',
                                }}
                                title="这条方案已提交过出图，仍可手动勾选或点「再出」重新生成"
                              >
                                已出图
                              </span>
                            ) : null}
                          </div>
                        </td>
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
                          {isAnalyzing ? (
                            <div
                              style={{
                                minHeight: 84,
                                borderRadius: 8,
                                border: '1px dashed var(--border)',
                                background: 'var(--bg-secondary)',
                                display: 'flex',
                                flexDirection: 'column',
                                alignItems: 'center',
                                justifyContent: 'center',
                                gap: 6,
                                padding: '12px 10px',
                                fontSize: 12,
                                color: 'var(--text-secondary)',
                              }}
                            >
                              <span style={{ color: 'var(--accent-pink, #ff2f92)', fontWeight: 600 }}>正在构思这条方案…</span>
                              <span style={{ fontSize: 11, opacity: 0.78 }}>其他已就绪的方案可先勾选或直接点右侧「出图」</span>
                            </div>
                          ) : (
                            <>
                              {plan.status === 'error' && plan.error ? (
                                <div style={{ fontSize: 11.5, color: '#ef4444', marginBottom: 6 }}>
                                  构思/出图异常：{plan.error}
                                </div>
                              ) : null}
                              <textarea
                                className="ec-plan-textarea"
                                rows={4}
                                value={plan.prompt}
                                placeholder="填写该屏的画面构图、光影、文案与产品要求…"
                                onChange={(e) => onChangePlan(plan.id, { prompt: e.target.value })}
                              />
                            </>
                          )}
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
                          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 4, flexWrap: 'wrap', justifyContent: 'center' }}>
                            {onRunSingle ? (
                              <button
                                type="button"
                                className="ec-ghost"
                                disabled={!isReady || isRowGenerating}
                                title={isReady ? '只生成这一条方案（不关闭弹窗，可继续看其他条）' : '等待构思完成'}
                                style={{
                                  height: 26,
                                  padding: '0 8px',
                                  fontSize: 11,
                                  fontWeight: 600,
                                  whiteSpace: 'nowrap',
                                  color: isReady && !isRowGenerating ? 'var(--accent-pink, #ff2f92)' : undefined,
                                  borderColor: isReady && !isRowGenerating ? 'color-mix(in srgb, var(--accent-pink, #ff2f92) 55%, var(--border))' : undefined,
                                }}
                                onClick={() => onRunSingle(plan.id)}
                              >
                                {isRowGenerating ? '出图中…' : isRowSubmitted ? '再出' : '出图'}
                              </button>
                            ) : null}
                            {onRegeneratePlan && plan.referenceImage ? (
                              <button
                                type="button"
                                className="ec-ghost"
                                disabled={isAnalyzing || isRowGenerating || Boolean(regeneratingId)}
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
            已就绪 <strong>{validPlans.length}</strong>/{plans.length} 条
            {onConfirmSelected ? (
              <>
                {' · '}已勾选 <strong>{checkedValidPlans.length}</strong> 条
              </>
            ) : null}
            {' · '}本次生成 <strong>{totalImages}</strong> 张图
          </span>
          <div style={{ display: 'flex', gap: 10 }}>
            <button type="button" className="ec-plan-cancel-btn" onClick={onClose}>
              {planning ? '收起（后台继续构思）' : '关闭'}
            </button>
            <button
              type="button"
              className="ec-plan-confirm-btn"
              disabled={(running && !planning) || selectedCount === 0}
              onClick={() => {
                if (onConfirmSelected) {
                  onConfirmSelected(checkedValidPlans.map((p) => p.id));
                } else {
                  onConfirm();
                }
              }}
            >
              {running && !planning
                ? '批量出图中…'
                : onConfirmSelected
                  ? `生成已选（${totalImages} 张）`
                  : `开始设计（生成 ${totalImages} 张）`}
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
