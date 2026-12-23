import { LegalCore } from '@/components/LegalCore';
import { NOTICE_CORE } from '@/lib/legal/privacyCore';

export const metadata = { title: 'おしらせ' };

/** stage 5C: the core's own legal page (the old /notice is untouched); "要確認" boxes are the owner's / lawyer's open decisions (design/spec/moon-core/LEGAL-TODO-JA.md) */
export default function Page() {
  return <LegalCore md={NOTICE_CORE} />;
}
