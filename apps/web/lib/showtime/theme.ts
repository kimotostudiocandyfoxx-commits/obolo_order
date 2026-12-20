import type { FriendKitId, PlanetConfig, RiderForm } from '@/lib/planet/planets';

/**
 * Showtime's per-planet look (PlanetConfig.showtime; owner 2026-12-19: no Jupiter art, words or uchiwa on another planet's Showtime).
 *   background  what blurs behind the posts: 'meadow' (Jupiter's garden: grass, trees, uchiwa) or 'reef' (Mercury: mint shallows, shell islands)
 *   seat        the sofa next to the My-○○ and the oshi seats: 'cloud' (the pastel cloud sofa) or 'shell' (components/showtime/shellSeat.ts)
 *   tint        an optional tint on the seats (placeholder planets borrow the world's ground tint)
 *   rider       the creator figure: the planet's Bati form (rich rig, tiers R / M) and its friend kit (tier S)
 * Pure: tested in theme.test.ts.
 */
export type ShowtimeTheme = { background: 'meadow' | 'reef' | 'library' | 'dunes'; seat: 'cloud' | 'shell'; tint: string | null; rider: { form: RiderForm; friendKit: FriendKitId } };

export function showtimeThemeOf(p: PlanetConfig): ShowtimeTheme {
  const reef = p.world.style === 'reef';
  const st = p.showtime ?? {};
  return {
    background: st.background ?? (reef ? 'reef' : 'meadow'),
    seat: st.seat ?? p.seat?.design ?? (reef ? 'shell' : 'cloud'),
    tint: st.tint !== undefined ? st.tint : p.seat ? p.seat.tint : p.world.placeholder ? p.world.groundTint : null,
    rider: { form: p.rider.form, friendKit: p.rider.friendKit },
  };
}
