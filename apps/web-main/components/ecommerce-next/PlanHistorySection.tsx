'use client';

import * as React from 'react';
import { formatPlanTime, type SavedPlanRecord } from './planHistoryStore';

export function PlanHistorySection({
  records,
  activeId,
  onOpen,
  onDelete,
}: {
  records: SavedPlanRecord[];
  activeId: string | null;
  onOpen: (record: SavedPlanRecord) => void;
  onDelete: (id: string) => void;
}) {
  const [expanded, setExpanded] = React.useState(false);

  if (!records.length) return null;

  return (
    <section className="generate-control-section">
      <button
        type="button"
        className="ec-plan-hist-toggle"
        data-open={expanded ? '1' : '0'}
        onClick={() => setExpanded((v) => !v)}
      >
        <span className="ec-plan-hist-toggle__label">
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <circle cx="12" cy="12" r="9" />
            <polyline points="12 7 12 12 15 14" />
          </svg>
          <span>历史方案（{records.length}）</span>
        </span>
        <svg className="ec-plan-hist-toggle__chev" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="m6 9 6 6 6-6" />
        </svg>
      </button>

      {expanded ? (
        <div className="ec-plan-hist-list">
          {records.map((rec) => {
            const thumb = rec.plans.find((p) => p.referenceImage)?.referenceImage || rec.productImages[0] || '';
            const isActive = rec.id === activeId;
            return (
              <div className="ec-plan-hist-item" data-active={isActive ? '1' : '0'} key={rec.id}>
                {thumb ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img className="ec-plan-hist-thumb" src={thumb} alt={rec.title} />
                ) : (
                  <div className="ec-plan-hist-thumb ec-plan-hist-thumb--empty">—</div>
                )}
                <div className="ec-plan-hist-info">
                  <div className="ec-plan-hist-title" title={rec.title}>{rec.title}</div>
                  <div className="ec-plan-hist-meta">
                    {rec.plans.length} 条 · {formatPlanTime(rec.createdAt)}
                  </div>
                </div>
                <button
                  type="button"
                  className="ec-plan-hist-open"
                  onClick={() => onOpen(rec)}
                >
                  打开方案
                </button>
                <button
                  type="button"
                  className="ec-plan-hist-del"
                  title="删除这条历史方案"
                  aria-label="删除这条历史方案"
                  onClick={() => onDelete(rec.id)}
                >
                  ×
                </button>
              </div>
            );
          })}
        </div>
      ) : null}
    </section>
  );
}
