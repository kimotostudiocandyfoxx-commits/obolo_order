import { LegalCore } from '@/components/LegalCore';
import { TERMS_CORE } from '@/lib/legal/termsCore';

export const metadata = { title: '利用規約' };

/** stage 5C: the core's own legal page (the old /terms is untouched); "要確認" boxes are the owner's / lawyer's open decisions (design/spec/moon-core/LEGAL-TODO-JA.md) */
export default function Page() {
  return <LegalCore md={TERMS_CORE} />;
}
