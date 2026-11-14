// Icon set ported verbatim from the captured markup of https://wangpaiai.com.
// Every <svg> below is the exact markup the site renders (attributes rewritten to JSX casing).
import * as React from 'react';

export type IconProps = React.SVGProps<SVGSVGElement> & { children?: React.ReactNode };

export function Cookie({ children, ...props }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...props}>
      <path d="M12 2a10 10 0 1 0 10 10 4 4 0 0 1-5-5 4 4 0 0 1-5-5"></path><path d="M8.5 8.5v.01"></path><path d="M16 15.5v.01"></path><path d="M12 12v.01"></path><path d="M11 17v.01"></path><path d="M7 14v.01"></path>
      {children}
    </svg>
  );
}

export function ChevronDown({ children, ...props }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" width="24" height="24" fill="currentColor" aria-hidden="true" {...props}>
      <path d="M7.41 8.59 12 13.17l4.59-4.58L18 10l-6 6-6-6 1.41-1.41z"></path>
      {children}
    </svg>
  );
}

export function Menu({ children, ...props }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" width="24" height="24" fill="currentColor" aria-hidden="true" {...props}>
      <path d="M3 6h18v2H3V6zm0 5h18v2H3v-2zm0 5h18v2H3v-2z"></path>
      {children}
    </svg>
  );
}

export function Search({ children, ...props }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" width="24" height="24" fill="currentColor" aria-hidden="true" {...props}>
      <path d="M15.5 14h-.79l-.28-.27a6.5 6.5 0 0 0 1.48-5.34C15.37 5.6 12.99 3.5 10.13 3.06A6.51 6.51 0 0 0 3.06 10.13c.44 2.86 2.54 5.24 5.33 5.78a6.5 6.5 0 0 0 5.34-1.48l.27.28v.79l4.25 4.25c.41.41 1.08.41 1.49 0 .41-.41.41-1.08 0-1.49L15.5 14zm-6 0C7.01 14 5 11.99 5 9.5S7.01 5 9.5 5 14 7.01 14 9.5 11.99 14 9.5 14z"></path>
      {children}
    </svg>
  );
}

export function Globe({ children, ...props }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" width="24" height="24" fill="currentColor" aria-hidden="true" {...props}>
      <path d="M11.99 2C6.47 2 2 6.48 2 12s4.47 10 9.99 10C17.52 22 22 17.52 22 12S17.52 2 11.99 2zm6.93 6h-2.95a15.65 15.65 0 0 0-1.38-3.56A8.03 8.03 0 0 1 18.92 8zM12 4.04c.83 1.2 1.48 2.53 1.91 3.96h-3.82c.43-1.43 1.08-2.76 1.91-3.96zM4.26 14C4.1 13.36 4 12.69 4 12s.1-1.36.26-2h3.38c-.08.66-.14 1.32-.14 2s.06 1.34.14 2H4.26zm.82 2h2.95c.32 1.25.78 2.45 1.38 3.56A7.99 7.99 0 0 1 5.08 16zm2.95-8H5.08a7.99 7.99 0 0 1 4.33-3.56A15.65 15.65 0 0 0 8.03 8zM12 19.96c-.83-1.2-1.48-2.53-1.91-3.96h3.82c-.43 1.43-1.08 2.76-1.91 3.96zM14.34 14H9.66c-.09-.66-.16-1.32-.16-2s.07-1.35.16-2h4.68c.09.65.16 1.32.16 2s-.07 1.34-.16 2zm.25 5.56c.6-1.11 1.06-2.31 1.38-3.56h2.95a8.03 8.03 0 0 1-4.33 3.56zM16.36 14c.08-.66.14-1.32.14-2s-.06-1.34-.14-2h3.38c.16.64.26 1.31.26 2s-.1 1.36-.26 2h-3.38z"></path>
      {children}
    </svg>
  );
}

export function Close({ children, ...props }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" width="24" height="24" fill="currentColor" aria-hidden="true" {...props}>
      <path d="M19 6.41 17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z"></path>
      {children}
    </svg>
  );
}

export function ArrowUpRight({ children, ...props }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...props}>
      <path d="M7 7h10v10"></path><path d="M7 17 17 7"></path>
      {children}
    </svg>
  );
}

export function ArrowRight({ children, ...props }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" width="24" height="24" fill="currentColor" aria-hidden="true" {...props}>
      <path d="M5 13h11.17l-4.88 4.88a.996.996 0 1 0 1.41 1.41l6.59-6.59a.996.996 0 0 0 0-1.41l-6.58-6.6a.996.996 0 1 0-1.41 1.41L16.17 11H5c-.55 0-1 .45-1 1s.45 1 1 1z"></path>
      {children}
    </svg>
  );
}

export function FilmIcon({ children, ...props }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...props}>
      <rect width="18" height="18" x="3" y="3" rx="2"></rect><path d="M7 3v18"></path><path d="M3 7.5h4"></path><path d="M3 12h18"></path><path d="M3 16.5h4"></path><path d="M17 3v18"></path><path d="M17 7.5h4"></path><path d="M17 16.5h4"></path>
      {children}
    </svg>
  );
}

export function Sparkle({ children, ...props }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" width="24" height="24" fill="currentColor" aria-hidden="true" {...props}>
      <path d="M12 2 14 9l7 2-7 2-2 7-2-7-7-2 7-2z"></path>
      {children}
    </svg>
  );
}

export function CategoryImage({ children, ...props }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" width="24" height="24" fill="currentColor" aria-hidden="true" {...props}>
      <path d="M21 19V5c0-1.1-.9-2-2-2H5c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2zM8.5 13.5l2.5 3.01L14.5 12l4.5 6H5l3.5-4.5z"></path>
      {children}
    </svg>
  );
}

export function CategoryVideo({ children, ...props }: IconProps) {
  return (
    <svg viewBox="0 0 512 512" width="24" height="24" fill="currentColor" aria-hidden="true" {...props}>
      <path fillRule="evenodd" clipRule="evenodd" d="M248.813 28.444c3.976 0 7.653 2.12 9.604 5.605l28.732 50.288h121.385c2.026 0 3.901.53 5.552 1.515s3.076 2.348 4.051 4.09l31.958 55.817c.976 1.742 1.501 3.635 1.501 5.604s-.525 3.862-1.501 5.604l-28.732 50.213 6.376 11.209 54.241 94.897.075.152c.975 1.741 1.501 3.635 1.501 5.604-.001 1.969-.526 3.862-1.501 5.604l-31.96 55.817c-.975 1.742-2.4 3.105-4.051 4.09a10.9 10.9 0 0 1-5.551 1.515h-57.466l-60.692 106.105c-.975 1.742-2.402 3.105-4.052 4.09a10.9 10.9 0 0 1-5.552 1.515h-63.843c-3.976 0-7.652-2.121-9.602-5.605l-28.734-50.288H89.243c-2.025 0-3.9-.53-5.551-1.515-1.65-.985-3.076-2.348-4.051-4.09l-31.96-55.817c-.975-1.742-1.5-3.635-1.5-5.604s.525-3.863 1.5-5.604l28.734-50.289L15.723 212.86c-.976-1.742-1.5-3.635-1.5-5.604s.524-3.862 1.5-5.604l31.883-55.893c.975-1.742 2.402-3.105 4.052-4.09a10.9 10.9 0 0 1 5.552-1.515h57.466l60.692-106.105c.975-1.742 2.4-3.105 4.051-4.09a10.9 10.9 0 0 1 5.551-1.515zm89.426 189.945L216.93 430.6l31.883 55.817.037-.065.038.065L376.59 263.1l31.944 55.79h63.919l-57.467-100.501zm-281.03-67.026 127.674 223.269h-63.755l-31.96 55.892h.043l-.043.076h114.933l38.336-67.026-121.31-212.211zM184.97 39.653l-57.541 100.501 38.336 67.026h242.769l31.96-55.817H184.971l31.959-55.817z"></path>
      {children}
    </svg>
  );
}

export function CategoryAudio({ children, ...props }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" width="24" height="24" fill="currentColor" aria-hidden="true" {...props}>
      <path d="M12 3a9 9 0 0 0-9 9v7c0 1.1.9 2 2 2h4v-8H5v-1a7 7 0 0 1 14 0v1h-4v8h4c1.1 0 2-.9 2-2v-7a9 9 0 0 0-9-9z"></path>
      {children}
    </svg>
  );
}

export function CategoryWorkflow({ children, ...props }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" width="24" height="24" fill="currentColor" aria-hidden="true" {...props}>
      <path d="M3 3h8v8H3V3zm10 0h8v8h-8V3zM3 13h8v8H3v-8zm10 0h8v8h-8v-8z"></path>
      {children}
    </svg>
  );
}

export function CategoryAssets({ children, ...props }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" width="24" height="24" fill="currentColor" aria-hidden="true" {...props}>
      <path d="M11.99 2C6.47 2 2 6.48 2 12s4.47 10 9.99 10C17.52 22 22 17.52 22 12S17.52 2 11.99 2zm6.93 6h-2.95a15.65 15.65 0 0 0-1.38-3.56A8.03 8.03 0 0 1 18.92 8zM12 4.04c.83 1.2 1.48 2.53 1.91 3.96h-3.82c.43-1.43 1.08-2.76 1.91-3.96zM4.26 14C4.1 13.36 4 12.69 4 12s.1-1.36.26-2h3.38c-.08.66-.14 1.32-.14 2s.06 1.34.14 2H4.26zm.82 2h2.95c.32 1.25.78 2.45 1.38 3.56A7.99 7.99 0 0 1 5.08 16zm2.95-8H5.08a7.99 7.99 0 0 1 4.33-3.56A15.65 15.65 0 0 0 8.03 8zM12 19.96c-.83-1.2-1.48-2.53-1.91-3.96h3.82c-.43 1.43-1.08 2.76-1.91 3.96zM14.34 14H9.66c-.09-.66-.16-1.32-.16-2s.07-1.35.16-2h4.68c.09.65.16 1.32.16 2s-.07 1.34-.16 2zm.25 5.56c.6-1.11 1.06-2.31 1.38-3.56h2.95a8.03 8.03 0 0 1-4.33 3.56zM16.36 14c.08-.66.14-1.32.14-2s-.06-1.34-.14-2h3.38c.16.64.26 1.31.26 2s-.1 1.36-.26 2h-3.38z"></path>
      {children}
    </svg>
  );
}

export function CategoryResources({ children, ...props }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" width="24" height="24" fill="currentColor" aria-hidden="true" {...props}>
      <path d="M11.99 2C6.47 2 2 6.48 2 12s4.47 10 9.99 10C17.52 22 22 17.52 22 12S17.52 2 11.99 2zm6.93 6h-2.95a15.65 15.65 0 0 0-1.38-3.56A8.03 8.03 0 0 1 18.92 8zM12 4.04c.83 1.2 1.48 2.53 1.91 3.96h-3.82c.43-1.43 1.08-2.76 1.91-3.96zM4.26 14C4.1 13.36 4 12.69 4 12s.1-1.36.26-2h3.38c-.08.66-.14 1.32-.14 2s.06 1.34.14 2H4.26zm.82 2h2.95c.32 1.25.78 2.45 1.38 3.56A7.99 7.99 0 0 1 5.08 16zm2.95-8H5.08a7.99 7.99 0 0 1 4.33-3.56A15.65 15.65 0 0 0 8.03 8zM12 19.96c-.83-1.2-1.48-2.53-1.91-3.96h3.82c-.43 1.43-1.08 2.76-1.91 3.96zM14.34 14H9.66c-.09-.66-.16-1.32-.16-2s.07-1.35.16-2h4.68c.09.65.16 1.32.16 2s-.07 1.34-.16 2zm.25 5.56c.6-1.11 1.06-2.31 1.38-3.56h2.95a8.03 8.03 0 0 1-4.33 3.56zM16.36 14c.08-.66.14-1.32.14-2s-.06-1.34-.14-2h3.38c.16.64.26 1.31.26 2s-.1 1.36-.26 2h-3.38z"></path>
      {children}
    </svg>
  );
}

export function Grid({ children, ...props }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" width="24" height="24" fill="currentColor" aria-hidden="true" {...props}>
      <path d="M3 3h8v8H3V3zm10 0h8v8h-8V3zM3 13h8v8H3v-8zm10 0h8v8h-8v-8z"></path>
      {children}
    </svg>
  );
}

export function ImageTool({ children, ...props }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" width="24" height="24" fill="currentColor" aria-hidden="true" {...props}>
      <path d="M21 19V5c0-1.1-.9-2-2-2H5c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2zM8.5 13.5l2.5 3.01L14.5 12l4.5 6H5l3.5-4.5z"></path>
      {children}
    </svg>
  );
}

export function VideoTool({ children, ...props }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" width="24" height="24" fill="currentColor" aria-hidden="true" {...props}>
      <path d="M17 10.5V7c0-.55-.45-1-1-1H4c-.55 0-1 .45-1 1v10c0 .55.45 1 1 1h12c.55 0 1-.45 1-1v-3.5l4 4v-11l-4 4z"></path>
      {children}
    </svg>
  );
}

export function HelpCircle({ children, ...props }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" width="24" height="24" fill="currentColor" aria-hidden="true" {...props}>
      <path d="M12 3a9 9 0 0 0-9 9v7c0 1.1.9 2 2 2h4v-8H5v-1a7 7 0 0 1 14 0v1h-4v8h4c1.1 0 2-.9 2-2v-7a9 9 0 0 0-9-9z"></path>
      {children}
    </svg>
  );
}

export function Chat({ children, ...props }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" width="24" height="24" fill="none" aria-hidden="true" {...props}>
      <path fill="currentColor" d="M12 3C6.9 3 3 6.4 3 10.4c0 2.2 1.08 4.14 2.86 5.46.28.2.45.53.45.88v2.35c0 .58.65.92 1.13.59l2.66-1.85c.24-.17.53-.24.81-.2.68.08 1.38.12 2.09.12 5.1 0 9-3.4 9-7.5S17.1 3 12 3Z"></path><circle cx="8.4" cy="10.4" r="1.3" fill="#ffffff"></circle><circle cx="12" cy="10.4" r="1.3" fill="#ffffff"></circle><circle cx="15.6" cy="10.4" r="1.3" fill="#ffffff"></circle>
      {children}
    </svg>
  );
}

export function Wechat({ children, ...props }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" width="24" height="24" fill="currentColor" strokeWidth={2} aria-hidden="true" {...props}>
      <path d="M8.691 2.188C3.891 2.188 0 5.476 0 9.53c0 2.212 1.17 4.203 3.002 5.55a.59.59 0 0 1 .213.665l-.39 1.48c-.019.07-.048.141-.048.213 0 .163.13.295.29.295a.326.326 0 0 0 .167-.054l1.903-1.114a.864.864 0 0 1 .717-.098 10.16 10.16 0 0 0 2.837.403c.276 0 .543-.027.811-.05-.857-2.578.157-4.972 1.932-6.446 1.703-1.415 3.882-1.98 5.853-1.838-.576-3.583-4.196-6.348-8.596-6.348zM5.785 5.991c.642 0 1.162.529 1.162 1.18a1.17 1.17 0 0 1-1.162 1.178A1.17 1.17 0 0 1 4.623 7.17c0-.651.52-1.18 1.162-1.18zm5.813 0c.642 0 1.162.529 1.162 1.18a1.17 1.17 0 0 1-1.162 1.178 1.17 1.17 0 0 1-1.162-1.178c0-.651.52-1.18 1.162-1.18zm5.34 2.867c-1.797-.052-3.746.512-5.28 1.786-1.72 1.428-2.687 3.72-1.78 6.22.942 2.453 3.666 4.229 6.884 4.229.826 0 1.622-.12 2.361-.336a.722.722 0 0 1 .598.082l1.584.926a.272.272 0 0 0 .14.047c.134 0 .24-.111.24-.247 0-.06-.023-.12-.038-.177l-.327-1.233a.582.582 0 0 1-.023-.156.49.49 0 0 1 .201-.398C23.024 18.48 24 16.82 24 14.98c0-3.21-2.931-5.837-6.656-6.088V8.89c-.135-.01-.27-.027-.407-.03zm-2.53 3.274c.535 0 .969.44.969.982a.976.976 0 0 1-.969.983.976.976 0 0 1-.969-.983c0-.542.434-.982.97-.982zm4.844 0c.535 0 .969.44.969.982a.976.976 0 0 1-.969.983.976.976 0 0 1-.969-.983c0-.542.434-.982.969-.982z"></path>
      {children}
    </svg>
  );
}

export function Telegram({ children, ...props }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" width="24" height="24" fill="currentColor" strokeWidth={2} aria-hidden="true" {...props}>
      <path d="M23.91 3.79 20.3 20.84c-.25 1.21-.98 1.5-2 .94l-5.5-4.07-2.66 2.57c-.3.3-.55.56-1.1.56-.72 0-.6-.27-.84-.95L6.3 13.7.85 12c-1.18-.35-1.19-1.16.26-1.75l21.26-8.2c.97-.43 1.9.24 1.54 1.74z"></path>
      {children}
    </svg>
  );
}

export function ChevronDownFaq({ children, ...props }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" width="24" height="24" fill="currentColor" aria-hidden="true" {...props}>
      <path d="M19 13H5v-2h14v2z"></path>
      {children}
    </svg>
  );
}

export function Link({ children, ...props }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" width="24" height="24" fill="currentColor" aria-hidden="true" {...props}>
      <path d="M8 5v14l11-7z"></path>
      {children}
    </svg>
  );
}

export function ModelVeo({ children, ...props }: IconProps) {
  return (
    <svg viewBox="0 0 340 340" width="24" height="24" fill="currentColor" aria-hidden="true" {...props}>
      <path d="M0 170C0 76.3 76.3 0 170 0c37.8 0 73.7 12.2 103.7 35.2l-39.5 51.3c-18.6-14.3-40.8-21.8-64.2-21.8-58.1 0-105.3 47.2-105.3 105.3S111.9 275.3 170 275.3c46.8 0 86.4-30.7 100.2-72.9H170v-64.7h170V170c0 93.7-76.3 170-170 170S0 263.7 0 170"></path>
      {children}
    </svg>
  );
}

export function ModelKling({ children, ...props }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" width="24" height="24" fill="currentColor" aria-hidden="true" {...props}>
      <path d="M21.973 15.22a287 287 0 0 1-2.218-1.758c-.4-.32-.825-.659-1.347-1.073 3.47-4.107 1.171-7.015-.336-8.523-1.883-1.884-4.869-2.44-7.824-1.922-3.49.613-6.526 2.806-8.331 6.02l-.317.562s3.7 2.937 4.357 3.455c-3.27 4.432-1.227 7.086-.223 8.091 1.477 1.477 3.952 2.296 6.207 2.296.62 0 1.256-.054 1.894-.166 3.49-.613 6.527-2.807 8.333-6.02l.317-.563-.507-.398zM5.264 9.508a317 317 0 0 0-1.706-1.355c1.608-2.515 4.11-4.224 6.948-4.722 1.782-.312 3.51-.112 4.96.548-3.776.91-7.148 3.758-8.802 6.645L5.262 9.507zm4.096-.265c2.787-3.17 6.368-4.578 7.995-3.146s.69 5.163-2.099 8.333c-2.787 3.17-6.368 4.577-7.995 3.146-1.627-1.433-.69-5.164 2.099-8.333m4.213 11.476c-1.783.313-3.509.113-4.96-.547 3.776-.91 7.149-3.758 8.801-6.644.548.435.988.785 1.402 1.116.534.427 1.046.835 1.704 1.355-1.608 2.516-4.109 4.225-6.947 4.722z"></path>
      {children}
    </svg>
  );
}

export function ModelRunway({ children, ...props }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" width="24" height="24" fill="currentColor" aria-hidden="true" {...props}>
      <path d="M20.678 14.063 17.99 11.38c5.666-.768 5.122-9.298-.61-9.298-2.358-.003-8.2.003-10.628 0-1.611-.018-3.192.878-4.011 2.266a4.7 4.7 0 0 0-.661 2.396c0 2.33.003 8.208 0 10.615-.005 5.726 8.526 6.262 9.31.616 1.55 1.437 3.572 4.27 5.99 4.05h-.002c4.038.123 6.254-5.183 3.3-7.96ZM8.594 17.36c.036 2.394-3.73 2.386-3.692 0V6.777A1.86 1.86 0 0 1 6.23 4.974c1.138-.367 2.396.577 2.364 1.768zM11.05 4.9h6.33c2.391-.039 2.394 3.723 0 3.684h-5.964c-.008-1.096.114-2.672-.366-3.684m5.027 13.764-.629-.632-4.029-4.022v-2.606h2.607l4.66 4.654c1.717 1.664-.944 4.323-2.61 2.606Z"></path>
      {children}
    </svg>
  );
}

export function ModelMiniMax({ children, ...props }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" width="24" height="24" fill="currentColor" aria-hidden="true" {...props}>
      <path d="M21.883 14.418c-.17-5.9-.992-8.025-3.715-10.123C12.355-.13 3.904 2.96 2.317 10.023 1.21 14.9 4.075 19.92 8.838 21.452c1.021.312 3.716.481 6.522.454 4.623-.085 4.934-.142 5.786-1.22.793-.991.907-1.615.709-6.266h.028zm-2.41.624c-.48 1.248-1.53.794-1.53-.624 0-1.417-.992-4.027-2.185-5.104-1.388-1.248-4.85-1.446-6.635-.312-2.637 1.645-2.779 6.267-.227 7.6 3.488 1.872 7.288-1.645 5.02-4.566-1.021-1.304-2.156-1.531-3.716-.71-.907.398-.851.369.143-.48.793-.71 1.446-.908 2.41-.71 3.772.767 4.425 5.162 1.22 8.055-1.333 1.248-4.424 1.389-6.125.368C.672 14.02 4.925 3.103 13.291 4.35c2.325.312 4.935 2.382 5.813 4.566.624 1.476.851 4.877.368 6.125z"></path>
      {children}
    </svg>
  );
}

export function ModelWan({ children, ...props }: IconProps) {
  return (
    <svg viewBox="0 0 512 512" width="24" height="24" fill="currentColor" aria-hidden="true" {...props}>
      <path fillRule="evenodd" clipRule="evenodd" d="M248.813 28.444c3.976 0 7.653 2.12 9.604 5.605l28.732 50.288h121.385c2.026 0 3.901.53 5.552 1.515s3.076 2.348 4.051 4.09l31.958 55.817c.976 1.742 1.501 3.635 1.501 5.604s-.525 3.862-1.501 5.604l-28.732 50.213 6.376 11.209 54.241 94.897.075.152c.975 1.741 1.501 3.635 1.501 5.604-.001 1.969-.526 3.862-1.501 5.604l-31.96 55.817c-.975 1.742-2.4 3.105-4.051 4.09a10.9 10.9 0 0 1-5.551 1.515h-57.466l-60.692 106.105c-.975 1.742-2.402 3.105-4.052 4.09a10.9 10.9 0 0 1-5.552 1.515h-63.843c-3.976 0-7.652-2.121-9.602-5.605l-28.734-50.288H89.243c-2.025 0-3.9-.53-5.551-1.515-1.65-.985-3.076-2.348-4.051-4.09l-31.96-55.817c-.975-1.742-1.5-3.635-1.5-5.604s.525-3.863 1.5-5.604l28.734-50.289L15.723 212.86c-.976-1.742-1.5-3.635-1.5-5.604s.524-3.862 1.5-5.604l31.883-55.893c.975-1.742 2.402-3.105 4.052-4.09a10.9 10.9 0 0 1 5.552-1.515h57.466l60.692-106.105c.975-1.742 2.4-3.105 4.051-4.09a10.9 10.9 0 0 1 5.551-1.515zm89.426 189.945L216.93 430.6l31.883 55.817.037-.065.038.065L376.59 263.1l31.944 55.79h63.919l-57.467-100.501zm-281.03-67.026 127.674 223.269h-63.755l-31.96 55.892h.043l-.043.076h114.933l38.336-67.026-121.31-212.211zM184.97 39.653l-57.541 100.501 38.336 67.026h242.769l31.96-55.817H184.971l31.959-55.817z"></path>
      {children}
    </svg>
  );
}

export function ModelNanoBanana({ children, ...props }: IconProps) {
  return (
    <svg viewBox="0 0 340 340" width="24" height="24" fill="currentColor" aria-hidden="true" {...props}>
      <path d="M0 170C0 76.3 76.3 0 170 0c37.8 0 73.7 12.2 103.7 35.2l-39.5 51.3c-18.6-14.3-40.8-21.8-64.2-21.8-58.1 0-105.3 47.2-105.3 105.3S111.9 275.3 170 275.3c46.8 0 86.4-30.7 100.2-72.9H170v-64.7h170V170c0 93.7-76.3 170-170 170S0 263.7 0 170"></path>
      {children}
    </svg>
  );
}

export function ModelVeo3({ children, ...props }: IconProps) {
  return (
    <svg viewBox="0 0 340 340" width="24" height="24" fill="currentColor" aria-hidden="true" {...props}>
      <path d="M0 170C0 76.3 76.3 0 170 0c37.8 0 73.7 12.2 103.7 35.2l-39.5 51.3c-18.6-14.3-40.8-21.8-64.2-21.8-58.1 0-105.3 47.2-105.3 105.3S111.9 275.3 170 275.3c46.8 0 86.4-30.7 100.2-72.9H170v-64.7h170V170c0 93.7-76.3 170-170 170S0 263.7 0 170"></path>
      {children}
    </svg>
  );
}

export function ModelSeedream({ children, ...props }: IconProps) {
  return (
    <svg viewBox="0 0 32 32" width="24" height="24" fill="currentColor" aria-hidden="true" {...props}>
      <path d="M5.915 25.44 1 26.702V4.311l4.915 1.263zm23.75 1.31-4.924 1.264V3l4.924 1.254zm-15.952-.627-4.915 1.264v-13.19l4.915 1.263zm3.21-13.883 4.925-1.264v13.19l-4.924-1.264z"></path>
      {children}
    </svg>
  );
}

export function ModelKling3({ children, ...props }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" width="24" height="24" fill="currentColor" aria-hidden="true" {...props}>
      <path d="M21.973 15.22a287 287 0 0 1-2.218-1.758c-.4-.32-.825-.659-1.347-1.073 3.47-4.107 1.171-7.015-.336-8.523-1.883-1.884-4.869-2.44-7.824-1.922-3.49.613-6.526 2.806-8.331 6.02l-.317.562s3.7 2.937 4.357 3.455c-3.27 4.432-1.227 7.086-.223 8.091 1.477 1.477 3.952 2.296 6.207 2.296.62 0 1.256-.054 1.894-.166 3.49-.613 6.527-2.807 8.333-6.02l.317-.563-.507-.398zM5.264 9.508a317 317 0 0 0-1.706-1.355c1.608-2.515 4.11-4.224 6.948-4.722 1.782-.312 3.51-.112 4.96.548-3.776.91-7.148 3.758-8.802 6.645L5.262 9.507zm4.096-.265c2.787-3.17 6.368-4.578 7.995-3.146s.69 5.163-2.099 8.333c-2.787 3.17-6.368 4.577-7.995 3.146-1.627-1.433-.69-5.164 2.099-8.333m4.213 11.476c-1.783.313-3.509.113-4.96-.547 3.776-.91 7.149-3.758 8.801-6.644.548.435.988.785 1.402 1.116.534.427 1.046.835 1.704 1.355-1.608 2.516-4.109 4.225-6.947 4.722z"></path>
      {children}
    </svg>
  );
}

export function ModelFlux2({ children, ...props }: IconProps) {
  return (
    <svg viewBox="0 0 490 345" width="24" height="24" fill="currentColor" aria-hidden="true" {...props}>
      <path d="M349.391 147.163h-52.114l-52.113-73.418L82.594 302.52h52.227l110.341-155.352h52.113L186.935 302.52h52.369l110.087-155.355v73.417l-58.013 81.949v42.597h-30.154l-.001.002h-52.114l.001-.002h-52.439l-.004.006h-52.113l.004-.006H0L245.164 0zM490 345.13h-52.114l-.001-.002h-30.156v-42.44l-58.338-82.106v-73.417z"></path>
      {children}
    </svg>
  );
}

export function ModelElevenLabs({ children, ...props }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" width="24" height="24" fill="currentColor" aria-hidden="true" {...props}>
      <path d="M2 0h6v24H2zM16 0h6v24h-6z"></path>
      {children}
    </svg>
  );
}

export function ModelMinimax({ children, ...props }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" width="24" height="24" fill="currentColor" aria-hidden="true" {...props}>
      <path d="M21.883 14.418c-.17-5.9-.992-8.025-3.715-10.123C12.355-.13 3.904 2.96 2.317 10.023 1.21 14.9 4.075 19.92 8.838 21.452c1.021.312 3.716.481 6.522.454 4.623-.085 4.934-.142 5.786-1.22.793-.991.907-1.615.709-6.266h.028zm-2.41.624c-.48 1.248-1.53.794-1.53-.624 0-1.417-.992-4.027-2.185-5.104-1.388-1.248-4.85-1.446-6.635-.312-2.637 1.645-2.779 6.267-.227 7.6 3.488 1.872 7.288-1.645 5.02-4.566-1.021-1.304-2.156-1.531-3.716-.71-.907.398-.851.369.143-.48.793-.71 1.446-.908 2.41-.71 3.772.767 4.425 5.162 1.22 8.055-1.333 1.248-4.424 1.389-6.125.368C.672 14.02 4.925 3.103 13.291 4.35c2.325.312 4.935 2.382 5.813 4.566.624 1.476.851 4.877.368 6.125z"></path>
      {children}
    </svg>
  );
}

export function PlayIcon({ children, ...props }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" width="24" height="24" fill="currentColor" aria-hidden="true" {...props}>
      <path d="M8 5v14l11-7z"></path>
      {children}
    </svg>
  );
}

export const BRAND_ICONS: Record<string, React.ComponentType<IconProps>> = {
  "veo": ModelVeo,
  "kling": ModelKling,
  "runway": ModelRunway,
  "minimax": ModelMiniMax,
  "wan": ModelWan,
  "nano-banana": ModelNanoBanana,
  "seedream": ModelSeedream,
  "flux": ModelFlux2,
  "elevenlabs": ModelElevenLabs,
};
