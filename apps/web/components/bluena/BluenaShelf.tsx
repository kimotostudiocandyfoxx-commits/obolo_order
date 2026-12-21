'use client';

import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { mockCollection, collageOf, createFolder, renameFolder, deleteFolder, pushUndo, undoLeft, UNDO_MS, usageOf, planDeleteVersion, planKeepOnly, planDeleteBundle, GB, bottomUp, type BrowseFolder, type BrowseItem, type CollectionSource, type Undo } from '@/lib/moon3d/collectionModel';
import type { CardItem } from '@/lib/moonchat/workCard';
import {
  BADGE, MARKS, REF_R, LETTER_FONT, NOTE, VTAG, starPath, CLOUD_MARK, PEBBLE, TAG, tagOutline, smoothPath, SHELF_COLORS as C, SHELF_FONT, labelText, placeholderOf, planetBase, ringSeed, ringStrokes, sheetFraction, thumbSize, SHEET,
} from '@/lib/bluena/shelfStyle';
import {
  chipsFor, toggleChip, withChips, marksOf,
  countLabel, menuActions, sortBySize, confirmText, moveTargets, pruneSelection, reasonText, runEdit, selectedCards, shelfRows, tapAction, toggle, SHELF_MAX,
  type EditOp, type MenuAction, type Confirm, type ShelfMode, type ShelfOpen,
} from '@/lib/bluena/shelfModel';
import { BagMeter } from './BagMeter';
import { BrushButton } from './BrushButton';
import { BundleColumn } from './BundleColumn';
import { colGestureStart, selectedIn, type Anchor, type Rect } from '@/lib/bluena/bundleColumn';
import { afterLine, bagLine, bagVariantFrom, cardText, detailLine, dotsOf, graceLine, overLine, type BagVariant } from '@/lib/bluena/bag';
import { OpenedView, type Opened } from '@/components/moon3d/DomeBrowseOverlay';
import { BluenaIcon } from '@/components/moonchat/BluenaButton';

/**
 * THE Bluena shelf, compact presentation (owner 12/21): the seated dome browser's picture as a bottom sheet. Same data and rows as the dome
 * (lib/moon3d/collectionModel.ts through lib/bluena/shelfModel.ts), same look through lib/bluena/shelfStyle.ts: folder rows (a cream label tab with the kind icon, then ROUND thumbnails
 * with the brushed ring, a music badge for songs, a collage + stack mark for a bundle) in a vertical list; each row slides sideways.
 * mode 'browse' (the plaza): tap = look at it, a bundle opens into its members. mode 'send' (Bati chat / friend chat): tap = select (up to 4), 'おくる' / 'やめる'.
 * Edit (the pencil, or a long-press on a thumbnail): the same operations as the dome, but through a 'move to...' menu instead of dragging between rows (the sheet is
 * a vertical scroller, a drag between rows would fight the scroll); 'bundle with...' = tap the partner. Slides up (<= 55% of the height on an iPad, <= 70% on a phone), a
 * soft dry-brush top edge, flat, no glow. `position`: 'fixed' for the plaza (over the screen), 'absolute' inside a chat view.
 */
const CREAM = '#fff6de', NIGHT = '#1d1633', INK = C.tabInk, SHEET_BG = '#232a63', LAV = '#8f8be0', GOLD = '#ffd67a';
const pt = (a: number, r: number) => `${(Math.cos(a) * r).toFixed(2)} ${(Math.sin(a) * r).toFixed(2)}`;

/** the kind icon of a folder label: the Bluena cloud mark (Bati row), the painted pebble (user rows) or a planet disc; the same recipes as the dome's tags (shelfStyle) */
function PlanetDot({ planet, size = 24 }: { planet: string; size?: number }) {
  const r = 10;
  if (planet === 'bati') {
    return (
      <svg width={size} height={size} viewBox="0 0 40 40" aria-hidden style={{ flex: 'none' }} data-kind-icon="bati">
        <path d={CLOUD_MARK.cloud} fill={CLOUD_MARK.cloudFill} stroke={CLOUD_MARK.ink} strokeWidth="2.4" strokeLinejoin="round" /><path d={CLOUD_MARK.swish} stroke={CLOUD_MARK.swishCol} strokeWidth="2" strokeLinecap="round" fill="none" />
        <circle cx={CLOUD_MARK.orb.cx} cy={CLOUD_MARK.orb.cy} r={CLOUD_MARK.orb.r} fill={CLOUD_MARK.orbFill} stroke={CLOUD_MARK.ink} strokeWidth="2.4" />
      </svg>
    );
  }
  if (planet === 'planets') {
    // the 'collected' row: a small stack of round planet discs
    return (
      <svg width={size} height={size} viewBox="-12 -12 24 24" aria-hidden style={{ flex: 'none' }} data-kind-icon="planets">
        {[[-4.5, 3.5, 6.2, 'mercury'], [4.6, 3, 5.6, 'mars'], [0, -3.2, 7.4, 'jupiter']].map(([x, y, rr, p], i) => <g key={i}><circle cx={x as number} cy={y as number} r={rr as number} fill={planetBase(p as string)} stroke={C.iconLine} strokeWidth="1.5" />{p === 'jupiter' && <path d={`M${(x as number) - 6} ${(y as number) - 1}H${(x as number) + 6}M${(x as number) - 5} ${(y as number) + 2.5}H${(x as number) + 5}`} stroke="rgba(176,112,72,.6)" strokeWidth="1.4" />}</g>)}
      </svg>
    );
  }
  if (planet === 'folder') {
    return (
      <svg width={size} height={size} viewBox="-12 -12 24 24" aria-hidden style={{ flex: 'none' }} data-kind-icon="folder">
        <path d={PEBBLE.d} fill={PEBBLE.fill} stroke={TAG.outline} strokeWidth="1.4" strokeLinejoin="round" /><path d={PEBBLE.tab} fill={PEBBLE.ink} />
      </svg>
    );
  }
  return (
    <svg width={size} height={size} viewBox="-12 -12 24 24" aria-hidden style={{ flex: 'none' }}>
      <clipPath id={`pd-${planet}`}><circle r={r} /></clipPath>
      <g clipPath={`url(#pd-${planet})`}>
        <rect x={-r} y={-r} width={r * 2} height={r * 2} fill={planetBase(planet)} />
        {(planet === 'jupiter' || planet === 'saturn') && [-0.45, -0.05, 0.38].map((k) => <rect key={k} x={-r} y={k * r - 1} width={r * 2} height={k > 0 ? 2.8 : 2} fill="rgba(176,112,72,0.55)" />)}
        {planet === 'mercury' && [[-0.35, -0.2, 0.2], [0.3, 0.2, 0.26], [-0.1, 0.5, 0.14]].map(([dx, dy, rr], i) => <circle key={i} cx={dx * r} cy={dy * r} r={rr * r} fill="rgba(110,122,160,0.55)" />)}
        {planet === 'mars' && <ellipse cx={-r * 0.2} cy={r * 0.1} rx={r * 0.5} ry={r * 0.22} transform="rotate(17)" fill="rgba(150,64,44,0.5)" />}
      </g>
      <circle r={r} fill="none" stroke={C.iconLine} strokeWidth="1.4" />
      {planet === 'own' && <path d={starPath(r)} fill="#c9892f" />}
    </svg>
  );
}

/** the label tab of a row: the same hand-cut paper tag as the dome's (wobbling dry-brush outline, soft shadow), the painted kind icon and the title in the hand-lettered face */
function BrushPill({ seed, onClick, disabled, children, ...rest }: { seed: string; onClick?: () => void; disabled?: boolean; children: React.ReactNode } & Record<`data-${string}`, string | undefined>) {
  const d = useMemo(() => smoothPath(tagOutline(shelfHashLocal(seed), 200, 36, 18, 1.2, 8)), [seed]);
  return (
    <button {...rest} disabled={disabled} onClick={onClick} style={{ position: 'relative', border: 'none', background: 'none', padding: '0 18px 0 10px', minHeight: 44, display: 'inline-flex', alignItems: 'center', gap: 8, color: TAG.outline, fontFamily: LETTER_FONT, fontWeight: 700, fontSize: 15, cursor: disabled ? 'default' : 'pointer', touchAction: 'manipulation', WebkitTapHighlightColor: 'transparent' }}>
      <svg aria-hidden viewBox="0 0 200 36" preserveAspectRatio="none" style={{ position: 'absolute', left: 0, right: 0, top: 4, bottom: 4, width: '100%', height: 'calc(100% - 8px)', overflow: 'visible' }}>
        <path d={d} transform="translate(2 3.5)" fill={TAG.shadow} />
        <path d={d} fill={TAG.paper} stroke={TAG.outline} strokeWidth="1.9" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
      </svg>
      <span style={{ position: 'relative', display: 'inline-flex', alignItems: 'center', gap: 8 }}>{children}</span>
    </button>
  );
}
const shelfHashLocal = (s: string) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; };

/** a round thumbnail drawn like the dome's cell: the picture in a circle, the brushed ring, the badge */
export const ShelfThumb = memo(function ShelfThumb({ item, size, selected, editing, open, selCount }: { item: BrowseItem; size: number; selected?: boolean; editing?: boolean; /** this bundle's column is open: a stronger ring and the stack mark flipped */ open?: boolean; /** send mode: how many of this bundle's members are selected */ selCount?: number }) {
  const bundle = item.kind === 'bundle';
  const strokes = useMemo(() => ringStrokes(ringSeed(item.id), bundle), [item.id, bundle]);
  const ms = bundle ? collageOf(item) : [];
  const bx = Math.cos(BADGE.angle) * (REF_R + 2), by = Math.sin(BADGE.angle) * (REF_R + 2), br = BADGE.cell * BADGE.cellShare;
  const mx = Math.cos(3.93) * (REF_R + 3), my = Math.sin(3.93) * (REF_R + 3), mr = BADGE.cell * 0.075;
  return (
    <span data-thumb={item.id} data-kind={item.kind} style={{ position: 'relative', display: 'block', width: size, height: size }}>
      <span style={{ position: 'absolute', left: '10%', top: '10%', width: '80%', height: '80%', borderRadius: '50%', overflow: 'hidden', background: placeholderOf(item.id) }}>
        {bundle ? (
          <span style={{ position: 'absolute', inset: 0, display: 'grid', gap: 1.5, background: C.cream, gridTemplateColumns: ms.length > 1 ? '1fr 1fr' : '1fr', gridTemplateRows: ms.length > 2 ? '1fr 1fr' : '1fr' }}>
            {ms.map((m, i) => (
              /* eslint-disable-next-line @next/next/no-img-element */
              <img key={m.id} src={m.imageUrl} alt="" loading="lazy" draggable={false} style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block', pointerEvents: 'none', gridRow: ms.length === 3 && i === 0 ? '1 / span 2' : undefined, background: placeholderOf(m.id) }} />
            ))}
          </span>
        ) : item.imageUrl ? (
          /* eslint-disable-next-line @next/next/no-img-element */
          <img src={item.imageUrl} alt="" loading="lazy" draggable={false} style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block', pointerEvents: 'none' }} />
        ) : null}
      </span>
      <svg viewBox="-90 -90 180 180" width={size} height={size} aria-hidden style={{ position: 'absolute', inset: 0, pointerEvents: 'none', overflow: 'visible' }}>
        {strokes.map((s, i) => { const R = REF_R + s.off; return <path key={i} d={`M${pt(s.a0, R)}A${R} ${R} 0 ${s.a1 - s.a0 > Math.PI ? 1 : 0} 1 ${pt(s.a1, R)}`} stroke={s.color} strokeWidth={s.w} strokeLinecap="round" fill="none" />; })}
        {item.kind === 'song' && (
          <g transform={`translate(${bx} ${by})`}>
            <circle r={br} fill={C.cream} stroke={TAG.outline} strokeWidth="2.2" /><circle r={br - 3} fill="none" stroke={C.badgeLine} strokeWidth="1" />
            <g transform={`scale(${NOTE.scale})`}><ellipse cx={NOTE.head.cx} cy={NOTE.head.cy} rx={NOTE.head.rx} ry={NOTE.head.ry} transform={`rotate(${(NOTE.head.rot * 180) / Math.PI} ${NOTE.head.cx} ${NOTE.head.cy})`} fill={C.badgeInk} /><path d={NOTE.stem} stroke={C.badgeInk} strokeWidth="2.6" strokeLinecap="round" fill="none" /></g>
          </g>
        )}
        {bundle && (
          <g transform={`translate(${bx} ${by})`} data-stack>
            {([[4, -4, 0.7], [2, -2, 0.85], [0, 0, 1]] as const).map(([dx, dy, a]) => <circle key={dx} cx={open ? -dx : dx} cy={open ? -dy : dy} r={br * 0.82} fill={`rgba(246,236,210,${a})`} stroke={C.badgeLine} strokeWidth="1.6" />)}
            <path d="M-4 -2H4M-4 3H4" stroke={C.badgeInk} strokeWidth="2.4" strokeLinecap="round" />
          </g>
        )}
        {(() => {
          const mk = marksOf(item);
          return (<>
            {mk.planet && !selected && <g transform={`translate(${Math.cos(MARKS.planetAngle) * (REF_R + 1)} ${Math.sin(MARKS.planetAngle) * (REF_R + 1)})`} data-planet-mark={mk.planet}><circle r={MARKS.r} fill={planetBase(mk.planet)} stroke={TAG.outline} strokeWidth="2.2" /><path d={`M${-MARKS.r} 0Q0 ${MARKS.r * 0.5} ${MARKS.r} 0`} stroke="rgba(110,80,60,.35)" strokeWidth="2" fill="none" /></g>}
          </>);
        })()}
        {item.vmark !== undefined && (
          <g transform={`translate(${Math.cos(2.34) * (REF_R + 4)} ${Math.sin(2.34) * (REF_R + 4)})`} data-vmark={item.vmark}>
            <g transform={`rotate(${(VTAG.tilt * 180) / Math.PI})`}>
              <rect x={-VTAG.w / 2} y={-VTAG.h / 2} width={VTAG.w} height={VTAG.h} rx={VTAG.r} fill={C.cream} stroke={TAG.outline} strokeWidth="2.2" />
              <text x="0" y="1.5" textAnchor="middle" dominantBaseline="central" fontSize={VTAG.size} fontWeight={VTAG.font} fill={C.badgeInk} fontFamily={LETTER_FONT}>V{item.vmark}</text>
            </g>
          </g>
        )}
        {editing && (
          <g transform={`translate(${mx} ${my})`} data-move-mark>
            <circle r={mr} fill={C.cream} />
            <path d="M-8 0H8M0 -8V8M5 -3L8 0L5 3M-5 -3L-8 0L-5 3M-3 5L0 8L3 5M-3 -5L0 -8L3 -5" stroke={C.badgeInk} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" fill="none" />
          </g>
        )}
        {open && <circle data-open-ring r={REF_R + 11} fill="none" stroke="#ffd67a" strokeWidth="6" strokeDasharray="30 8 14 10" strokeLinecap="round" />}
        {!!selCount && <g transform={`translate(${Math.cos(-0.8) * (REF_R + 4)} ${Math.sin(-0.8) * (REF_R + 4)})`} data-sel-count-badge={selCount}><circle r="20" fill="#ffd67a" stroke={TAG.outline} strokeWidth="2.6" /><text y="1" textAnchor="middle" dominantBaseline="central" fontSize="24" fontWeight="800" fill={TAG.outline} fontFamily={LETTER_FONT}>{selCount}</text></g>}
        {selected && (
          <g data-selected>
            <circle r={REF_R + 12} fill="none" stroke={GOLD} strokeWidth="8" strokeDasharray="120 10 60 14" strokeLinecap="round" />
            <g transform={`translate(${Math.cos(-0.8) * (REF_R + 6)} ${Math.sin(-0.8) * (REF_R + 6)})`}><circle r="19" fill={GOLD} stroke={NIGHT} strokeWidth="3" /><path d="M-8 0L-2.5 6L8 -6" stroke={NIGHT} strokeWidth="4" fill="none" strokeLinecap="round" strokeLinejoin="round" /></g>
          </g>
        )}
      </svg>
    </span>
  );
});

const pill = (extra: React.CSSProperties = {}): React.CSSProperties => ({ minHeight: 40, padding: '0 14px', borderRadius: 999, border: 'none', background: C.tab, color: INK, fontFamily: SHELF_FONT, fontSize: 14, fontWeight: 700, boxShadow: `0 3px 0 ${INK}33`, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 8, touchAction: 'manipulation', ...extra });
const roundBtn = (size: number, extra: React.CSSProperties = {}): React.CSSProperties => ({ width: size, height: size, borderRadius: '50%', border: 'none', background: C.tab, boxShadow: `0 3px 0 ${INK}33`, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', padding: 0, flex: 'none', touchAction: 'manipulation', ...extra });
const MENU_LABEL: Record<MenuAction, string> = { move: 'うつす / コピー', remove: 'フォルダからはずす', bundleWith: 'ほかと まとめる', unbundle: 'とりだす', dissolve: 'まとめを ばらす', open: 'ひらく', pinCover: 'ひょうしにする', keepOnly: 'この版だけのこす', deleteVersion: 'この版をけす', deleteBundle: 'ぜんぶけす', keepPick: 'のこして ほかをけす' };

export type ShelfProps = {
  mode: ShelfMode;
  /** the library (default: the lab mock, the same one the dome browses) */
  source?: CollectionSource;
  /** called when edits change the library (the host may keep it) */
  onSourceChange?: (lib: CollectionSource) => void;
  onSend?: (items: CardItem[]) => void;
  onClose: () => void;
  open?: boolean;
  position?: 'absolute' | 'fixed';
  initialSel?: string[];
  reduced?: boolean;
  /** lab: start in edit mode / with this bundle open */
  initialEdit?: boolean; initialOpen?: ShelfOpen;
  /** the size of the bag the user pays for (bytes); default 5 GB; lab: ?paid=<GB>, or ?quota=over = 2 GB (the over-quota demo) */
  paidBytes?: number;
};

export function BluenaShelf({ mode, source, onSourceChange, onSend, onClose, open = true, position = 'absolute', initialSel, reduced = false, initialEdit = false, initialOpen = null, paidBytes }: ShelfProps) {
  const [lib, setLib] = useState<CollectionSource>(() => source ?? mockCollection(5, undefined, true, typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('many') === '1'));
  // lab flags: ?quota=over, ?paid=<GB>, ?bag=1|2|3 (the bag drawing; 2 is the recommended default)
  const [flags, setFlags] = useState<{ over: boolean; paidGb: number; bag: BagVariant }>({ over: false, paidGb: 0, bag: 2 });
  useEffect(() => { const q = new URLSearchParams(window.location.search); setFlags({ over: q.get('quota') === 'over', paidGb: Number(q.get('paid')) || 0, bag: bagVariantFrom(q.get('bag')) }); }, []);
  const paid = paidBytes ?? (flags.paidGb > 0 ? flags.paidGb * GB : flags.over ? 2 * GB : 5 * GB);
  const [bagCard, setBagCard] = useState(false);
  const [detail, setDetail] = useState(false);
  const usage = useMemo(() => usageOf(lib, paid), [lib, paid]);
  const [bySize, setBySize] = useState(false);
  const [confirm, setConfirm] = useState<Confirm | null>(null);
  const [keepPick, setKeepPick] = useState<string | null>(null);
  useEffect(() => { if (source) setLib(source); }, [source]);
  const [openB, setOpenB] = useState<ShelfOpen>(null);
  void initialOpen;
  const [col, setCol] = useState<{ anchor: Anchor; bounds: Rect } | null>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const swallow = useRef(false);
  const [sel, setSel] = useState<string[]>(initialSel ?? []);
  const [edit, setEdit] = useState(initialEdit);
  const [copyMode, setCopyMode] = useState<'copy' | 'move'>('copy');
  const [menu, setMenu] = useState<{ row: string; id: string; inBundle: boolean } | null>(null);
  const [pending, setPending] = useState<{ folder: string; key: string } | null>(null);
  const [undo, setUndo] = useState<Undo>(null);
  const [, tick] = useState(0);
  const [toast, setToast] = useState('');
  const [rename, setRename] = useState<{ id: string; title: string } | null>(null);
  const [look, setLook] = useState<Opened | null>(null);
  const [box, setBox] = useState({ w: 1180, h: 820 });
  const root = useRef<HTMLDivElement>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const [chips, setChips] = useState<Record<string, string | null>>({}); // per folder: the planet each folder is narrowed to
  const allRows = useMemo(() => shelfRows(lib, null), [lib]);
  const baseRows = useMemo(() => withChips(allRows, chips), [allRows, chips]);
  const rows = useMemo(() => (edit && bySize ? sortBySize(baseRows) : baseRows), [baseRows, edit, bySize]);
  // bottom-up (owner 2026-12-21): the data is stored bottom first, the sheet shows it reversed and starts scrolled to the BOTTOM (like a chat); a row change keeps the distance from the bottom
  const shown = useMemo(() => bottomUp(rows), [rows]);
  const fromBottom = useRef(0), prevOpen = useRef(false);
  const onRowsScroll = () => { const e = scroller.current; if (e) fromBottom.current = e.scrollHeight - e.scrollTop - e.clientHeight; };
  useLayoutEffect(() => {
    const e = scroller.current; if (!e) return;
    if (open && !prevOpen.current) fromBottom.current = 0;
    prevOpen.current = open;
    e.scrollTop = Math.max(0, e.scrollHeight - e.clientHeight - fromBottom.current);
  }, [shown, edit, open, box.h]);

  // the size of what we sit in (the window when fixed, the chat view when absolute)
  useEffect(() => {
    const el = root.current; if (!el) return;
    const m = () => { const r = el.getBoundingClientRect(); if (r.width && r.height) setBox((b) => (b.w === Math.round(r.width) && b.h === Math.round(r.height) ? b : { w: Math.round(r.width), h: Math.round(r.height) })); };
    m();
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(m) : null; ro?.observe(el);
    window.addEventListener('resize', m);
    return () => { ro?.disconnect(); window.removeEventListener('resize', m); };
  }, []);
  const size = thumbSize(box.w, box.h), frac = sheetFraction(box.w, box.h);

  useEffect(() => { if (!undo) return; const iv = window.setInterval(() => { tick((n) => n + 1); if (undoLeft(undo, Date.now()) <= 0) setUndo(null); }, 250); return () => window.clearInterval(iv); }, [undo]);
  useEffect(() => { if (!toast) return; const t = window.setTimeout(() => setToast(''), 1800); return () => window.clearTimeout(t); }, [toast]);
  useEffect(() => { setSel((s) => pruneSelection(rows, s)); }, [rows]);
  useEffect(() => { if (!open) { setMenu(null); setPending(null); setRename(null); setLook(null); setConfirm(null); setKeepPick(null); } }, [open]);
  useEffect(() => {
    if (!open) return;
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape' && !look) { e.preventDefault(); onClose(); } };
    window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k);
  }, [open, look, onClose]);

  const commitLib = useCallback((next: CollectionSource, prev: CollectionSource) => { setLib(next); setUndo(pushUndo(prev, Date.now())); onSourceChange?.(next); }, [onSourceChange]);
  const doEdit = useCallback((op: EditOp, okText = '') => {
    const r = runEdit(lib, op, Date.now());
    if (!r.ok) { setToast(reasonText(r.reason)); return false; }
    commitLib(r.lib, lib); if (okText) setToast(okText); return true;
  }, [lib, commitLib]);
  const doUndo = () => { if (!undo) return; setLib(undo.lib); onSourceChange?.(undo.lib); setUndo(null); };

  // long-press on a thumbnail = edit mode (and the click that follows is swallowed)
  const lp = useRef<{ t: number | null; x: number; y: number; fired: boolean }>({ t: null, x: 0, y: 0, fired: false });
  const lpStart = (e: React.PointerEvent) => { lp.current.x = e.clientX; lp.current.y = e.clientY; lp.current.fired = false; if (lp.current.t) window.clearTimeout(lp.current.t); lp.current.t = window.setTimeout(() => { lp.current.fired = true; lp.current.t = null; setEdit(true); }, 520); };
  const lpMove = (e: React.PointerEvent) => { if (lp.current.t && Math.hypot(e.clientX - lp.current.x, e.clientY - lp.current.y) > 9) { window.clearTimeout(lp.current.t); lp.current.t = null; } };
  const lpEnd = () => { if (lp.current.t) { window.clearTimeout(lp.current.t); lp.current.t = null; } };

  /** members of a bundle as the column draws them (a versions bundle: newest first, each with its V mark) */
  const membersOf = (b: BrowseItem): BrowseItem[] => (b.members ?? []).map((m) => (b.bundleKind === 'versions' ? { ...m, vmark: m.version } : m));
  const closeCol = () => { setOpenB(null); setCol(null); };
  /** open / fold the column of a bundle (found in the DOM by its ids: the icon stays in place, the column unfolds beside it) */
  const toggleBundle = (folder: string, bundle: string) => {
    if (openB && openB.bundle === bundle) { closeCol(); return; }
    const body = bodyRef.current, sc = scroller.current, el = scroller.current?.querySelector(`[data-shelf-row="${folder}"] [data-pick="${bundle}"]`);
    if (!body || !sc || !el) return;
    const br = body.getBoundingClientRect(), er = el.getBoundingClientRect(), sr = sc.getBoundingClientRect();
    const iconSize = Math.min(er.width, er.height) * 0.8;
    setCol({ anchor: { x: er.left - br.left + er.width * 0.1, y: er.top - br.top + er.height * 0.1, size: iconSize }, bounds: { x: 0, y: sr.top - br.top, w: br.width, h: sr.height } });
    setOpenB({ folder, bundle });
  };
  const tapItem = (row: BrowseFolder, it: BrowseItem, fromColumn = false) => {
    if (swallow.current) { swallow.current = false; return; }
    if (lp.current.fired) { lp.current.fired = false; return; }
    const inBundle = fromColumn;
    if (keepPick && inBundle && it.vmark !== undefined && it.kind !== 'bundle') { setConfirm({ act: 'keepOnly', bundle: keepPick, key: it.id, plan: planKeepOnly(lib, keepPick, it.id) }); setKeepPick(null); return; }
    const a = tapAction(mode, it, { editing: edit, pendingBundle: !!pending });
    if (a === 'select') setSel((s) => toggle(s, it.id));
    else if (a === 'preview') setLook({ folder: row, item: it });
    else if (a === 'openBundle') toggleBundle(row.id, it.id);
    else if (a === 'menu') setMenu({ row: row.id, id: it.id, inBundle });
    else if (a === 'bundleWith' && pending) {
      if (pending.folder !== row.id || pending.key === it.id) { setPending(null); return; }
      if (doEdit({ t: 'bundle', folder: row.id, a: pending.key, b: it.id }, 'まとめたよ')) setPending(null);
    }
  };
  /** a gesture starting OUTSIDE the open column closes it at once and goes on as the normal scroll; a plain tap outside only closes it */
  const onBodyPointerDown = (e: React.PointerEvent) => {
    if (!openB) return;
    const t = e.target as Element;
    const inside = !!t.closest('[data-column]') || !!t.closest(`[data-pick="${openB.bundle}"]`) || !!t.closest('[data-shelf-menu],[data-confirm],[data-bag-card],[data-rename]');
    const g = colGestureStart({ open: openB.bundle }, inside);
    if (g.swallowTap) { closeCol(); swallow.current = true; window.setTimeout(() => { swallow.current = false; }, 450); }
  };
  const rowOf = (id: string) => rows.find((r) => r.id === id);
  const menuItem = menu ? rowOf(menu.row)?.items.flatMap((i) => [i, ...(i.kind === 'bundle' ? membersOf(i) : [])]).find((i) => i.id === menu.id) : undefined;
  const menuRow = menu ? rowOf(menu.row) : undefined;
  const colRow = openB ? rowOf(openB.folder) : undefined;
  const colBundle = colRow?.items.find((i) => i.id === openB?.bundle && i.kind === 'bundle');
  useEffect(() => { if (openB && !colBundle) closeCol(); }, [openB, colBundle]); // eslint-disable-line react-hooks/exhaustive-deps
  const send = () => { const cards = selectedCards(rows, sel); if (cards.length) { onSend?.(cards); setSel([]); } };
  const close = () => { setSel([]); setEdit(false); closeCol(); onClose(); };
  const addFolder = () => { const r = createFolder(lib, ''); if (!r.ok) { setToast(reasonText(r.reason)); return; } commitLib(r.lib, lib); setRename({ id: r.id, title: '' }); };

  return (
    <div ref={root} data-bluena-shelf data-mode={mode} data-open={open ? 1 : 0} data-edit={edit ? 1 : 0} aria-hidden={!open} style={{ position, inset: 0, zIndex: position === 'fixed' ? 60 : 20, pointerEvents: 'none', fontFamily: SHELF_FONT, color: CREAM }}>
      {open && position === 'fixed' && <div data-shelf-backdrop onClick={close} style={{ position: 'absolute', inset: 0, pointerEvents: 'auto' }} />}
      <div data-shelf-sheet onClick={(e) => e.stopPropagation()} style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: `${frac * 100}%`, transform: open ? 'translateY(0)' : 'translateY(104%)', transition: reduced ? 'none' : 'transform 260ms cubic-bezier(.2,.9,.3,1)', pointerEvents: open ? 'auto' : 'none', display: 'flex', flexDirection: 'column' }}>
        {/* the soft dry-brush top edge (flat, uneven) */}
        <svg width="100%" height="16" viewBox="0 0 400 16" preserveAspectRatio="none" style={{ display: 'block', flex: 'none', marginBottom: -1 }} aria-hidden><path d="M0 16V9C20 4 40 10 70 6S130 3 170 8 240 10 290 5 360 4 400 8V16Z" fill={SHEET_BG} /><path d="M0 9C20 4 40 10 70 6S130 3 170 8 240 10 290 5 360 4 400 8" stroke={CREAM} strokeOpacity=".55" strokeWidth="2" strokeDasharray="26 9 6 12" fill="none" vectorEffect="non-scaling-stroke" /></svg>
        <div ref={bodyRef} onPointerDownCapture={onBodyPointerDown} style={{ flex: 1, minHeight: 0, background: SHEET_BG, display: 'flex', flexDirection: 'column', position: 'relative' }}>
          <div style={{ flex: 'none', display: 'flex', alignItems: 'center', gap: 10, padding: '4px 14px 4px 16px', minHeight: 48 }}>
            {<><BluenaIcon size={28} /><b style={{ fontSize: 18, fontFamily: LETTER_FONT, WebkitTextStroke: '0.4px #1d1633' }}>ブルーナ</b></>}
            {keepPick && <span data-pending style={{ fontSize: 13, background: LAV, color: '#fff', borderRadius: 999, padding: '4px 12px' }}>のこす版を タップ</span>}
            {pending && <span data-pending style={{ fontSize: 13, background: `${LAV}`, color: '#fff', borderRadius: 999, padding: '4px 12px' }}>まとめる あいてを タップ</span>}
            <span style={{ flex: 1 }} />
            {mode === 'send' && <span data-sel-count style={{ fontSize: 13, opacity: 0.9 }}>{countLabel(sel.length)}</span>}
            {edit
              ? <button data-edit-done onClick={() => { setEdit(false); setPending(null); setMenu(null); setKeepPick(null); setBySize(false); }} style={pill({ minHeight: 44, border: `2px solid ${INK}`, fontFamily: LETTER_FONT })}>おわり</button>
              : <BrushButton data-edit-on glyph="pencil" label="へんしゅう" size={48} onClick={() => setEdit(true)} />}
            {mode === 'browse' && <BrushButton data-shelf-close glyph="down" label="とじる" size={48} onClick={close} />}
          </div>

          {usage.usedBytes > 0 && (
            <div data-meter data-over={usage.over ? 1 : 0} style={{ flex: 'none', padding: '0 16px 4px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <button data-bag-open aria-label="ふくろ" onClick={() => { setBagCard(true); setDetail(false); }} style={{ display: 'flex', alignItems: 'center', gap: 8, border: 'none', background: 'none', padding: '2px 8px 2px 0', color: CREAM, fontFamily: LETTER_FONT, fontWeight: 700, fontSize: 15, cursor: 'pointer', minHeight: 44, touchAction: 'manipulation' }}>
                  <BagMeter variant={flags.bag} fill={usage.ratio} over={usage.over} reduced={reduced} size={42} />
                  <span data-meter-text>{bagLine(usage)}</span>
                </button>
                {edit && <button data-sort-size aria-pressed={bySize} onClick={() => setBySize((v) => !v)} style={pill({ minHeight: 30, fontSize: 12, padding: '0 12px', marginLeft: 'auto', background: bySize ? LAV : C.tab, color: bySize ? '#fff' : INK })}>おおきい順</button>}
              </div>
              {usage.over && <div data-over-note style={{ color: GOLD, fontSize: 12, lineHeight: 1.5, paddingBottom: 2 }}>{overLine(usage)}<br />{graceLine()}</div>}
            </div>
          )}

          <div ref={scroller} data-sheet-rows onScroll={onRowsScroll} style={{ flex: 1, minHeight: 0, overflowY: 'auto', padding: '0 0 10px', overscrollBehavior: 'contain', WebkitOverflowScrolling: 'touch' }}>
            {shown.map((r, ri) => (
              <div key={r.id} data-shelf-row={r.id} data-kind={r.kind} style={{ padding: '6px 0 2px' }}>
                {edit && r.kind === 'smart' && shown[ri - 1]?.kind !== 'smart' && (
                  <div style={{ padding: '2px 16px 10px', display: 'flex', alignItems: 'center', gap: 10 }}>
                    <button data-new-folder aria-label="あたらしいフォルダ" onClick={addFolder} style={roundBtn(52, { border: `3px dashed ${INK}77` })}><svg width="24" height="24" viewBox="0 0 26 26"><path d="M13 4V22M4 13H22" stroke={INK} strokeWidth="4" strokeLinecap="round" /></svg></button>
                    <span style={{ fontSize: 13, opacity: 0.8 }}>あたらしいフォルダ</span>
                  </div>
                )}
                <div style={{ padding: '0 16px', display: 'flex', alignItems: 'center', gap: 8 }}>
                  <BrushPill seed={r.id} data-folder-label={r.id} disabled={!(edit && r.kind === 'user')} onClick={() => setRename({ id: r.id, title: r.title })}>
                    <PlanetDot planet={r.planet} size={24} /><span>{labelText(r.title)}</span>
                  </BrushPill>
                  {edit && r.kind === 'user' && !r.items.length && <button data-delete-folder onClick={() => doEdit0(() => deleteFolder(lib, r.id), lib, commitLib, setToast)} style={pill({ minHeight: 30, fontSize: 12, padding: '0 10px' })}>このフォルダをけす</button>}
                  {(() => { const all = chipsFor(allRows.find((x) => x.id === r.id) ?? r); const cur = chips[r.id] ?? null; return all.length ? (
                    <span data-planet-chips={r.id} role="group" aria-label="タップでしぼる" title="タップでしぼる" className="no-scrollbar" style={{ display: 'flex', alignItems: 'center', gap: 0, flex: '0 1 auto', minWidth: 0, overflowX: 'auto', scrollbarWidth: 'none' }}>
                      {all.map((p) => <button key={p} data-chip={p} data-chip-row={r.id} aria-pressed={cur === p} aria-label={`${p}でしぼる`} onClick={() => setChips((m) => ({ ...m, [r.id]: toggleChip(m[r.id] ?? null, p) }))} style={{ flex: 'none', width: 44, height: 44, borderRadius: '50%', border: 'none', background: cur === p ? `${CREAM}38` : 'transparent', padding: 0, display: 'grid', placeItems: 'center', cursor: 'pointer', outline: cur === p ? `2px solid ${GOLD}` : 'none', outlineOffset: -5 }}><PlanetDot planet={p} size={24} /></button>)}
                    </span>
                  ) : null; })()}
                  <span data-count style={{ fontSize: 12, fontFamily: LETTER_FONT, opacity: 0.7, marginLeft: 'auto', padding: '1px 9px', borderRadius: 10, border: `1.5px dashed ${CREAM}66` }}>{r.items.length}</span>
                </div>
                <div data-shelf-strip style={{ display: 'flex', gap: SHEET.gap, overflowX: 'auto', padding: '8px 16px 6px', scrollbarWidth: 'none', overscrollBehaviorX: 'contain', touchAction: 'pan-x pan-y' }}>
                  {r.items.length === 0 && <span aria-hidden style={{ width: size, height: size, flex: 'none', borderRadius: '50%', border: `4px dashed ${C.emptyRing}`, boxSizing: 'border-box', display: 'grid', placeItems: 'center' }}><svg width="40%" height="40%" viewBox="0 0 20 20"><path d="M10 3V17M3 10H17" stroke={C.emptyRing} strokeWidth="3" strokeLinecap="round" /></svg></span>}
                  {r.items.map((b) => {
                    const on = sel.includes(b.id);
                    return (
                      <span key={b.id} style={{ position: 'relative', flex: 'none', display: 'block' }}>
                        <button data-pick={b.id} aria-label={b.title} aria-pressed={mode === 'send' ? on : undefined} onClick={() => tapItem(r, b)} onPointerDown={lpStart} onPointerMove={lpMove} onPointerUp={lpEnd} onPointerCancel={lpEnd} onPointerLeave={lpEnd} onContextMenu={(e) => e.preventDefault()} style={{ border: 'none', background: 'none', padding: 0, cursor: 'pointer', display: 'block', touchAction: 'pan-x pan-y', WebkitTouchCallout: 'none', userSelect: 'none', WebkitTapHighlightColor: 'transparent' }}>
                          <ShelfThumb item={b} size={size} selected={mode === 'send' && on} editing={edit} open={openB?.bundle === b.id} selCount={mode === 'send' && b.kind === 'bundle' ? selectedIn((b.members ?? []).map((m) => m.id), b.id, sel).count : 0} />
                        </button>
                        {edit && dotsOf(b.bytes ?? 0, paid) > 0 && <span data-dots={dotsOf(b.bytes ?? 0, paid)} aria-hidden style={{ display: 'flex', justifyContent: 'center', gap: 3, marginTop: -1 }}>{Array.from({ length: dotsOf(b.bytes ?? 0, paid) }, (_, i) => <i key={i} style={{ width: 5, height: 5, borderRadius: '50%', background: CREAM, opacity: 0.85, display: 'block' }} />)}</span>}
                      </span>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>

          {(mode === 'send' || undo) && (
            <div style={{ flex: 'none', display: 'flex', gap: 10, alignItems: 'center', justifyContent: 'flex-end', padding: '8px 16px max(10px, env(safe-area-inset-bottom))', borderTop: `1px solid ${CREAM}33` }}>
              {undo && undoLeft(undo, Date.now()) > 0 && <button data-undo onClick={doUndo} style={pill({ position: 'relative', overflow: 'hidden', marginRight: 'auto' })}>もどす<span style={{ position: 'absolute', left: 0, bottom: 0, height: 4, width: `${(undoLeft(undo, Date.now()) / UNDO_MS) * 100}%`, background: LAV }} /></button>}
              {mode === 'send' && <>
                <button data-sheet-cancel onClick={close} style={{ minHeight: 48, minWidth: 96, borderRadius: 999, border: `2px solid ${CREAM}`, background: 'transparent', color: CREAM, fontFamily: SHELF_FONT, fontSize: 16, cursor: 'pointer' }}>やめる</button>
                <button data-sheet-send onClick={send} disabled={!sel.length} style={{ minHeight: 48, minWidth: 120, borderRadius: 999, border: `2px solid ${NIGHT}`, background: sel.length ? CREAM : '#fff6de55', color: NIGHT, fontFamily: SHELF_FONT, fontSize: 16, cursor: sel.length ? 'pointer' : 'default' }}>おくる{sel.length ? ` (${sel.length})` : ''}</button>
              </>}
            </div>
          )}

          {openB && col && colBundle && colRow && (
            <BundleColumn bundleId={openB.bundle} anchor={col.anchor} bounds={col.bounds} itemSize={Math.min(size, 72)} items={membersOf(colBundle)} reduced={reduced}
              onWhole={mode === 'send' ? () => setSel((s) => toggle(s, openB.bundle)) : undefined} whole={sel.includes(openB.bundle)}
              renderItem={(m) => (
                <span style={{ position: 'relative', display: 'block' }}>
                  <button data-pick={m.id} data-in-column aria-label={m.title} aria-pressed={mode === 'send' ? sel.includes(m.id) : undefined} onClick={() => tapItem(colRow, m, true)} style={{ border: 'none', background: 'none', padding: 0, cursor: 'pointer', display: 'block', touchAction: 'pan-y', WebkitTouchCallout: 'none', userSelect: 'none', WebkitTapHighlightColor: 'transparent' }}>
                    <ShelfThumb item={m} size={Math.min(size, 72)} selected={mode === 'send' && sel.includes(m.id)} editing={edit} />
                  </button>
                  {edit && dotsOf(m.bytes ?? 0, paid) > 0 && <span data-dots={dotsOf(m.bytes ?? 0, paid)} aria-hidden style={{ display: 'flex', justifyContent: 'center', gap: 3 }}>{Array.from({ length: dotsOf(m.bytes ?? 0, paid) }, (_, i) => <i key={i} style={{ width: 5, height: 5, borderRadius: '50%', background: CREAM, opacity: 0.85, display: 'block' }} />)}</span>}
                </span>
              )} />
          )}

          {toast && <div data-toast style={{ position: 'absolute', left: '50%', top: 8, transform: 'translateX(-50%)', zIndex: 9, background: C.tab, color: INK, fontSize: 14, padding: '8px 16px', borderRadius: 18, boxShadow: `0 3px 0 ${INK}33`, whiteSpace: 'nowrap' }}>{toast}</div>}

          {menu && menuItem && menuRow && (
            <div data-shelf-menu onClick={() => setMenu(null)} style={{ position: 'absolute', inset: 0, zIndex: 4, background: 'rgba(14,16,50,0.55)', display: 'flex', alignItems: 'flex-end' }}>
              <div onClick={(e) => e.stopPropagation()} style={{ width: '100%', maxHeight: '100%', overflowY: 'auto', background: C.tab, color: INK, borderRadius: '18px 18px 0 0', padding: '12px 16px max(14px, env(safe-area-inset-bottom))', boxSizing: 'border-box' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 10 }}>
                  <div style={{ width: 52, flex: 'none' }}><ShelfThumb item={menuItem} size={52} /></div>
                  <b style={{ fontSize: 16, flex: 1, minWidth: 0 }}>{menuItem.title}</b>
                  <button data-menu-close aria-label="とじる" onClick={() => setMenu(null)} style={roundBtn(36, { background: `${INK}18`, boxShadow: 'none' })}><svg width="14" height="14" viewBox="0 0 14 14"><path d="M3 3L11 11M11 3L3 11" stroke={INK} strokeWidth="2.6" strokeLinecap="round" /></svg></button>
                </div>
                {(() => {
                  const acts = menuActions(lib, menuRow, menuItem, menu.inBundle);
                  const targets = moveTargets(lib, menuRow.id, copyMode);
                  const key = menuItem.id;
                  const fromBundle = menu.inBundle && openB ? openB.bundle : undefined;
                  return (
                    <>
                      <div style={{ display: 'flex', gap: 8, marginBottom: 8, alignItems: 'center' }}>
                        <span style={{ fontSize: 13, opacity: 0.75 }}>どこへ？</span>
                        <button data-mode-copy aria-pressed={copyMode === 'copy'} onClick={() => setCopyMode('copy')} style={pill({ minHeight: 32, fontSize: 13, background: copyMode === 'copy' ? LAV : `${INK}14`, color: copyMode === 'copy' ? '#fff' : INK, boxShadow: 'none' })}>コピー</button>
                        <button data-mode-move aria-pressed={copyMode === 'move'} disabled={menuRow.kind === 'smart'} onClick={() => setCopyMode('move')} style={pill({ minHeight: 32, fontSize: 13, background: copyMode === 'move' ? LAV : `${INK}14`, color: copyMode === 'move' ? '#fff' : INK, boxShadow: 'none', opacity: menuRow.kind === 'smart' ? 0.4 : 1 })}>うつす</button>
                      </div>
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 12 }}>
                        {targets.map((t) => <button key={t.id} data-move-to={t.id} onClick={() => { if (doEdit({ t: 'place', from: menuRow.id, key, to: t.id, mode: menuRow.kind === 'smart' ? 'copy' : copyMode, fromBundle }, copyMode === 'move' && menuRow.kind === 'user' ? 'うつしたよ' : 'コピーしたよ')) setMenu(null); }} style={pill({ minHeight: 40, background: '#fffaf0', boxShadow: `0 0 0 2px ${INK}33` })}><PlanetDot planet="folder" size={20} />{t.title}</button>)}
                        {!targets.length && <span style={{ fontSize: 13, opacity: 0.7 }}>フォルダが ないよ</span>}
                      </div>
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                        {acts.filter((a) => a !== 'move').map((a) => (
                          <button key={a} data-menu={a} onClick={() => {
                            if (a === 'open') { setMenu(null); toggleBundle(menuRow.id, key); }
                            else if (a === 'keepPick') { setMenu(null); setKeepPick(key); toggleBundle(menuRow.id, key); }
                            else if (a === 'pinCover' && openB) { if (doEdit({ t: 'pin', bundle: openB.bundle, key }, 'ひょうしに したよ')) setMenu(null); }
                            else if (a === 'keepOnly' && openB) { setConfirm({ act: 'keepOnly', bundle: openB.bundle, key, plan: planKeepOnly(lib, openB.bundle, key) }); setMenu(null); }
                            else if (a === 'deleteVersion' && openB) { setConfirm({ act: 'deleteVersion', bundle: openB.bundle, key, plan: planDeleteVersion(lib, key) }); setMenu(null); }
                            else if (a === 'deleteBundle') { setConfirm({ act: 'deleteBundle', bundle: key, key, plan: planDeleteBundle(lib, key) }); setMenu(null); }
                            else if (a === 'remove') { if (doEdit({ t: 'remove', folder: menuRow.id, key }, 'はずしたよ')) setMenu(null); }
                            else if (a === 'unbundle' && openB) { if (doEdit({ t: 'unbundle', folder: menuRow.id, bundle: openB.bundle, key }, 'だしたよ')) setMenu(null); }
                            else if (a === 'dissolve') { if (doEdit({ t: 'dissolve', folder: menuRow.id, bundle: key }, 'ばらしたよ')) setMenu(null); }
                            else if (a === 'bundleWith') { setPending({ folder: menuRow.id, key }); setMenu(null); }
                          }} style={pill({ background: '#fffaf0', boxShadow: `0 0 0 2px ${INK}33` })}>{MENU_LABEL[a]}</button>
                        ))}
                      </div>
                    </>
                  );
                })()}
              </div>
            </div>
          )}

          {bagCard && (
            <div data-bag-card onClick={() => setBagCard(false)} style={{ position: 'absolute', inset: 0, zIndex: 8, background: 'rgba(14,16,50,0.62)', display: 'flex', alignItems: 'flex-end' }}>
              <div onClick={(e) => e.stopPropagation()} style={{ width: '100%', background: C.tab, color: INK, borderRadius: '18px 18px 0 0', padding: '16px 16px max(16px, env(safe-area-inset-bottom))', boxSizing: 'border-box', display: 'grid', gap: 12 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
                  <div style={{ background: SHEET_BG, borderRadius: 18, padding: 8, flex: 'none' }}><BagMeter variant={flags.bag} fill={usage.ratio} over={usage.over} reduced={reduced} size={76} /></div>
                  <div style={{ display: 'grid', gap: 6 }}>
                    <b style={{ fontSize: 17 }}>{bagLine(usage)}</b>
                    <span data-bag-card-text style={{ fontSize: 14, lineHeight: 1.5 }}>{cardText(usage)}</span>
                  </div>
                </div>
                {usage.over && <span style={{ fontSize: 13, color: '#9a5a14', lineHeight: 1.5 }}>{overLine(usage)}<br />{graceLine()}</span>}
                <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
                  <button data-bag-bigger onClick={() => setToast('マナで おおきく できます（あとで）')} style={pill({ minHeight: 48, background: LAV, color: '#fff' })}>おおきくする</button>
                  <button data-bag-detail aria-pressed={detail} onClick={() => setDetail((v) => !v)} style={pill({ minHeight: 40, background: `${INK}14`, boxShadow: 'none' })}>くわしく</button>
                  <button data-bag-close onClick={() => setBagCard(false)} style={pill({ minHeight: 40, marginLeft: 'auto', background: `${INK}14`, boxShadow: 'none' })}>とじる</button>
                </div>
                <span style={{ fontSize: 12, opacity: 0.7 }}>マナで もっと おおきい ふくろに できます（まだ つかえません）</span>
                {detail && <span data-bag-detail-text style={{ fontSize: 13 }}>{detailLine(usage)}</span>}
              </div>
            </div>
          )}

          {confirm && (
            <div data-confirm onClick={() => setConfirm(null)} style={{ position: 'absolute', inset: 0, zIndex: 7, background: 'rgba(14,16,50,0.62)', display: 'flex', alignItems: 'flex-end' }}>
              <div onClick={(e) => e.stopPropagation()} style={{ width: '100%', background: C.tab, color: INK, borderRadius: '18px 18px 0 0', padding: '16px 16px max(16px, env(safe-area-inset-bottom))', boxSizing: 'border-box', display: 'grid', gap: 14 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
                  <div style={{ background: SHEET_BG, borderRadius: 16, padding: 6, flex: 'none' }}><BagMeter variant={flags.bag} fill={Math.max(0, usage.usedBytes - confirm.plan.bytes) / paid} freed={confirm.plan.bytes / paid} over={false} reduced size={64} /></div>
                  <div style={{ display: 'grid', gap: 6 }}>
                    <b data-confirm-text style={{ fontSize: 16, lineHeight: 1.5 }}>{confirmText(confirm)}</b>
                    <span data-confirm-bag style={{ fontSize: 14 }}>{afterLine(usage.usedBytes, confirm.plan.bytes, paid)}</span>
                  </div>
                </div>
                <span style={{ fontSize: 12, opacity: 0.7 }}>けしたら もとに もどせないよ（5びょうだけ もどせる）</span>
                <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end' }}>
                  <button data-confirm-cancel onClick={() => setConfirm(null)} style={pill({ minHeight: 48, minWidth: 96, justifyContent: 'center', background: `${INK}18`, boxShadow: 'none' })}>やめる</button>
                  <button data-confirm-ok onClick={() => {
                    const c = confirm; setConfirm(null);
                    const op: EditOp = c.act === 'keepOnly' ? { t: 'keepOnly', bundle: c.bundle, key: c.key } : c.act === 'deleteVersion' ? { t: 'deleteVersion', key: c.key } : { t: 'deleteBundle', bundle: c.bundle };
                    if (doEdit(op, 'けしたよ')) { closeCol(); }
                  }} style={pill({ minHeight: 48, minWidth: 120, justifyContent: 'center', background: LAV, color: '#fff' })}>けす</button>
                </div>
              </div>
            </div>
          )}

          {rename && (
            <div data-rename onClick={() => setRename(null)} style={{ position: 'absolute', inset: 0, zIndex: 6, background: 'rgba(14,16,50,0.6)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <form onClick={(e) => e.stopPropagation()} onSubmit={(e) => { e.preventDefault(); const r = renameFolder(lib, rename.id, rename.title); if (r.ok) commitLib(r.lib, lib); else setToast(reasonText(r.reason)); setRename(null); }} style={{ background: C.tab, borderRadius: 22, padding: 16, display: 'flex', gap: 10, alignItems: 'center', boxShadow: `0 4px 0 ${INK}44` }}>
                <input autoFocus value={rename.title} maxLength={12} onChange={(e) => setRename({ ...rename, title: e.target.value })} aria-label="フォルダのなまえ" style={{ width: 180, height: 44, border: `2px solid ${INK}55`, borderRadius: 14, padding: '0 12px', fontSize: 18, fontFamily: SHELF_FONT, color: INK, background: '#fffaf0', outline: 'none' }} />
                <button type="submit" style={pill({ background: LAV, color: '#fff' })}>OK</button>
              </form>
            </div>
          )}
        </div>
      </div>
      {look && <div style={{ pointerEvents: 'auto' }}><OpenedView opened={look} reduced={reduced} onClose={() => setLook(null)} fixed={position === 'fixed'} /></div>}
    </div>
  );
}

function doEdit0(f: () => { lib: CollectionSource; ok: boolean; reason?: string }, lib: CollectionSource, commit: (n: CollectionSource, p: CollectionSource) => void, toast: (s: string) => void) {
  const r = f(); if (r.ok) commit(r.lib, lib); else toast(reasonText(r.reason));
}

