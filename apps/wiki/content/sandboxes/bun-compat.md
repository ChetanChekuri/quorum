Bun runs most Node.js code, but not all of it. A package that works on Node can fail on Bun, and the requests that touch it fail while the rest are fine. See [Runtime compatibility](/incidents/bun-compat).

Look at which App Server shows the errors, and at which request kinds fail. The incident names one of the two. The rest of the traffic is healthy, which points at one package, not at capacity.

## In the real world

Bun's own [Node.js compatibility page](https://bun.sh/docs/runtime/nodejs-apis) lists which built-in modules and globals are fully, partly or not implemented, so a package that leans on a missing piece fails at runtime while the rest of the app works.

:::Spoiler
**These pass.**

- Restart the App Server that the incident names. In the game this clears the fault.

**These fail.**

- Doing nothing.
- Restarting the other server.
:::
