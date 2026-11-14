import * as React from 'react';

/**
 * 金元宝图标（替换原来的多面体硬币）。
 * 尺寸沿用调用方的 className / 父级字号，颜色为足金渐变。
 */
export function FlightCoin({ className }: { className?: string }) {
  return (
    <span className={className} aria-hidden="true" style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}>
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <linearGradient id="yuanbaoGold" x1="12" y1="5" x2="12" y2="20" gradientUnits="userSpaceOnUse">
            <stop offset="0" stopColor="#FFE99A" />
            <stop offset="0.45" stopColor="#FFC93C" />
            <stop offset="1" stopColor="#DE9A16" />
          </linearGradient>
          <linearGradient id="yuanbaoShine" x1="8" y1="7" x2="15" y2="12" gradientUnits="userSpaceOnUse">
            <stop offset="0" stopColor="#FFF6CF" stopOpacity="0.95" />
            <stop offset="1" stopColor="#FFF6CF" stopOpacity="0" />
          </linearGradient>
        </defs>
        <path
          d="M3.6 9.1c0-2.2 3.8-4 8.4-4s8.4 1.8 8.4 4c0 1.1-.9 2.1-2.4 2.8.3 3.2 1.7 5.3 3.1 6.2-2.7 1.5-5.8 2.3-9.1 2.3s-6.4-.8-9.1-2.3c1.4-.9 2.8-3 3.1-6.2C4.5 11.2 3.6 10.2 3.6 9.1Z"
          fill="url(#yuanbaoGold)"
          stroke="#C88914"
          strokeWidth="0.7"
          strokeLinejoin="round"
        />
        <path d="M6.2 8.8c2.9-1.2 8.7-1.2 11.6 0" stroke="#B87716" strokeWidth="0.9" strokeLinecap="round" opacity="0.45" />
        <path d="M7.1 10.9c1.4-.5 2.4-.6 4-.6" stroke="url(#yuanbaoShine)" strokeWidth="1.4" strokeLinecap="round" />
      </svg>
    </span>
  );
}
