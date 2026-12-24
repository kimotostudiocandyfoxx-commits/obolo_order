import type { Metadata } from 'next';
import { JoinClient } from './JoinClient';

/** /join/<code>: the invite LINK. Never indexed, never leaks the address to another site. Opening it only LOOKS at the invite (the core's preview); the sign-up is what uses it up. */
export const metadata: Metadata = { title: 'OBOLO', robots: { index: false, follow: false }, referrer: 'no-referrer' };

export default async function JoinPage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  return <JoinClient code={code} />;
}
