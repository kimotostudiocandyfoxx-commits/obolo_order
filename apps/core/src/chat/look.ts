import type { ChatMember } from '@obolo/core-types';
import { figureOfRow } from '../figure/service';

/** the columns of `users` that say how a member looks (the same ones GET /v1/users/:id/profile returns) */
export interface LookRow {
  robeStyle?: string | null;
  avatarKind?: string | null;
  avatarId?: string | null;
  glassesId?: string | null;
  glassesWear?: string | null;
  earsId?: string | null;
  figureVersion?: number | null;
  figureKey?: string | null;
  figureThumbKey?: string | null;
}
export type Look = Pick<ChatMember, 'robeStyle' | 'avatar' | 'glassesId' | 'glassesWear' | 'earsId' | 'figureUrl' | 'figureThumbUrl' | 'figureVersion'>;

/** DB columns -> the look fields of the ring / chat member DTOs (same mapping as the profile service's avatarOf) */
export function lookOfRow(r: LookRow, mediaBase = ''): Look {
  const k = r.avatarKind;
  const avatar: Look['avatar'] = k === 'face' ? { kind: 'face', id: null } : (k === 'mask' || k === 'animal' || k === 'fullmask') && r.avatarId ? { kind: k, id: r.avatarId } : null;
  return {
    robeStyle: (r.robeStyle as Look['robeStyle']) ?? null,
    avatar,
    glassesId: (r.glassesId as Look['glassesId']) ?? null,
    glassesWear: (r.glassesWear as Look['glassesWear']) ?? null,
    earsId: (r.earsId as Look['earsId']) ?? null,
    ...figureOfRow(r, mediaBase),
  };
}
