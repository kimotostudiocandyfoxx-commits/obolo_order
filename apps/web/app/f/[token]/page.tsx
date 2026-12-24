import type { Metadata } from 'next';
import { FriendLinkClient } from './FriendLinkClient';

/** /f/<token>: a friend LINK. Never indexed, never leaks the address to another site. Opening it only LOOKS (the core's preview); the confirm button is what uses it up. */
export const metadata: Metadata = { title: 'OBOLO', robots: { index: false, follow: false }, referrer: 'no-referrer' };

export default async function FriendLinkRoute({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  return <FriendLinkClient token={token} />;
}
