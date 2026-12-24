'use client';

import { Suspense } from 'react';
import { LoginFlow } from '@/components/login/LoginFlow';

export function JoinClient({ code }: { code: string }) {
  return <Suspense fallback={null}><LoginFlow joinCode={decodeURIComponent(code)} /></Suspense>;
}
