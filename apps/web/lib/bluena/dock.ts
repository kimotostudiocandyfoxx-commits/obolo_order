/**
 * Where the ONE shared Bluena icon (components/bluena/BluenaDock.tsx, mounted once in the root layout) shows. Pure + tested, so a new screen is one line here.
 * Rules: only in the new world (core on, signed in); only on the main screens below; and never where the screen already has its OWN tappable Bluena
 * (the chat composer's button, the planet rooms' pouch, the plaza's corner button): those carry `data-bluena-local` / `data-bluena-btn` / `data-bluena-button`.
 */
export const DOCK_SCREENS = ['/enter', '/lab/enter', '/me', '/friends', '/temple', '/chat', '/jupiter', '/mercury', '/saturn', '/lab/moon-chat'] as const;
export const dockOnPath = (path: string | null | undefined): boolean => !!path && DOCK_SCREENS.some((p) => path === p || path.startsWith(`${p}/`));
export const LOCAL_ENTRY_SELECTOR = '[data-bluena-local],[data-bluena-btn],[data-bluena-button]';

/** the icon's box: 44 px (a touch target), 12 px from the left edge and just BELOW the 44 px back / exit button row that every inner screen keeps at the top left (12..56). Safe areas added. */
export const DOCK_SIZE = 44;
export const DOCK_LEFT = 12;
export const DOCK_TOP = 12 + 44 + 8;
export function dockBox(safe: { top: number; left: number } = { top: 0, left: 0 }): { left: number; top: number; right: number; bottom: number } {
  const left = Math.max(DOCK_LEFT, safe.left), top = DOCK_TOP + safe.top;
  return { left, top, right: left + DOCK_SIZE, bottom: top + DOCK_SIZE };
}
