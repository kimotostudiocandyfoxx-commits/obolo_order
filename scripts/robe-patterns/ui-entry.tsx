// Offline layout check of the fitting-room robe tab (esbuild bundle, playwright). Not shipped.
import React from 'react';
import { createRoot } from 'react-dom/client';
import { FittingUi } from '../../apps/web/components/temple/fp/FittingUi';
const q = new URLSearchParams(location.search);
createRoot(document.getElementById('r')!).render(<div style={{ position: 'relative', height: '100vh', background: '#f3ecd9' }}><FittingUi draft={{ animal: 'wolf', colour: (q.get('c') ?? 'mint') as never, look: 'soft', robe: (q.get('robe') ?? 'classic') as never }} tab="robe" onTab={() => {}} onPick={() => {}} onSave={() => {}} onRevert={() => {}} net="idle" error={null} changed={false} /></div>);
