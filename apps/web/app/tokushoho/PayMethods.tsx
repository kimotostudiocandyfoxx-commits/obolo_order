'use client';

import { useEffect, useState } from 'react';
import { getApi } from '@/lib/api';

/**
 * 〔支払方法〕 on the 特定商取引法に基づく表記: the Stripe methods always; KOMOJU's (キャリア決済・電子マネー) only while that
 * path is on on the server (GET /billing/providers, public).
 */
export function PayMethods({ stripe }: { stripe: string }) {
  const [komoju, setKomoju] = useState(false);
  useEffect(() => {
    getApi()
      .payProviders()
      .then((p) => setKomoju(p.komoju))
      .catch(() => setKomoju(false));
  }, []);
  return (
    <>
      {stripe}
      {komoju && '。マナジェムとオーダーパスは、キャリア決済・電子マネーなど（KOMOJU による決済）でもお支払いになれます。'}
    </>
  );
}
