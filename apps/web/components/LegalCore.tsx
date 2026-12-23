import type { ReactNode } from 'react';
import { parseLegal, type Part } from '@/lib/legal/render';
import { CORE_PATHS } from '@/lib/core/paths';

const part = (p: Part, i: number): ReactNode =>
  p.todo ? (
    <mark key={i} data-todo style={{ background: '#ffe9a8', border: '1px dashed #b07a00', borderRadius: 6, padding: '1px 6px', margin: '0 2px', fontStyle: 'normal' }}>
      要確認: {p.text}
    </mark>
  ) : (
    <span key={i}>{p.text}</span>
  );

/** renders one of the core legal texts (lib/legal). "要確認" boxes mark what the owner / lawyer must still decide. */
export function LegalCore({ md }: { md: string }) {
  return (
    <main className="pt-safe pb-safe mx-auto min-h-svh max-w-md px-4 py-4" data-legal-core>
      <a href={CORE_PATHS.account} aria-label="もどる" className="btn btn-ghost inline-flex h-11 w-11 items-center justify-center text-lg">←</a>
      <div className="mt-3 text-[15px] leading-7">
        {parseLegal(md).map((b, i) =>
          b.kind === 'h1' ? <h1 key={i} className="my-3 text-2xl font-black">{b.parts.map(part)}</h1>
          : b.kind === 'h2' ? <h2 key={i} className="mb-1 mt-5 text-lg font-black">{b.parts.map(part)}</h2>
          : b.kind === 'li' ? <p key={i} className="my-1 pl-4 -indent-4">・{b.parts.map(part)}</p>
          : <p key={i} className="my-2">{b.parts.map(part)}</p>,
        )}
      </div>
    </main>
  );
}
