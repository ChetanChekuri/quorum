# Contributing

Thank you for your interest in Quorum.

## Open an issue before you start

If you have an idea for a feature, a mechanic, or a change to the design, open an issue first and
wait for a reply before you write code.

The game does not have a fixed direction yet. I may reject an idea, even a good one, if it does not
fit where the game goes next. I do not want you to spend time on a pull request that I cannot
accept.

Small fixes, such as typos and clear bugs, do not need an issue first.

## Stack

Quorum is built on Cloudflare for the runtime, Alchemy for infrastructure,
Effect UI for the browser, and Effect for the server and the shared contract.

| Path                  | Contents                                                                     |
| --------------------- | ---------------------------------------------------------------------------- |
| `apps/web`            | The Effect UI game client, the website Worker, and static assets.            |
| `apps/wiki`           | The player wiki, prerendered at build time. Prose lives in `content/`.       |
| `apps/backend`        | Effect RPC handlers and the API Worker entry.                                |
| `packages/simulation` | The pure Simulation. The browser plays it; the API Worker replays it.        |
| `packages/qmc`        | The content compiler: catalog content in `.qm` files to TypeScript and Rust. |
| `packages/rpc`        | The wire contract: RPC groups, schemas, declared errors, and the API prefix. |
| `packages/ui`         | The shared design language: primitives, the theme, and game views.           |

Alchemy composes the website and the API into one deployment. A service binding routes
same-origin API requests to the backend.

## Get started

Requirements: Node.js 24.11 or newer and pnpm 12.

```sh
pnpm install
pnpm dev            # the default stack
```

## Verify a change

```sh
pnpm check      # Vite+ formatting and lint
pnpm typecheck
pnpm test
pnpm build
```

Pre-commit runs `pnpm check`. Pre-push runs the typecheck and the tests.

## Changelog

`apps/wiki/changelog/` holds one Markdown file per UTC day. `changelog:write` reads that day's
commits, writes the entry, and renders both changelog pages:

```sh
pnpm --filter @quorum/wiki changelog:write -- 2026-11-08
pnpm --filter @quorum/wiki changelog:render
```

The `changelog` workflow runs the first command every day at 00:17 UTC and pushes the entry to `main`.
Edit the day's file on `main` and render again if the wording is off. An existing entry is never rewritten;
delete the file to write it again, or pass `--force`.

The writer calls Workers AI with `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID`. Set
`CHANGELOG_API_URL`, `CHANGELOG_API_KEY`, and `CHANGELOG_MODEL` to use another OpenAI-compatible
endpoint. [ADR 0021](docs/adr/0021-the-changelog-is-written-from-the-commits.md) has the reasoning.

## Deploy

CI deploys every push to `main` to the `prod` stage at <https://playquorum.dev>, after the
checks pass. The job reads `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` from the
repository's Actions secrets. Alchemy keeps the stack state in a Cloudflare state-store Worker in
the same account, so CI needs no other credentials.

`pnpm deploy` runs the same deployment from your machine. Only the `prod` stage attaches the
custom domains (`playquorum.dev` and `wiki.playquorum.dev`); other stages use their `workers.dev` URL.

The API Worker has no `workers.dev` URL. The website reaches it through its service binding, so
the RPC endpoint has one public origin. Remove `workersDev: false` in `alchemy.run.ts` when the
API needs its own URL or custom domain.

## Art

The social card `apps/web/public/og.png` is a screenshot of `apps/web/art/og.html`, and the README
hero `docs/images/hero.png` is a screenshot of `apps/web/art/hero.html`. Each file says how to
render it again. The other images in `docs/images` are screenshots of the running game.

## Design notes

- [Game design document](https://wiki.playquorum.dev/design) — the full design, from simulation to balancing.
- [CONTEXT.md](CONTEXT.md) — the game vocabulary that code and UI copy use.
- [docs/adr](docs/adr) — the decisions behind the design and the code.
- [Architecture](docs/architecture.md) — app and RPC boundaries.
- [Tooling](docs/tooling.md) — Vite+, Turbo, and Oxfmt/Oxlint responsibilities.
- [Guardrails](docs/guardrails.md) — the rules and the checks that enforce them.
- [Adding a feature](docs/extending.md) — the path from contract to handler to UI.
