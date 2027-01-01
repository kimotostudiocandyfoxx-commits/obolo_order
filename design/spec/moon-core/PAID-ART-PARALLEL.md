# Paid art in parallel (saturn / venus / pluto / a3d)

Workflow: `.github/workflows/profileart-par.yml` ("Profile art lab PARALLEL"). Dispatch only. The old `profileart-lab.yml` still works unchanged (serial, one run at a time) and is the fallback.
Scripts: `scripts/profileart/{saturn,venus,pluto,a3d}.mjs` (now using `par-lib.mjs`), plan step `par-plan.mjs`, tests `par-lib.test.mjs`.

## How it works
- `plan` job: validates task/ids (unknown id, duplicate, `approved`, sum of `estYen` ≤ `max_yen`, paid run needs an explicit id list) and splits ids into chunks (`per_job`, default 1 id per runner).
- `run` job: a matrix over the chunks, `max-parallel: 4`, each chunk on its own runner, `fail-fast: false`. Job-level concurrency group `profileart-par-<task>-<chunk>` only serialises the *same* chunk dispatched twice. Different tasks, different ids, and two dispatches at once all run at the same time.
- Each runner runs the same script as before with `PAR=1` and `ANIMALS=<its ids>`.

## Cap safety (the old guarantee "ledger + est before every paid call" is kept)
- PAR runs never write the shared `spent-<task>.json`. Each writes its own `spent-<task>-job-<tag>.json` (only when something was charged) and its own `log-par-<tag>.md`. Therefore no two runners ever edit the same file, and git merges are conflict-free.
- Committed spend = base ledger + all `spent-<task>-job-*.json` + every *open reservation* (`spent-<task>-resv-<id>.json` with no entry yet in a job ledger).
- Before a paid call a runner does: `git pull --rebase` → re-check "already made" → recompute committed incl. in-flight → refuse if `committed + est > totalCapYen` → commit the reservation file → `git push`. A push is a compare-and-swap on the branch head: if anyone pushed first, git rejects it, the runner drops its reservation commit, pulls and recomputes (with the winner's reservation included). So two runners can never both claim the same free room. Tested with 8 racing processes against a bare repo (`node --test scripts/profileart/par-lib.test.mjs`: exactly 3 of 8 win when there is room for 3).
- Same id reserved twice → refused (no double charge). Output already on the branch → refused. Per-runner `MAX_YEN` check unchanged; the plan step additionally requires the whole dispatch to fit `max_yen`.
- Settle: at the end the save step runs `par-lib.mjs settle` (deletes reservations whose id has a ledger entry) and commits outputs + job ledger + reservation deletion in one commit (pull --rebase + push, 12 retries with jittered backoff, never forced; disjoint files so no conflicts). The results are also uploaded as a workflow artifact first, so a failed push loses nothing.
- Failure: if a job errors, its reservation **stays** (it may have been paid). It keeps counting against the cap until someone checks the Runware/Tripo dashboard and, if nothing was charged, releases it: `node scripts/profileart/par-lib.mjs release <task> design/concepts/moon/profile-art <id>` then commit + push that deletion. There is no blind retry.
- Legacy runs (`profileart-lab.yml`) also count job ledgers and open reservations in their cap check, but they still write the base file; do not run legacy and PAR for the same task at the same moment.
- Rate limits: Runware HTTP 429 is retried with exponential backoff + jitter (8 tries) for every call; 5xx only for the read-only `getResponse` poll; a submit is never retried on a 5xx/timeout (it may be charged). Tripo task-level 429 (nothing charged) keeps the 10×60 s loop, now in all four scripts. Concurrency is 4 runners per dispatch; keep the total of simultaneously running dispatches ≤ 4 Tripo jobs.

## Dispatch commands (coordinator)
Dry (zero cost, no git writes), two tasks at once:
```
gh workflow run profileart-par.yml --ref claude/solar-system-home-planets-ew766y -f task=saturn -f dry=1 -f max_yen=999
gh workflow run profileart-par.yml --ref claude/solar-system-home-planets-ew766y -f task=venus  -f dry=1 -f max_yen=999
```
Paid, 8 single-id Tripo jobs in parallel (4 at a time; the other 4 start as runners free up) – ONE dispatch:
```
gh workflow run profileart-par.yml --ref claude/solar-system-home-planets-ew766y \
  -f task=saturn -f ids=saturnT6,saturnT7,saturnT8,saturnT9,saturnT10,saturnT11,saturnT12,saturnT13 -f max_yen=400 -f dry=0
```
(`max_yen` must be ≥ the sum of the `estYen` of the ids; 8 × 46.5 = 372.) Different planets at the same time = separate dispatches:
```
gh workflow run profileart-par.yml --ref <branch> -f task=venus -f ids=venusT12,venusT13 -f max_yen=100 -f dry=0
gh workflow run profileart-par.yml --ref <branch> -f task=pluto -f ids=plutoA1,plutoB1,plutoC1 -f max_yen=60 -f dry=0
```
Several image jobs per runner: add `-f per_job=3`. A single dispatch never uses more than 4 runners (`max-parallel: 4`, fixed in the YAML).
Check progress: `gh run list --workflow=profileart-par.yml`; in-flight money: `node scripts/profileart/par-lib.mjs status <task> design/concepts/moon/profile-art` on a fresh `git pull`.

## Risks / notes
- `max-parallel` is per dispatch; N simultaneous dispatches can exceed 4 runners (Tripo/Runware may answer 429; handled by backoff, cap accounting is unaffected).
- Reservation uses the estimate; if the real cost exceeds `estYen` the overshoot is that difference (Tripo v3.1 = ¥46.5 exactly, images within cents).
- `a3d` jobs with `approved:false` are skipped by the script, as before.
- The branch head is the lock: heavy unrelated pushing to the branch makes reservations retry (up to 25 times); a runner that cannot reserve pays nothing and reports "NOT STARTED".
