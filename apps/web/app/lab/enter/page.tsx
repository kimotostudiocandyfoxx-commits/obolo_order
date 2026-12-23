import type { Metadata } from 'next';
import { EnterApp } from '@/components/enter/EnterApp';

/**
 * /lab/enter: the new world's front door (stage 5A). Reached with ?core=1 (the core flag is remembered for the browser session). Not linked from the old app, not indexed;
 * the old home stays the default for everyone. See components/enter/EnterApp.tsx and design/spec/moon-core/ENTRY.md.
 */
export const metadata: Metadata = { robots: { index: false, follow: false } };
export default function EnterPage() { return <EnterApp />; }
