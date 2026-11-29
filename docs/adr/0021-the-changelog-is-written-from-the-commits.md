# The changelog is written from each day's commits

Players check `/about/changelog` to see what moved since their last Company. A page of commit
subjects by day says nothing to them: "Wire the remaining game flows and migrate saves" is noise,
and the list grows with every internal commit.

The changelog holds one Markdown file per UTC day in `apps/wiki/changelog/`. A daily workflow builds
a brief from that day's commits, asks a model for a short player-facing entry, checks the answer, and
pushes the entry and the two rendered pages straight to `main`.

Facts stay in code. `apps/wiki/scripts/changelog.ts` picks the day's non-merge commits, reads their
subjects, bodies, file lists, and patches, and hands the model a brief. It then checks the answer:
links must name a commit from that day, the entry has no heading or frontmatter, and it stays under
the word limit. The model writes words; it cannot invent a hash or a link. The entry is a normal file
in the repository, so a writer can edit any sentence after the fact and the next render keeps it.

The model runs on Workers AI through its OpenAI-compatible endpoint, using the `CLOUDFLARE_API_TOKEN`
and `CLOUDFLARE_ACCOUNT_ID` secrets the deploy already needs. `CHANGELOG_API_URL`,
`CHANGELOG_API_KEY`, and `CHANGELOG_MODEL` point the writer at another provider without a code change.
Each entry follows Keep a Changelog: an `### Added`, `### Changed`, `### Fixed`, or another of its
sections, one bullet per change, and the commits at the end of each bullet. It talks to the player as
"you", in the active voice, gives each item enough detail to stand on its own, and keeps the
technical detail light. It picks what you would notice first and leaves the rest to the links.

A second call edits the draft. The writer sees the patches, so it names internals; the editor sees
only the draft, so it can cut those words without learning new ones. A failed edit keeps the draft.

Considered options:

- **Flue in the action.** Flue runs a one-file agent in CI, and its sandbox could read the diffs
  itself. It adds 225 packages to the lockfile (AWS SDK, Google GenAI, Express, MCP) for one prompt,
  and it does not fix the pull-request permission. Rejected; the digest already gives the model the
  facts it needs.
- **Commit subjects from the merge history.** It is cheap and unreadable to a player. Rejected.
- **A release-please style changelog from pull requests.** The repository merges pull requests, but
  its own commits are squashed from branches and titles describe implementation. It reads as a
  developer log. Rejected.
- **Writing every entry by hand.** The best prose, and the first thing to be skipped on a busy day.
  Rejected.

## Consequences

- The `changelog` workflow pushes to `main` with `GITHUB_TOKEN`, so a branch rule on `main` must let
  `github-actions[bot]` push. That push starts no other workflow, so the entry goes live with the next
  deploy.
- The model needs Workers AI access on `CLOUDFLARE_API_TOKEN`, or the three `CHANGELOG_*` settings
  that name another endpoint.
- A day with nothing a player can see gets no file, so the page skips it.
- `changelog/all.md` lists every day that has an entry, not every commit. The commit history stays on
  GitHub.
- The contents rail lists the days, not their `###` sections, because the sections repeat on every
  day.
- No one reviews the entry before it lands. Fix a bad sentence in `apps/wiki/changelog/<day>.md` on
  `main` and render again.
