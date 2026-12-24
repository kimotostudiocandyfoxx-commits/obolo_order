'use client';

import { Suspense } from 'react';
import { FriendLinkPage } from '@/components/friends/FriendLinkPage';

export function FriendLinkClient({ token }: { token: string }) {
  return <Suspense fallback={null}><FriendLinkPage token={token} /></Suspense>;
}
