'use client';

import { useState } from 'react';
import { FLOOR_PRESETS, MAX_FLOORS, NAME_MAX, cleanName, type FloorView } from '@/lib/interior/model';
import { BrushChip, FONT, Glyph, INK, PAPER } from './ui';

/**
 * The floors as folders (a bottom sheet in thumb reach):
 *   mode 'list'  visitors: the floor names for a quick jump. Owner (edit): rename (preset chips + free text, max 8), up / down, delete.
 *   mode 'pick'  owner: "which floor should this work go to?" — every other floor plus a new one (name it first), max 8 floors.
 */
export function FloorSheet({ mode, floors, current, owner, onClose, onJump, onRename, onMove, onDelete, onPick }: {
  mode: 'list' | 'pick';
  floors: FloorView[];
  current: number;
  owner: boolean;
  onClose: () => void;
  onJump: (f: number) => void;
  onRename: (id: string, name: string) => void;
  onMove: (id: string, dir: -1 | 1) => void;
  onDelete: (id: string) => void;
  onPick: (target: string | 'new', name?: string) => void;
}) {
  const [renaming, setRenaming] = useState<string | null>(null);
  const [draft, setDraft] = useState('');
  const [naming, setNaming] = useState(false);
  const stop = (e: React.PointerEvent) => e.stopPropagation();
  const canNew = floors.length < MAX_FLOORS || floors[current]?.works.length === 1;

  const nameEditor = (apply: (n: string) => void, cancel: () => void) => (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8, padding: '8px 2px' }}>
      <div style={{ display: 'flex', gap: 8 }}>
        <input
          autoFocus
          value={draft}
          maxLength={NAME_MAX}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && cleanName(draft) && apply(draft)}
          placeholder="なまえ（8文字まで）"
          data-testid="floor-name-input"
          style={{ flex: 1, minWidth: 0, height: 44, borderRadius: 14, border: `2px solid ${INK}33`, background: '#fffdf6', color: INK, font: `800 16px ${FONT}`, padding: '0 12px' }}
        />
        <BrushChip onClick={() => cleanName(draft) && apply(draft)} disabled={!cleanName(draft)} testid="floor-name-ok"><Glyph k="check" />OK</BrushChip>
      </div>
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
        {FLOOR_PRESETS.map((p) => (
          <button key={p} onClick={() => setDraft(p)} style={{ height: 34, padding: '0 10px', borderRadius: 99, border: `2px solid ${draft === p ? '#d9a94b' : `${INK}22`}`, background: draft === p ? '#f7d9a6' : PAPER, color: INK, font: `700 13px ${FONT}` }}>{p}</button>
        ))}
        <button onClick={cancel} style={{ height: 34, padding: '0 10px', borderRadius: 99, border: 'none', background: 'transparent', color: INK, font: `700 13px ${FONT}`, opacity: 0.7 }}>やめる</button>
      </div>
    </div>
  );

  return (
    <div style={{ position: 'absolute', inset: 0, zIndex: 9 }} onPointerDown={(e) => (stop(e), onClose())} data-testid="floor-sheet" data-mode={mode}>
      <div style={{ position: 'absolute', inset: 0, background: 'rgba(50,28,10,.35)' }} />
      <div
        onPointerDown={stop}
        style={{ position: 'absolute', left: 8, right: 8, bottom: 'max(8px, env(safe-area-inset-bottom))', maxHeight: '72%', overflowY: 'auto', background: PAPER, borderRadius: 24, border: `2px solid ${INK}33`, boxShadow: '0 4px 0 #d9c49a', padding: '14px 14px 16px', color: INK, fontFamily: FONT, animation: 'ir-in .25s both' }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
          <div style={{ font: `800 17px ${FONT}` }}>{mode === 'pick' ? 'どの階にかざる？' : owner ? '階（フォルダ）' : '階のいちらん'}</div>
          <span style={{ font: `700 12px ${FONT}`, opacity: 0.7 }}>{floors.length} / {MAX_FLOORS} 階 ・ {floors.reduce((n, f) => n + f.works.length, 0)} / 88 点</span>
        </div>
        {mode === 'list' && owner && <div style={{ font: `600 12px ${FONT}`, opacity: 0.75, marginBottom: 8 }}>1かいが入口。見てほしい順にならべてね</div>}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {floors.map((f, i) => {
            if (mode === 'pick' && i === current) return null;
            const editing = renaming === f.id;
            return (
              <div key={f.id} style={{ borderRadius: 16, border: `2px solid ${i === current && mode === 'list' ? '#d9a94b' : `${INK}1f`}`, background: i === current && mode === 'list' ? '#fbe7c2' : '#fffaf0', padding: '6px 8px' }} data-testid={`floor-row-${i}`}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, minHeight: 44 }}>
                  <button
                    onClick={() => (mode === 'pick' ? onPick(f.id) : onJump(i))}
                    style={{ flex: 1, minWidth: 0, display: 'flex', alignItems: 'center', gap: 10, background: 'none', border: 'none', color: INK, padding: 0, textAlign: 'left', minHeight: 44 }}
                  >
                    <span style={{ width: 30, height: 30, borderRadius: 99, background: '#c98a4e', color: '#fff4d8', display: 'grid', placeItems: 'center', font: `800 14px ${FONT}`, flex: 'none' }}>{i + 1}</span>
                    {/* the floor's first three works as a tiny fan */}
                    <span style={{ position: 'relative', width: 36, height: 34, flex: 'none' }}>
                      {f.works.slice(0, 2).map((w, k) => (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img key={w.id} src={w.image} alt="" style={{ position: 'absolute', left: k * 8, top: 0, width: 28, height: 34, objectFit: 'cover', borderRadius: 6, border: '2px solid #fff', boxShadow: '0 1px 0 #d9c49a', rotate: `${(k - 1) * 6}deg` }} />
                      ))}
                    </span>
                    <span style={{ flex: 1, minWidth: 0, lineHeight: 1.15 }}>
                      <span style={{ display: 'block', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', font: `800 15px ${FONT}` }}>{f.name}</span>
                      <span style={{ font: `700 11px ${FONT}`, opacity: 0.7 }}>{f.works.length}点</span>
                    </span>
                  </button>
                  {mode === 'list' && owner && !editing && (
                    <span style={{ display: 'flex', gap: 3, flex: 'none' }}>
                      <IconBtn label="なまえをかえる" onClick={() => (setRenaming(f.id), setDraft(f.name))} k="edit" testid={`floor-rename-${i}`} />
                      <IconBtn label="まえの階へ" onClick={() => onMove(f.id, -1)} k="up" disabled={i === 0} testid={`floor-up-${i}`} />
                      <IconBtn label="うしろの階へ" onClick={() => onMove(f.id, 1)} k="down" disabled={i === floors.length - 1} testid={`floor-down-${i}`} />
                    </span>
                  )}
                </div>
                {editing && (
                  <>
                    {nameEditor((n) => (onRename(f.id, n), setRenaming(null)), () => setRenaming(null))}
                    {floors.length > 1 && (
                      <button onClick={() => (onDelete(f.id), setRenaming(null))} data-testid={`floor-delete-${i}`} style={{ marginTop: 2, height: 36, padding: '0 12px', borderRadius: 99, border: `2px solid ${INK}22`, background: 'transparent', color: '#a2482e', font: `700 13px ${FONT}` }}>
                        この階をなくす（作品は{i > 0 ? `${i}かい` : '2かい'}へ）
                      </button>
                    )}
                  </>
                )}
              </div>
            );
          })}
          {mode === 'pick' && (
            <div style={{ borderRadius: 16, border: `2px dashed ${INK}33`, padding: '6px 8px' }}>
              {!naming ? (
                <button disabled={!canNew} onClick={() => (setNaming(true), setDraft(''))} data-testid="floor-new" style={{ width: '100%', minHeight: 44, background: 'none', border: 'none', color: INK, font: `800 15px ${FONT}`, opacity: canNew ? 1 : 0.45 }}>
                  ＋ あたらしい階をつくる{canNew ? '' : '（8階まで）'}
                </button>
              ) : (
                nameEditor((n) => onPick('new', n), () => setNaming(false))
              )}
            </div>
          )}
        </div>
        <div style={{ display: 'flex', justifyContent: 'center', marginTop: 12 }}>
          <BrushChip onClick={onClose} testid="floor-sheet-close">とじる</BrushChip>
        </div>
      </div>
    </div>
  );
}

function IconBtn({ k, onClick, label, disabled, testid }: { k: 'edit' | 'up' | 'down'; onClick: () => void; label: string; disabled?: boolean; testid?: string }) {
  return (
    <button aria-label={label} disabled={disabled} onClick={onClick} data-testid={testid} style={{ width: 38, height: 38, borderRadius: 99, border: `2px solid ${INK}22`, background: PAPER, display: 'grid', placeItems: 'center', opacity: disabled ? 0.35 : 1, padding: 0 }}>
      <Glyph k={k} size={18} />
    </button>
  );
}
