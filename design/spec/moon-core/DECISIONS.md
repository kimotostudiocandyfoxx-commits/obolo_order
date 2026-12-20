# Moon-core: owner decisions (2026-12-20)

Plain facts, one line of why each. These override anything in `CORE-DESIGN.md` or `INVENTORY.md` that differs.

1. **One Work row per work.** A work has one stable id and is never copied per planet. Its media is stored once. "Posted to a planet" is `posted_at` on the Work row; the planet is derived from the work's kind. The 88 h life is computed from `posted_at` (no cron, no job). Purchases are keyed by `work_id`.
   Why: today a work exists in a Moon table and again in a planet table under another id, so a purchase can break; one row removes the question "which one is real".
2. **No re-posting after the 88 h.** When the 88 hours end the work lives inside its My~ as before; it is not posted again. To fly again the author makes a new work on the Moon.
   Why: keeps the number of works flying and the counts from growing without end.
3. **When a seller leaves (or deletes a sold work).** The earlier proposal "refund buyers 8 yen from the platform" is rejected (risk of paying twice). New rule: seller earnings are held 14 days before they can be paid out; when the seller leaves, buyers are refunded ONLY from the seller's not-yet-paid-out balance; amounts already paid out are not refunded. The buy screen says: the right to view lasts while the work exists; if the author deletes it you can no longer view it.
   Why: the platform never pays out of its own pocket for a seller's choice, and buyers are told before they buy. **Legal-review item (L6)** before real money.
4. **Pause.** Every planet except Jupiter and Mercury is paused until Moon<->Jupiter and Moon<->Mercury are complete. The first slices already made for Saturn, Pluto and Venus stay as parked lab work (not deleted, not extended).
   Why: finish two planets end to end before spreading.
5. **Design first, then build.** The design is finished and made simple BEFORE building; no implementation starts until the owner signs the design.
   Why: avoid rework. Sign-off = the owner answers `OPEN-QUESTIONS.md` (batch by batch) and approves `CORE-DESIGN.md` and `MOON-UI.md`.

6. **Storage: one total quota per user, no per-kind size caps (2026-12-20).** Each user has ONE total storage quota for their works and media (it starts at the old `STORAGE_FREE_GB` value, 1 GB; the owner may offer a paid add-on later; add-on price and units are a later owner decision). Head, chibi and plaza-generated files are not counted. Video is stored ONLY as a transcoded phone-quality file (720p preferred, 480p fallback); the original is discarded after transcoding. Images are resized/compressed once; audio is compressed once. A technical per-file safety cap (e.g. 200 MB upload before transcoding) exists only against abuse and failed uploads and is not shown as a rule.
   Why: Cloudflare R2 has no egress fee and its cost is linear in stored GB, so a per-user quota keeps cost bounded and an add-on priced above cost cannot lose money; people make different mixes of content, so one total is fairer than per-kind caps. Video transcoding costs compute (CPU time per upload), which is accepted. When the quota is full the user cannot make new works until they delete something or buy more; works already posted stay up. What happens to an unpaid add-on is a later decision (suggestion: 30-day grace, then the owner chooses what to delete, never silent deletion).

Earlier decisions that stay (from `design/DECISIONS-LATEST.md` and `user-data-model.md` §7): one plaza lock 「ダチのみ」 per user for all planets; per-work 「ダチだけ」 dropped; delete user = delete works; no rankings, creators never see who kept; keeping is final; maker gets all 8 yen (fee 0, 12/13).
