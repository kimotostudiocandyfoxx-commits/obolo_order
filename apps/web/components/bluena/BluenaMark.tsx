/**
 * Bluena's HUD mark (owner 2026-12-19: variant #3 A — a moonstone orb with a clear crescent (Bluena comes from Luna: what you collect
 * goes home to your Moon) in a cream cloud cradle; painted, no glow): the painted sprite in public/ui/bluena/hud (master 1024, 512 illustration, 64 / 128 / 192 for 1x-3x, a simpler
 * flat version for tiny sizes). Art: design/style-ac/planetmini/bluena1/out/moonstone.webp (sheet design/style-ac/bluena/bluena3-AB-sheet.jpg). Used by every place that shows the count of kept works (the
 * plaza, the sky / sea island, the rooms, Showtime's keep pop, the first-time hint): the collect fly-in targets [data-meadow-pouch].
 * No text, no animation of its own (the callers' pops respect reduced motion).
 */
const DIR = '/ui/bluena/hud/';
export const BLUENA_MARK = { master: `${DIR}bluena-1024.webp`, large: `${DIR}bluena-512.webp` } as const;

export function BluenaMark({ size, flat }: { size: number; /** the simpler flat sprite (auto under 28 px) */ flat?: boolean }) {
  const px = Math.round(size);
  const useFlat = flat ?? px < 28;
  const set = useFlat ? `${DIR}bluena-flat-32.webp 32w, ${DIR}bluena-flat-64.webp 64w, ${DIR}bluena-flat-96.webp 96w` : `${DIR}bluena-64.webp 64w, ${DIR}bluena-128.webp 128w, ${DIR}bluena-192.webp 192w, ${DIR}bluena-512.webp 512w`;
  return <img src={useFlat ? `${DIR}bluena-flat-64.webp` : `${DIR}bluena-128.webp`} srcSet={set} sizes={`${px}px`} width={px} height={px} alt="" aria-hidden draggable={false} style={{ display: 'block', width: px, height: px, pointerEvents: 'none' }} />;
}
