'use client';

import * as React from 'react';
import { useParams } from 'next/navigation';
import { CanvasSpace } from '@/components/pages/CanvasSpace';

type Space = React.ComponentProps<typeof CanvasSpace>['space'];

export default function Page() {
  const { id } = useParams<{ id: string }>();
  const [space, setSpace] = React.useState<Space | null>(null);
  const [credits, setCredits] = React.useState<number | null>(null);
  const [error, setError] = React.useState('');
  const refreshCredits = React.useCallback(async () => {
    const res = await fetch('/api/auth/session', { credentials: 'include' });
    if (!res.ok) return;
    const session = await res.json();
    const creditsNum = Number(session?.user?.credits ?? 0) || Number(session?.user?.coins ?? 0) * 10;
    setCredits(creditsNum > 0 ? Math.round(creditsNum) / 10 : null);
  }, []);

  React.useEffect(() => {
    let alive = true;
    void (async () => {
      try {
        const [spaceRes, sessionRes] = await Promise.all([
          fetch(`/api/spaces/${id}`, { credentials: 'include' }),
          fetch('/api/auth/session', { credentials: 'include' }),
        ]);
        if (spaceRes.status === 404) throw new Error('空间不存在或已被删除');
        if (!spaceRes.ok) throw new Error(`空间加载失败（HTTP ${spaceRes.status}）`);
        const data = await spaceRes.json();
        const session = sessionRes.ok ? await sessionRes.json() : null;
        const creditsNum = Number(session?.user?.credits ?? 0) || Number(session?.user?.coins ?? 0) * 10;
        if (!alive) return;
        setCredits(creditsNum > 0 ? Math.round(creditsNum) / 10 : null);
        setSpace(data.space);
      } catch (e) {
        if (alive) setError(e instanceof Error ? e.message : String(e));
      }
    })();
    return () => { alive = false; };
  }, [id]);

  if (error) {
    return (
      <div style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', gap: 12, color: '#ececef', background: '#0b0e12' }}>
        <div>{error}</div>
        <a href="/canvas" style={{ color: '#ff6aa8' }}>返回我的空间</a>
      </div>
    );
  }
  if (!space) return <div role="status" style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', color: '#ececef', background: '#0b0e12' }}>正在准备你的空间…</div>;
  return <CanvasSpace space={space} userCredits={credits} onSaved={refreshCredits} />;
}
