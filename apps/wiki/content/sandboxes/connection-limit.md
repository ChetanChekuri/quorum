Every App Server keeps a pool of connections open to Postgres, and Postgres allows only so many. Add servers or double the pools, and the database starts refusing connections even though it has CPU to spare. The [Connection exhaustion](/incidents/connections) incident is exactly this.

Look at the Database's connection gauge and the `refused` errors when more PHP servers appear. Three PHP servers already share one Postgres.

## In the real world

The PostgreSQL wiki page on the [number of database connections](https://wiki.postgresql.org/wiki/Number_Of_Database_Connections) explains why a database performs worse, not better, when too many clients hold connections open at once. [PgBouncer](https://www.pgbouncer.org/) exists because every app server keeping its own pool adds up, and the project describes itself as a lightweight pooler that sits between them and Postgres.

:::Spoiler
**These pass.**

- Place a [Connection Pooler](/components/pooler) between the App Servers and the Database. It multiplexes many client connections onto few database connections.
- To take the promotion, add more App Servers that link to the Pooler, not to the Database, and give each 40 workers.

**These fail.**

- Adding App Servers without a Pooler. Each opens its own pool, so the Database refuses more of them and the first objective never passes.
:::
