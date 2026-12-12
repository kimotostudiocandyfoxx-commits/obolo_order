import { STORIES_NEW_HOMES } from '../lib/onboarding/stories';
const want = process.argv.slice(2);
for (const d of [2, 3, 4, 5, 6, 7, 8, 11]) {
  const steps = STORIES_NEW_HOMES[d]?.steps ?? [];
  let still: string | null = null;
  steps.forEach((s: any, i) => {
    if ((s.t === 'still' || s.t === 'arrive') && 'image' in s) still = s.image;
    if (s.t === 'say' && still && want.includes(still)) {
      const n = steps[i + 1] as any;
      if (n?.t === 'say' && n.who !== s.who) console.log(d, i, still, s.who, '→', n.who);
    }
  });
}
