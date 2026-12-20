'use client';

import dynamic from 'next/dynamic';

/**
 * /lab/moon-bati: the Moon form of Bati (oval cream body, the regular face, painted flapping wings) on its own.
 * Queries: ?wing=1|2|3 (butterfly | crescent | cloud-puff)  ?view=front|side|back|close  ?carry=1|2|3|0 (hug | lantern | on-back | none)  ?mode=idle|fly|follow|present  ?t=<seconds> (freeze at that time, for stills)
 * In the Moon plaza: /lab/moon3d?bati=moon (default) | jupiter, and ?batiwing=1|2|3.
 */
const MoonBatiLab = dynamic(() => import('@/components/lab/planetmini/MoonBatiLab').then((m) => m.MoonBatiLab), { ssr: false });

export default function MoonBatiPage() {
  return <MoonBatiLab />;
}
