import { LegalCore } from '@/components/LegalCore';
import { PRIVACY_CORE } from '@/lib/legal/privacyCore';

export const metadata = { title: 'プライバシーポリシー' };

/** stage 5C: the core's own legal page (the old /privacy is untouched); "要確認" boxes are the owner's / lawyer's open decisions (design/spec/moon-core/LEGAL-TODO-JA.md) */
export default function Page() {
  return <LegalCore md={PRIVACY_CORE} />;
}
