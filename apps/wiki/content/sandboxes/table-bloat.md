PostgreSQL keeps the old version of every updated row until VACUUM cleans it. Heavy updates can outrun the cleaning, and the table fills with dead rows, so every read and write costs more CPU. See [Table bloat](/incidents/table-bloat).

Look at the [Database](/components/database)'s CPU: it climbs although the traffic has not changed.

## In the real world

PostgreSQL's chapter on [routine vacuuming](https://www.postgresql.org/docs/current/routine-vacuuming.html) explains that updated and deleted rows leave dead versions that VACUUM must reclaim. Uber's post [Why Uber Engineering Switched from Postgres to MySQL](https://www.uber.com/blog/postgres-to-mysql-migration/) describes how Postgres's row versions and on-disk format multiplied writes under heavy updates.

:::Spoiler
**These pass.**

- Make the Database bigger. The extra CPU absorbs the cost of the dead rows.

**These fail.**

- Doing nothing: the Database cannot carry the dead rows.
- More App Servers. The Database is the bottleneck.
- A [Cache](/components/cache) in front. It helps reads, not the writes that cause the bloat.
:::
