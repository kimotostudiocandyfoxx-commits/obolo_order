// Plan step of profileart-par.yml: validates the dispatch and prints the matrix (one chunk of ids per runner). No network, no spending.
import { readFileSync, appendFileSync, existsSync } from 'node:fs';
const { TASK, IDS = '', PERJOB = '1', MAXY = '60', DRY = '0' } = process.env;
if (!['saturn', 'venus', 'pluto', 'neptune', 'mars', 'mercury', 'uranus', 'a3d'].includes(TASK)) throw new Error(`task must be saturn|venus|pluto|neptune|mars|mercury|uranus|a3d, got "${TASK}"`);
const cfg = JSON.parse(readFileSync(`scripts/profileart/${TASK}-jobs.json`, 'utf8'));
const ids = IDS.split(',').map((s) => s.trim()).filter(Boolean);
if (DRY !== '1' && !ids.length) throw new Error('a paid run needs an explicit ids list');
if (new Set(ids).size !== ids.length) throw new Error('duplicate ids');
const byId = new Map(cfg.jobs.map((j) => [j.id, j]));
const bad = ids.filter((i) => !byId.has(i)); if (bad.length) throw new Error(`unknown job ids: ${bad.join(', ')}`);
if (DRY !== '1' && cfg.approved !== true && TASK !== 'a3d') throw new Error(`${TASK}-jobs.json approved is not true`);
const est = ids.reduce((a, i) => a + (byId.get(i).estYen || 0), 0);
if (DRY !== '1' && est > Number(MAXY) + 0.001) throw new Error(`sum of estimates ¥${est} exceeds max_yen ¥${MAXY}`);
const n = Math.max(1, Number(PERJOB) || 1), list = ids.length ? ids : [''];
const chunks = []; for (let i = 0; i < list.length; i += n) { const c = list.slice(i, i + n); chunks.push({ ids: c.join(','), key: (c.join('_') || 'all').replace(/[^A-Za-z0-9_-]/g, '').slice(0, 60) }); }
console.log(`${TASK}: ${ids.length} id(s), estimate ¥${est}, ${chunks.length} runner(s)`);
if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `matrix=${JSON.stringify(chunks)}\n`);
else console.log(JSON.stringify(chunks));
