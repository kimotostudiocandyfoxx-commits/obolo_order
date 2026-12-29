'use client';

import { useEffect } from 'react';
import { resetMockPosted, setMockPostFail, type PostFailCode } from '@/lib/works/post';

/** lab only: a forced core failure for the mock post, and links that switch the piece states */
export function FurnLabControls({ postfail }: { postfail: string | null }) {
  useEffect(() => { resetMockPosted(); setMockPostFail((postfail as PostFailCode | null) || null); return () => setMockPostFail(null); }, [postfail]);
  const link = (label: string, qs: string) => <a key={label} href={`?${qs}`} style={{ color: '#fff', background: '#0007', padding: '3px 8px', borderRadius: 8, fontSize: 11, textDecoration: 'none' }}>{label}</a>;
  return (
    <div data-furn-lab style={{ position: 'fixed', right: 6, top: 66, zIndex: 60, display: 'flex', gap: 4, flexWrap: 'wrap', maxWidth: '70vw' }}>
      {link('real', 'furnstate=real')}{link('all awake', 'furnstate=all')}{link('all asleep', 'furnstate=none')}
      {link('offline', 'postfail=NETWORK')}{link('already', 'postfail=ALREADY_POSTED')}{link('reduced', 'reduced=1')}
    </div>
  );
}
