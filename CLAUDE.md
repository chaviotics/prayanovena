# CLAUDE.md

Pray a Novena: a static library of 9-day Catholic novenas. `novenas/<slug>/novena.json` → `tools/build.py` → `site/`, which is committed; Netlify publishes `site/` on every push and builds nothing. Never touch novena-finances.

## Start lean

- Read `PROJECT_LOG.md` (current state, about 4k tokens). Dated history is in `log/YYYY-MM.md`; grep it, don't read it whole.
- New novena: follow `skill/SKILL.md`, which has its own reading list. Content rules (Scripture, saints, print, numbers) live there and in the log's "Decisions and rules"; don't restate them elsewhere.
- Read a tool's docstring before its code, and only the parts of large files you need.
- Shared prayers (Our Father, Hail Mary, Glory Be, Memorare, opening lines) live once in `novenas/prayers.json`; its `_how` says how to change one.

## How to work

1. **Think first.** State your reading of the ask. Ask once only if the answer changes Chav's goal or the step can't be undone; otherwise take the likeliest reading and say which.
2. **Simplest change that works.** No new scripts, options or abstractions for a one-off; extend the existing tool. If a simpler way exists, say so and push back.
3. **Surgical.** Touch only what the ask needs. Don't reword other novenas, tidy neighbouring code, or regenerate every PDF, picture or link preview when one slug changed. Mention unrelated problems; don't fix them unasked.
4. **Know the check before you start, then run only that:** build.py warnings, `check_verses.py`, `check_print.py`, or `shots.py <slug>` for the page you changed; `tools/make.py <slug>` runs them all for one novena (add `--skip pdf,og` when the words didn't change). After a failure, re-run only what failed.

## Shipping

How a finished `/forge` change lands. New novenas use the novena-maker skill (`skill/SKILL.md`), not forge.

- **Gate**, in a clean clone of the branch tip, every exit code 0: `python3 tools/build.py` (no WARNING lines) then `git diff --exit-code site/`; plus `python3 tools/make.py <slug>` per novena touched.
- **Preview:** a site change is shown to Chav as a Claude artifact (`build.py --artifact <slug>` or `shots.py`), linked in the PR.
- **Merge:** through a pull request Chav merges on GitHub, one change per PR, after the gate and an independent review. Merging to `main` is the deploy.
- **Log:** the entry goes in `log/YYYY-MM.md` in the same PR, with no model name.
- **Stop and ask before merging:** new dependencies; anything published outside the repo; prayer, reflection or Scripture wording; the locked print format; anything that changes every novena (templates, all PDFs).
- **Review with the strongest model:** prayer and Scripture wording, saint facts, the Privacy page, CSP and analytics.

## Logging

`PROJECT_LOG.md` holds state only and stays under 20 KB. Entries go in this month's `log/YYYY-MM.md`, 3 to 5 lines each: what changed, where, the commit. A tweak gets no entry; its commit message is the record. Lasting rules go in "Decisions and rules", not in entries. Commits carry no Co-Authored-By lines.
