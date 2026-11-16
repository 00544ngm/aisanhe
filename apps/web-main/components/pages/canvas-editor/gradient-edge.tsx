'use client';

import React from 'react';
import { BaseEdge, getBezierPath } from '@xyflow/react';
import type { EdgeProps } from '@xyflow/react';

/**
 * 渐变流光连线。
 *
 * 每条边按自己的起止坐标生成一条 linearGradient（userSpaceOnUse，方向跟着边走），
 * 所以连线从上游节点的粉色渐变到下游节点的青蓝，方向永远是对的 ——
 * 不能用一个全局固定方向的渐变，否则反向/竖直线会看起来像"倒过来"。
 *
 * 上面再叠一条极短的白虚线，用 dashoffset 动画跑，形成"光点在线里流动"的效果。
 */
export const EDGE_GRADIENT_ID = (id: string) => `canvas-edge-grad-${id.replace(/[^a-zA-Z0-9_-]/g, '')}`;
export const EDGE_TYPES = { gradient: GradientEdge } as const;

export function GradientEdge({
  id,
  sourceX,
  sourceY,
  targetX,
  targetY,
  sourcePosition,
  targetPosition,
  markerEnd,
  selected,
}: EdgeProps) {
  const [path] = getBezierPath({
    sourceX,
    sourceY,
    sourcePosition,
    targetX,
    targetY,
    targetPosition,
    curvature: 0.3,
  });
  const gid = EDGE_GRADIENT_ID(id);

  // 选中时整条线变粉；未选中走 粉 → 青蓝 的渐变
  const from = selected ? '#ff9ecb' : '#ff58ae';
  const to = selected ? '#ff58ae' : '#39d5ff';

  return (
    <>
      <defs>
        <linearGradient
          id={gid}
          gradientUnits="userSpaceOnUse"
          x1={sourceX}
          y1={sourceY}
          x2={targetX}
          y2={targetY}
        >
          <stop offset="0%" stopColor={from} />
          <stop offset="100%" stopColor={to} />
        </linearGradient>
      </defs>

      {/* 主渐变线 */}
      <BaseEdge
        id={id}
        path={path}
        markerEnd={markerEnd}
        className={selected ? 'canvas-gradient-edge is-selected' : 'canvas-gradient-edge'}
        style={{
          stroke: `url(#${gid})`,
          strokeWidth: selected ? 3 : 2.4,
          fill: 'none',
          filter: selected
            ? 'drop-shadow(0 0 6px rgba(255,88,174,.55))'
            : 'drop-shadow(0 0 3px rgba(255,88,174,.22)) drop-shadow(0 0 3px rgba(57,213,255,.22))',
        }}
      />

      {/* 流动高光：一串很短的白点沿线跑。细一点、淡一点，别把整条线带成白色 */}
      <path
        d={path}
        className="canvas-edge-spark"
        fill="none"
        stroke="rgba(255,255,255,.72)"
        strokeWidth={selected ? 1.8 : 1.4}
        strokeLinecap="round"
        strokeDasharray="1.5 34"
        style={{ pointerEvents: 'none' }}
      />
    </>
  );
}
