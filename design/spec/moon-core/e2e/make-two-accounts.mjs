// creates two synthetic accounts on the local dev core via the real e-mail-code login; prints their sessions as JSON
import { readFileSync } from 'node:fs';
const CORE = process.env.CORE ?? 'http://127.0.0.1:8471';
const LOG = '/tmp/claude-0/wt4a-core.log';
const invites = JSON.parse(readFileSync(LOG, 'utf8').split('\n').find((l) => l.includes('core dev:local ready'))).inviteCodes;
const post = async (p, b, t) => { const r = await fetch(CORE + p, { method: 'POST', headers: { 'content-type': 'application/json', ...(t ? { authorization: `Bearer ${t}` } : {}) }, body: JSON.stringify(b) }); return { s: r.status, j: await r.json().catch(() => null) }; };
const codeFor = async (email) => { for (let i = 0; i < 30; i++) { const ls = readFileSync(LOG, 'utf8').split('\n'); const ix = ls.map((x, k) => (x.includes('to=' + email) ? k : -1)).filter((k) => k >= 0).pop(); const m = ix != null && ix >= 0 && ls[ix + 1] && ls[ix + 1].match(/(\d{6})/); if (m) return m[1]; await new Promise((r) => setTimeout(r, 200)); } throw new Error('no code'); };
const out = [];
for (const [i, [name, color]] of [['はな', 'sakura'], ['そら', 'sky']].entries()) {
  const email = `e2e${Date.now()}${i}@example.test`;
  const a = await post('/v1/auth/code/request', { email, inviteCode: invites[i] });
  if (a.s !== 200) throw new Error('request ' + JSON.stringify(a));
  const code = await codeFor(email);
  const v = await post('/v1/auth/code/verify', { email, code });
  if (v.s !== 200) throw new Error('verify ' + JSON.stringify(v));
  const pr = await fetch(CORE + '/v1/me/profile', { method: 'PUT', headers: { 'content-type': 'application/json', authorization: `Bearer ${v.j.token}` }, body: JSON.stringify({ displayName: name, birth: { year: 2000, month: 5 }, memberColor: color, robeStyle: 'whitish', avatar: { kind: 'animal', id: 'fox' } }) });
  if (pr.status !== 200) throw new Error('profile ' + pr.status + await pr.text());
  out.push({ name, userId: v.j.userId, token: v.j.token, expiresAt: v.j.expiresAt });
}
console.log(JSON.stringify(out));
