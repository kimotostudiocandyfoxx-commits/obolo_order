import { EnterApp } from '@/components/enter/EnterApp';

/** /enter: the front door of the new world (the Moon plaza on the real core). Stable member address; becomes the site's front door when NEXT_PUBLIC_NEW_WORLD=1 (lib/core/newWorld.ts). */
export default function EnterPage() { return <EnterApp />; }
