# readers-planet

Online bookstore for Pakistan: cash on delivery, JazzCash, Easypaisa and bank transfer, with
prices in PKR.

- Architecture and delivery plan: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)
- Branching, commits and review rules: [CONTRIBUTING.md](CONTRIBUTING.md)

- Design screens (open in a browser): [design/index.html](design/index.html)

## Development

Requirements: Node 24 LTS (22.12 or later works), pnpm 11 (`corepack enable` picks the pinned version), Docker.

```sh
pnpm install
pnpm test        # unit tests in every workspace
pnpm lint
pnpm typecheck
pnpm format      # Prettier; CI runs format:check
```

Workspaces:

| Path | What |
|---|---|
| `packages/shared` | Pure helpers shared by web and API: money in paisa, Pakistani mobile numbers, ISBN, slugs |

pnpm refuses package versions published in the last 14 days (`minimumReleaseAge` in `pnpm-workspace.yaml`).
CI (`.github/workflows/ci.yml`) runs format, lint, typecheck and tests on every PR into `develop` or `prod`.
