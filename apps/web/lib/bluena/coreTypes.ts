/**
 * The core's Bluena JSON as the web reads it (the shapes of @obolo/core-types bluena.ts). Declared by hand so the web does not depend on a workspace package; the contract run in
 * apps/core (test/webBluena.contract.test.ts) feeds the adapter the real server's answers and fails if these drift. No runtime code.
 */
export type CoreBluenaItem = {
  id: string;
  source: 'made' | 'collected';
  kind: 'art' | 'song';
  title: string;
  imageUrl?: string;
  audioUrl?: string;
  author: string;
  authorId: string | null;
  planet: string;
  bytes: number;
  at: number;
  fromMessage: string | null;
  /** own works only: never flown / flown / taken back */
  fly?: 'ready' | 'posted' | 'back';
};
export type CoreBluenaFolder = { id: string; title: string; position: number; version: number; items: string[] };
export type CoreBluena = { made: CoreBluenaItem[]; collected: CoreBluenaItem[]; folders: CoreBluenaFolder[]; listVersion: number; bagFull: boolean; savedCount: number };
export type CoreCollectResult = { item: CoreBluenaItem; already: boolean };
export type CoreFolderAdd = { folder: CoreBluenaFolder; already: boolean };
export type CoreFolderCreate = { folder: CoreBluenaFolder; listVersion: number; created: boolean };
