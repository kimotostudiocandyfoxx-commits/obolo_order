/**
 * The backdrop of the stand-alone chat demo (/lab/moon-chat). In the Moon the chat sits on the real 3D plaza; here a still of THAT scene stands in for it:
 * a screenshot of /lab/moon3d at the chat framing (the quilted floor, the crescent sofa with its cloud ring, the night sky), taken with every figure hidden
 * (the chat figure is the overlay). `still` (default) | `gradient` (a plain dark gradient, also for light mode / when the picture fails) — see public/lab/moonchat/sky.
 */
export type SkyKind = 'still' | 'gradient';
export const parseSky = (v: string | null | undefined): SkyKind => (v === 'gradient' ? 'gradient' : 'still');
export const GRADIENT = 'linear-gradient(#0b0a24, #1c1b4a 60%, #2a2750)';
export const SKY_STILL = { landscape: '/lab/moonchat/sky/moon-chat-ipad.webp', portrait: '/lab/moonchat/sky/moon-chat-phone.webp' } as const;
export const skyBackground = (kind: SkyKind, portrait: boolean): string =>
  kind === 'gradient' ? GRADIENT : `url(${portrait ? SKY_STILL.portrait : SKY_STILL.landscape}) center bottom/cover #0b0a24`;
