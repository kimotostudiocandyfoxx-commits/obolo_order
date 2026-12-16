/**
 * The facade kit of the town's shopping streets (client 2026-12-16): the sizes of the 8 modules, shared by the world (which lays them
 * out along the streets, so a shop's footprint matches its picture) and the scene (components/lab/uranusTown/sphere/facades.ts builds them).
 */
export type FacadeSpec = { w: number; h: number; roof: 'dome' | 'gable' | 'flat'; stories: number; bouquet: boolean; balcony: boolean; wall: string; awning: [string, string]; roofCol: string[] };
export const FACADE_D = 3.9;
export const FACADES: FacadeSpec[] = [
  { w: 3.6, h: 7.0, roof: 'dome', stories: 2, bouquet: true, balcony: false, wall: '#f6c3cc', awning: ['#f08aa4', '#fff4e4'], roofCol: ['#9fd8c8', '#fff4e4'] },
  { w: 4.4, h: 6.4, roof: 'gable', stories: 2, bouquet: false, balcony: true, wall: '#bfe6d6', awning: ['#7fc9b4', '#fff4e4'], roofCol: ['#e8a8a0'] },
  { w: 5.2, h: 7.4, roof: 'dome', stories: 2, bouquet: true, balcony: true, wall: '#d9ccf2', awning: ['#b49ce6', '#fff4e4'], roofCol: ['#f6c3cc', '#fff4e4'] },
  { w: 3.6, h: 8.2, roof: 'gable', stories: 3, bouquet: false, balcony: false, wall: '#fbe9b5', awning: ['#f4b45c', '#fff4e4'], roofCol: ['#a9c6e8'] },
  { w: 4.4, h: 7.0, roof: 'flat', stories: 2, bouquet: true, balcony: false, wall: '#c4def2', awning: ['#6fb0e0', '#fff4e4'], roofCol: ['#fff4e4'] },
  { w: 5.2, h: 6.6, roof: 'gable', stories: 2, bouquet: false, balcony: true, wall: '#f8d1b6', awning: ['#f08aa4', '#fff4e4'], roofCol: ['#b8a2e0'] },
  { w: 4.4, h: 7.8, roof: 'dome', stories: 3, bouquet: true, balcony: false, wall: '#f6c3cc', awning: ['#7fc9b4', '#fff4e4'], roofCol: ['#fbe9b5', '#f6a8b8'] },
  { w: 3.6, h: 6.2, roof: 'gable', stories: 2, bouquet: false, balcony: false, wall: '#bfe6d6', awning: ['#f08aa4', '#fff4e4'], roofCol: ['#f4c28a'] },
];
