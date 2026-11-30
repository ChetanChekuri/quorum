# Bombadil specifications

[Bombadil](https://github.com/antithesishq/bombadil) fuzzes the UI. It clicks, types, drags on the boards, resizes the viewport, and checks properties in every state.

- `wiki.ts` covers every wiki page, with extra weight on the Component cards, the Design boards, and the practice boards.
- `game.ts` covers the title menus, the board, the free Sandbox, the Challenges, and imports of files that are not saves.
- `shared.ts` holds the board gestures, keys, and viewport sizes, and the layout and accessibility properties.
- `serve.ts` serves a production build with the same asset rules as Cloudflare.

Build first, then fuzz:

```sh
pnpm --filter @quorum/wiki build && pnpm fuzz:wiki
pnpm --filter @quorum/web build && pnpm fuzz:game
```

Bombadil needs Chrome. Set `CHROME` to its path when Bombadil cannot find it. In an orb, also pass `--no-sandbox`.

The specifications read IDs from the built sitemap and from `menu-pages.ts`. They do not import from the Simulation, because Bombadil's bundler cannot load it.
