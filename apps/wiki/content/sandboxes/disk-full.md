Databases write logs and write-ahead files as well as rows, and a volume nobody watched eventually fills. A Database with a full disk cannot write, so every checkout fails, while reads may still work. See [Disk full](/incidents/disk-full).

Look at the [Database](/components/database)'s disk gauge: it is full, and the writes fail.

## In the real world

URnetwork's [postmortem of an October outage](https://ur.io/outages/2026-10-21) says runaway connection churn filled the database disk and took the platform down. PostgreSQL's [write-ahead log documentation](https://www.postgresql.org/docs/current/wal-intro.html) explains why a database writes more than rows, which is why a disk can fill without table growth.

:::Spoiler
**These pass.**

- Press Expand volume on the Database. It makes room, writes come back, and checkouts work again.

**These fail.**

- Doing nothing. The disk never frees itself.
- Restarting the Database. It does not free the disk.
- Bigger App Servers. The servers were never the bottleneck.
:::
