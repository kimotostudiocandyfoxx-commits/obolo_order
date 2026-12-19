import type * as THREE from 'three';
import { barkTex, ceilTex, floorTex, lanternTex, propsTex, wallTex } from './paint';
import { shellSkylightTex, shellColumnTex, shellCeilTex, shellFloorTex, shellLanternTex, shellPropsTex, shellWallTex } from '@/components/planet/reef/shellRoom';
import { currentPlanet } from '@/lib/planet/current';

/**
 * The room engine's painters per planet (PlanetKit): the My-○○ room and the oshi rooms are one engine (roomScene.ts); a planet swaps only
 * the hand-painted textures. Jupiter = the wooden My Tree room (paint.ts); Mercury (world style 'reef') = the spiral shell
 * (components/planet/reef/shellRoom.ts). Other planets keep Jupiter's until they get their own.
 */
export type RoomPainters = { wall(): THREE.Texture; floor(): THREE.Texture; ceil(): THREE.Texture; column(): THREE.Texture; lantern(): THREE.Texture; props(): THREE.Texture; /** the floor discs' side and top colours (missing = Jupiter's wood and grass) */ dais?: [string, string]; /** repaints the top-floor skylight (skylight.ts), given its Jupiter painter */ skylight?: (base: () => THREE.Texture) => THREE.Texture };
const WOOD: RoomPainters = { wall: wallTex, floor: floorTex, ceil: ceilTex, column: barkTex, lantern: lanternTex, props: propsTex };
const SHELL: RoomPainters = { wall: shellWallTex, floor: shellFloorTex, ceil: shellCeilTex, column: shellColumnTex, lantern: () => shellLanternTex(lanternTex), props: () => shellPropsTex(propsTex), dais: ['#e3949a', '#f4e0bb'], skylight: shellSkylightTex };
export const roomPainters = (): RoomPainters => (currentPlanet().world.style === 'reef' ? SHELL : WOOD);
