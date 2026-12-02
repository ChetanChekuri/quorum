# Guardrails

These are the rules this template enforces, and how each one is checked. Change a
rule and its check in the same commit.

| Concern           | Rule                                                                                                                                                                                                                            | Check                                                                                                                                                         |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Host isolation    | `apps/backend/src/contexts` must not import Alchemy or Cloudflare adapters, and must not name Cloudflare global types.                                                                                                          | `apps/backend/src/contexts/boundary.test.ts`                                                                                                                  |
| Simulation purity | `packages/simulation` imports only `effect`, `@typeonce/effect-machine`, and its own files, and names no browser or host globals.                                                                                               | `packages/simulation/src/purity.test.ts`; its tsconfig has no DOM library                                                                                     |
| Determinism       | The Simulation uses only exact math (no `Math.cos`, `Math.exp`, `Math.pow`, `**`, and the like), and one fixed Company and every reference replay end on the same hash in every engine.                                         | `purity.test.ts`; `pnpm test:engines` in Chromium, Firefox, WebKit, and workerd, run by the Engines workflow when the Simulation changes                      |
| Agent access      | An agent can only read the game: the API Worker answers named read-only tools from the last Agent snapshot. Writes need the browser's key, the id is public, a foreign Origin is refused, and a Challenge answers nothing.      | `packages/agent/src/mcp.test.ts`; `packages/agent/src/store.test.ts`; `apps/backend/src/platform/agent-http.test.ts`; `apps/web/src/game/agent-tools.test.ts` |
| Room authority    | A live Room's Simulation runs only in `RoomObject`; the browser never steps the Company, and its Intents go to the Room.                                                                                                        | `apps/web/src/game/update.test.ts` ("a live Room does not step the Company")                                                                                  |
| Room protocol     | Intents and Room messages are declared in `packages/simulation/src/room.ts`; `packages/rpc` keeps the paths and the two Room RPCs.                                                                                              | review of the dependency direction in `docs/architecture.md`                                                                                                  |
| UI package        | `packages/ui` imports no app and not `packages/rpc`; its primitives import neither its game views, its board, nor the Simulation.                                                                                               | `packages/ui/src/boundary.test.ts`                                                                                                                            |
| Localization      | Views read copy from typed `Messages` through `copy(h)`, and every language has the same shape. English catalog copy is read from the Simulation's tables. Text composed at runtime goes through the English-keyed `translate`. | `Messages` in typecheck; `apps/web/src/i18n/catalog.test.ts`                                                                                                  |
| Wire contract     | Only `packages/rpc` declares RPC groups, schemas, declared errors, and path prefixes.                                                                                                                                           | Dependency direction in `docs/architecture.md`                                                                                                                |
| Unstable APIs     | Unstable Effect APIs are allowed only in the files named by a tsconfig override.                                                                                                                                                | `effect-tsgo diagnostics --strict` during `pnpm typecheck`                                                                                                    |
| Routing           | The API prefix has one definition.                                                                                                                                                                                              | `packages/rpc/src/paths.ts`, imported by `alchemy.run.ts`                                                                                                     |
| API surface       | The API Worker has no public URL.                                                                                                                                                                                               | `workersDev: false` in `alchemy.run.ts`                                                                                                                       |
| Telemetry         | Observability configuration lives on the host resources, never in contexts or a shared runtime. Only the app edges import Sentry; contexts use `Effect.withSpan`, and trace headers go to the API prefix only.                  | `apps/backend/src/contexts/boundary.test.ts` and review of `alchemy.run.ts`                                                                                   |
| Component catalog | Every Component has a story in `/catalog`, every state of every story draws, and the page is no wiki page, so search and the sitemap skip it.                                                                                   | `apps/wiki/src/catalog/catalog.test.ts`                                                                                                                       |
| Link targets      | A Link joins only the pairs a Component declares: `:inbound` and `:outbound` agree on every pair, and a routing Link's kinds still have to match. Taps, control Links, Replica copies, and CDC mirrors keep their own rules.    | `packages/simulation/test/links.test.ts`; the pair check in qmc                                                                                               |
| Catalog content   | Catalog data is written in `packages/simulation/content`. The generated TypeScript and `solver/src/catalog.rs` are qmc output, and qmc refuses content that contradicts itself.                                                 | the `content` task before every check, `packages/qmc` tests                                                                                                   |
| Dependencies      | Effect has one version. Vite+ formats TypeScript and Markdown and runs lint; `qmc fmt` formats the Lisp content.                                                                                                                | `pnpm-workspace.yaml` overrides; `pnpm check` runs `qmc fmt --check`                                                                                          |

## Unstable API allowances

`effect-tsgo` fails typecheck when code calls an Effect API marked
`@stability unstable`. A tsconfig override grants the exception per file. The
backend allows `effect/rpc` and `effect/http` in its Worker entry and Worker test, and
`effect/ErrorReporter` there and in each context's `handlers.ts`, where a store failure reaches the
error reporters:

```json
{
  "include": ["src/worker.ts", "src/worker.test.ts"],
  "options": { "allowedUnstableApis": ["effect/rpc", "effect/http", "effect/ErrorReporter"] }
}
```

Add an allowance only when the unstable call is the point of the file, and keep
the pattern narrow. Contexts and the game views in `packages/ui` have no
allowance, so unstable Effect APIs cannot reach them by accident. The two apps
allow the unstable `effect/ui` modules they render with. `apps/web` allows
`effect/rpc` in `src/platform/**` only, where its RPC client lives.

## Review checklist

Before you call a change done:

- Does the change extend the wire contract instead of starting a second one?
- Does a Room change keep the Simulation in `RoomObject` and the browser rendering snapshots?
- Does every handler stay free of bindings and platform types?
- Does each new endpoint have a test that crosses the RPC path?
- Did you edit an allowlist, and is the new entry as narrow as the code needs?
- Do failures use `ApiError` with `Effect.fail` instead of a thrown value?
- Do `pnpm check`, `pnpm typecheck`, `pnpm test`, and `pnpm build` pass?
