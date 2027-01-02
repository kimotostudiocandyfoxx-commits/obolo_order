// Parallel-safe paid-art helper shared by saturn.mjs / venus.mjs / pluto.mjs / neptune.mjs / mars.mjs / mercury.mjs / uranus.mjs / a3d.mjs (doc: design/spec/moon-core/PAID-ART-PARALLEL.md).
//
// Two modes (env PAR):
//   legacy (PAR unset)  the old single ledger spent-<task>.json is read and written as before; the cap check now ALSO counts per-job ledgers and open reservations.
//   PAR=1               this run writes only its OWN ledger file spent-<task>-job-<tag>.json (never the shared base file), logs to log-par-<tag>.md, and
//                       RESERVES each paid job by pushing a reservation file spent-<task>-resv-<id>.json to the branch BEFORE the paid call.
//
// Cap accounting:  committed = base ledger + every spent-<task>-job-*.json + every reservation whose id has no entry in a job ledger yet.
// The reservation push is a compare-and-swap on the branch head (git refuses a non-fast-forward push), so two runners can never both see the
// same free room: the loser fetches, recomputes with the winner's reservation included, and either fits or is refused.
import { existsSync, readFileSync, writeFileSync, readdirSync, mkdirSync, appendFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';

const readJson = (f, d) => { try { return JSON.parse(readFileSync(f, 'utf8')); } catch { return d; } };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const jitter = (ms) => ms * (0.5 + Math.random());

// ---------- pure cap logic (unit tested) ----------
// files = [{ name, json }] of the profile-art dir (only names matching this task are used)
export function ledgerFiles(dir, task) {
  if (!existsSync(dir)) return [];
  return readdirSync(dir).filter((n) => n.startsWith(`spent-${task}-job-`) || n.startsWith(`spent-${task}-resv-`)).map((n) => ({ name: n, json: readJson(`${dir}/${n}`, null) })).filter((f) => f.json);
}
export function tally(files, task) {
  const jobs = files.filter((f) => f.name.startsWith(`spent-${task}-job-`));
  const resv = files.filter((f) => f.name.startsWith(`spent-${task}-resv-`));
  const settledIds = new Set();
  let jobYen = 0;
  for (const f of jobs) { jobYen += Number(f.json.yen) || 0; for (const e of f.json.entries ?? []) settledIds.add(String(e.id).replace(/-cut$/, '')); }
  const open = resv.filter((f) => !settledIds.has(String(f.json.id)));
  const openYen = open.reduce((a, f) => a + (Number(f.json.estYen) || 0), 0);
  return { jobYen, openYen, openIds: open.map((f) => String(f.json.id)), settledIds };
}
// can a job of `est` yen be admitted?  baseYen = base ledger (plus own spending in legacy mode)
export function admit({ baseYen, files, task, id, est, total, eps = 0.001 }) {
  const t = tally(files, task);
  if (t.openIds.includes(id)) return { ok: false, why: `${id} is already reserved by another run (in flight, or a stale reservation: release it by hand)` };
  const committed = baseYen + t.jobYen + t.openYen;
  if (committed + est > total + eps) return { ok: false, why: `total cap ¥${total} would be exceeded (committed ¥${committed.toFixed(1)} incl. in-flight ¥${t.openYen.toFixed(1)}, est ¥${est})`, committed };
  return { ok: true, committed };
}

const git = (args, cwd) => execFileSync('git', args, { cwd, stdio: ['ignore', 'pipe', 'pipe'], encoding: 'utf8' });

export function openGuard({ task, COMMITTED, OUT, DRY, ledgerF, TOTAL, ids = [], env = process.env, cwd = process.cwd() }) {
  const PAR = env.PAR === '1';
  const base = existsSync(ledgerF) ? readJson(ledgerF, { yen: 0, entries: [] }) : { yen: 0, entries: [] };
  const runId = env.GITHUB_RUN_ID || 'local';
  const tag = PAR ? (createHash('sha1').update(ids.join(',')).digest('hex').slice(0, 6) + '-' + (ids.join('_') || 'all').replace(/[^A-Za-z0-9_-]/g, '').slice(0, 40) + '-' + runId) : '';
  const ledger = PAR ? { yen: 0, entries: [] } : base;
  const ownF = `${OUT}/spent-${task}-job-${tag}.json`;
  const G = {
    PAR, ledger, tag, base,
    logFile: PAR ? `${OUT}/log-par-${tag}.md` : `${OUT}/log.md`,
    save() { if (!DRY && (!PAR || ledger.entries.length)) { mkdirSync(OUT, { recursive: true }); writeFileSync(PAR ? ownF : `${OUT}/spent-${task}.json`, JSON.stringify(PAR ? { id: ids.join(','), run: runId, ...ledger } : ledger, null, 1)); } },
    files() { return ledgerFiles(COMMITTED, task); },
    // everything that counts against totalCapYen right now (this workspace's view)
    committed() {
      const t = tally(G.files(), task);
      const b = PAR ? (existsSync(ledgerF) ? readJson(ledgerF, { yen: 0 }).yen : 0) : ledger.yen;
      return b + t.jobYen + t.openYen;
    },
    // authoritative reservation: sync with the branch, re-check "already made" and the cap, push a reservation file (CAS on the branch head)
    async reserve(j, made) {
      G.why = '';
      if (!PAR || DRY) return true;
      const B = env.GITHUB_REF_NAME, remote = env.PAR_REMOTE || 'origin';
      if (!B) { G.why = 'GITHUB_REF_NAME missing (cannot reserve)'; return false; }
      const rf = `${COMMITTED}/spent-${task}-resv-${j.id}.json`;
      for (let att = 0; att < 25; att++) {
        try { git(['pull', '--rebase', '--no-edit', remote, B], cwd); } catch (e) { await sleep(jitter(2000)); continue; }
        if (made(j)) { G.why = `${j.id} already made on the branch`; return false; }
        const a = admit({ baseYen: existsSync(ledgerF) ? readJson(ledgerF, { yen: 0 }).yen : 0, files: G.files(), task, id: j.id, est: j.estYen, total: TOTAL });
        if (!a.ok) { G.why = a.why; return false; }
        mkdirSync(COMMITTED, { recursive: true });
        writeFileSync(rf, JSON.stringify({ id: j.id, estYen: j.estYen, run: runId, at: new Date().toISOString() }, null, 1));
        try {
          git(['add', '-f', rf], cwd);
          git(['-c', `user.name=${env.GIT_AUTHOR_NAME || 'profileart-lab'}`, '-c', `user.email=${env.GIT_AUTHOR_EMAIL || 'profileart-lab@users.noreply.github.com'}`, 'commit', '-m', `Profile art lab: reserve ${task}/${j.id} ¥${j.estYen} [skip ci]`, '--', rf], cwd);
          git(['push', remote, `HEAD:${B}`], cwd);
          return true;
        } catch (e) {
          // rejected (somebody pushed first): drop our reservation commit and recompute from the new head
          try { git(['reset', '--hard', '-q', 'HEAD~1'], cwd); } catch {}
          await sleep(jitter(1500 + att * 400));
        }
      }
      G.why = 'could not push the reservation (branch too busy); nothing was paid';
      return false;
    },
    // Runware call with backoff: HTTP 429 (any call) and 5xx on the read-only getResponse poll are retried; a submit is retried only on 429 (nothing charged)
    async api(body, KEY, ms = 240_000, tries = 8) {
      const poll = Array.isArray(body) && body.every((b) => b.taskType === 'getResponse');
      for (let k = 0; ; k++) {
        const res = await fetch('https://api.runware.ai/v1', { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${KEY}` }, body: JSON.stringify(body), signal: AbortSignal.timeout(ms) });
        const j = await res.json().catch(() => ({}));
        const retryable = res.status === 429 || (poll && res.status >= 500);
        if (retryable && k < tries - 1) { await sleep(jitter(Math.min(60_000, 3000 * 2 ** k))); continue; }
        if (j.errors?.length && !(j.data ?? []).some((d) => d.imageURL || d.outputs)) throw new Error(`${res.status} ${JSON.stringify(j.errors).slice(0, 400)}`);
        return j;
      }
    },
    log(s) { appendFileSync(G.logFile, s); },
  };
  return G;
}

// ---------- CLI (used by the workflow and by hand) ----------
//   node par-lib.mjs settle  <task> <dir>        delete reservation files whose id already has an entry in a job ledger (run before the final commit)
//   node par-lib.mjs release <task> <dir> <id>   delete one reservation by hand (only when you KNOW nothing was charged for it)
//   node par-lib.mjs status  <task> <dir> [base] print committed / in-flight for a task
import { unlinkSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const [cmd, task, dir, arg] = process.argv.slice(2);
  const files = ledgerFiles(dir, task), t = tally(files, task);
  if (cmd === 'settle') { for (const f of files.filter((f) => f.name.startsWith(`spent-${task}-resv-`) && t.settledIds.has(String(f.json.id)))) { unlinkSync(`${dir}/${f.name}`); console.log(`settled ${f.name}`); } }
  else if (cmd === 'release') { const f = `${dir}/spent-${task}-resv-${arg}.json`; if (existsSync(f)) { unlinkSync(f); console.log(`released ${f}`); } else console.log('no such reservation'); }
  else if (cmd === 'status') { const b = readJson(`${dir}/spent-${task}.json`, { yen: 0 }).yen; console.log(JSON.stringify({ base: b, jobs: t.jobYen, inFlight: t.openYen, openIds: t.openIds, committed: b + t.jobYen + t.openYen })); }
  else { console.error('usage: settle|release|status'); process.exit(2); }
}
