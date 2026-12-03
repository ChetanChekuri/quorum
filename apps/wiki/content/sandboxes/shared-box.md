Many first deployments put the app and Postgres on one VM. They compete for the same RAM and CPU, so a busy hour for one is a bad hour for both, and a bigger box just moves the ceiling. The App Server here has a database built into it.

Read the App Server's card: its memory and CPU are shared between the app and its local database. The later objectives add a launch and a Burn cap, so the answer has to be cheap as well as big.

## In the real world

PostgreSQL's [resource consumption settings](https://www.postgresql.org/docs/current/runtime-config-resource.html) give `shared_buffers` guidance for a dedicated database server, which assumes the machine's memory is not also used by the app. The Twelve-Factor App's page on [backing services](https://12factor.net/backing-services) argues for treating the database as a separate resource that can be swapped without code changes.

:::Spoiler
**These pass.**

- Place a [Database](/components/database) Node and link the App Server to it. That splits the two workloads.
- For the launch, give the Database the memory family and the App Server the compute family, with the App Server one size up. Each Node now fits its work.
- When launch week ends, size the App Server back down to meet the lower Burn cap.

**These fail.**

- Resizing the shared box. It passes the first objective, then misses the launch objective, which also caps Burn.
:::
