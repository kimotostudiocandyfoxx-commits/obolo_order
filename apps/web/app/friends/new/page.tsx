import { Suspense } from 'react';
import { BecomeFriends } from '@/components/friends/BecomeFriends';

/** /friends/new: 「ともだちに なる」: my friend link as a QR + one send button (the quiet 「コードを いれる」 fallback is on the same screen). */
export default function Page() { return <Suspense fallback={null}><BecomeFriends /></Suspense>; }
