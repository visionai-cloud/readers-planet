# Vendored Claude Code skills

These skills are copied into the repo, not installed from a marketplace. That way every clone gets the same,
reviewed instructions. Each one is pinned to the upstream commit that was reviewed on 2026-12-14.
SKILL.md files are instructions that Claude follows, so treat changes to this folder like code changes:
review the diff in a PR.

| Skill | Use it for | Upstream | Commit | License |
|---|---|---|---|---|
| `frontend-design` | Visual direction for new pages and components | [anthropics/skills](https://github.com/anthropics/skills/tree/c82f95bc9d46711013adb11f692bcd915f559ce0/skills/frontend-design) `skills/frontend-design` | `c82f95bc9d46711013adb11f692bcd915f559ce0` | Apache-2.0 (`LICENSE.txt`) |
| `ui-ux-pro-max` | Design-system research: palettes, font pairs, UX rules, Next.js/shadcn stack rules, token export | [nextlevelbuilder/ui-ux-pro-max-skill](https://github.com/nextlevelbuilder/ui-ux-pro-max-skill/tree/dc798091282c826f85948d65968ac75492e62b9d/.claude/skills/ui-ux-pro-max) `.claude/skills/ui-ux-pro-max` | `dc798091282c826f85948d65968ac75492e62b9d` | MIT (`LICENSE`) |
| `web-design-guidelines` | Auditing UI code (accessibility, focus, forms, touch targets) | [vercel-labs/agent-skills](https://github.com/vercel-labs/agent-skills/tree/18e8440f8e9eebe072fe1617bf19af957e942a97/skills/web-design-guidelines) `skills/web-design-guidelines` | `18e8440f8e9eebe072fe1617bf19af957e942a97` | MIT (stated in upstream README) |
| `react-best-practices` | Next.js/React performance rules | same repo, `skills/react-best-practices` | `18e8440f8e9eebe072fe1617bf19af957e942a97` | MIT (stated in upstream README) |
| `composition-patterns` | Component API design for the UI kit | same repo, `skills/composition-patterns` | `18e8440f8e9eebe072fe1617bf19af957e942a97` | MIT (stated in upstream README) |
| `shadcn` | Using shadcn/ui components and CLI correctly | [shadcn-ui/ui](https://github.com/shadcn-ui/ui/tree/c666d3cf934de461faf5ebfb24717cf06ab3bbd5/skills/shadcn) `skills/shadcn` | `c666d3cf934de461faf5ebfb24717cf06ab3bbd5` | MIT (`LICENSE.md`) |
| `apple-design` | Interaction feel: spring motion, drag/swipe/sheet gestures, interruptible transitions, reduced motion. By Emil Kowalski (design engineer, ex-Vercel/Linear), distilled from Apple's WWDC talks; not affiliated with Apple | [emilkowalski/skills](https://github.com/emilkowalski/skills/tree/8660acef2380863cd8a6f40febd208e4f396d0d2/skills/apple-design) `skills/apple-design` | `8660acef2380863cd8a6f40febd208e4f396d0d2` | MIT (`LICENSE`) |
| `supabase` | Supabase Auth, Storage, RLS, MCP server, debugging and security checklist | [supabase/agent-skills](https://github.com/supabase/agent-skills/tree/c9be0e931b7930f7d02126d04774d904c381e7d7/skills/supabase) `skills/supabase` (v0.1.2) | `c9be0e931b7930f7d02126d04774d904c381e7d7` (2 Oct 2026) | MIT (`LICENSE`, copied from the repo root) |
| `supabase-postgres-best-practices` | Postgres schema, index, query, locking and connection rules, for Postgres anywhere | same repo, `skills/supabase-postgres-best-practices` (v1.1.1) | `c9be0e931b7930f7d02126d04774d904c381e7d7` | MIT (`LICENSE`, copied from the repo root) |

## What was reviewed

- Every SKILL.md entry file was read in full, and every vendored file was scanned for shell, network and
  prompt-injection patterns.
- `ui-ux-pro-max/scripts/*.py` use only the Python standard library and read the bundled CSV/JSON data.
  They make no network calls and start no subprocesses.
- `web-design-guidelines` ships its rules at a pinned upstream SHA and says not to fetch them from the network.
- The Vercel skills contain no executable scripts.
- `apple-design` is a single SKILL.md with no scripts, commands or network calls. It mentions a sibling skill,
  `../animation-performance/SKILL.md`, which is not vendored; that reference is left as is.
- The two Supabase skills are Markdown only, with no scripts. Network references are Supabase docs, the
  changelog, and one `curl` that checks whether `mcp.supabase.com` is reachable. `supabase/references/skill-feedback.md`
  files a GitHub issue on `supabase/agent-skills`, but only after asking the user; treat that as publishing.
- Installed by vendoring instead of `npx skills add supabase/agent-skills`, which would fetch the latest,
  unreviewed version.

## Project rules that override a skill

- `supabase`: its "Making and Committing Schema Changes" section assumes Supabase CLI migrations. This project's
  schema is owned by Prisma (`packages/db`), so schema changes go through `prisma migrate`, never
  `apply_migration`, `execute_sql` DDL or `supabase db pull`. See the Supabase section of `CLAUDE.md`.

## Local modifications

| Skill | Change | Why |
|---|---|---|
| `ui-ux-pro-max` | Left out `scripts/tests/` (upstream's own test suite and fixtures, about 300 KB) | Not needed to use the skill |
| `shadcn` | Left out `evals/` and `agents/openai.yml` | Upstream eval data and Codex metadata |
| `shadcn` | Removed the `allowed-tools` frontmatter that pre-approved `npx shadcn@latest *` | Commands that download and run the latest npm package should prompt, not run unreviewed |
| `shadcn` | Replaced the `` !`npx shadcn@latest info --json` `` block, which ran automatically every time the skill loaded, with an instruction to run the CLI version pinned in `apps/web/package.json` | Same reason. Also, the command would fail before `apps/web` exists |

Not adopted, for the record:
- `pbakaus/impeccable`: its hooks still run when the model's commands are denied, it downloads a binary on first use, and it was flagged by a third-party audit.
- `Leonxlnx/taste-skill`: aimed at marketing pages, and flagged by an audit.
- Vendor-specific skills (BoardUI, PocketUI): tie us to their component catalogues.

## Updating a skill

1. Pick the new upstream commit and read the diff of that skill's folder on GitHub.
2. Fetch that commit, copy the folder over the vendored one, and re-apply the local modifications above.
3. Update the commit column, and open a PR whose description summarises the upstream changes.
