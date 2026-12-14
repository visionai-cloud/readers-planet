# Contributing

## Branches

| Branch | Purpose | Deploys to |
|---|---|---|
| `prod` | What is live in production. Changes only through release PRs from `develop`. | Production |
| `develop` | Integration branch and default branch. Every feature PR targets it. | Staging |
| `feat/*`, `fix/*`, `chore/*`, `docs/*`, `refactor/*`, `test/*` | One change each, branched from `develop`. | — |
| `hotfix/*` | Urgent production fix, branched from `prod`. | — |

Rules:
- Never push directly to `develop` or `prod`. Every change goes through a pull request.
- Never force-push to `develop` or `prod`.
- Keep branches short-lived. Rebase on `develop` before asking for review if it has moved.
- After a hotfix is merged into `prod`, merge `prod` back into `develop` right away.

## Workflow

1. `git switch develop && git pull`
2. `git switch -c feat/<short-description>`
3. Commit in small, logical steps (see the commit format below).
4. Push and open a PR into `develop` using the PR template.
5. CI must pass and at least one reviewer must approve before merging.
6. **Squash-merge.** The PR title becomes the commit on `develop`, so it must follow the commit format.
7. **Release:** open a PR from `develop` → `prod` titled `release: vX.Y.Z`, and list the included PRs.
   Merge it with a merge commit, not a squash, so `prod` keeps the history. Then tag the release.

## Commit messages

[Conventional Commits](https://www.conventionalcommits.org/):

```
<type>(<scope>): <summary in imperative mood, ≤ 72 chars>

<optional body: why the change was made, not what changed>
```

- **Types:** `feat`, `fix`, `docs`, `refactor`, `test`, `chore`, `ci`, `perf`, `build`.
- **Scopes:** `web`, `api`, `db`, `shared`, `infra`, `payments`, `orders`, `catalog`, `admin`.

Examples:
- `feat(orders): hold stock when an order is created`
- `fix(payments): reject JazzCash callbacks with an invalid secure hash`

## Definition of done

A PR is ready to merge when:
- [ ] It does one thing. Unrelated changes go in their own PR.
- [ ] Tests at the right level are included (see `docs/ARCHITECTURE.md` §9):
  - **New pure function:** a unit test, written first.
  - **New API route:** integration tests with no login, as a customer, and as an admin.
  - **Bug fix:** a regression test that fails before the fix and passes after it.
- [ ] Lint, typecheck and tests pass locally and in CI.
- [ ] Database changes come with a Prisma migration. Destructive migrations are called out in the
      PR, along with a rollback note.
- [ ] No secrets, credentials or customer data in code, commits, logs or PR text.
- [ ] Docs are updated if behaviour, setup or architecture changed.

## Code review

- Reviewers check correctness, security (auth on every route, input validation, payment hash
  checks), tests and readability, in that order.
- The author resolves every comment, either with a change or a reply. The reviewer resolves the
  thread.
- Do not merge your own PR without a review, except for docs-only changes when no one else is available.
  Say so in the PR when you do.
