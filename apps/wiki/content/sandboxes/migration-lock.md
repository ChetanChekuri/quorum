`ALTER TABLE` on a big table can hold a lock while it copies the table, and every write queues behind it until it times out. Real teams run such migrations online, in small steps. See [Schema migration lock](/incidents/migration-lock).

Look at the [Database](/components/database): writes are queued behind one long statement, and reads are fine.

## In the real world

PostgreSQL's page on [explicit locking](https://www.postgresql.org/docs/current/explicit-locking.html) lists which statements take which locks, and `ALTER TABLE` is among those that can block reads and writes. GitHub's post on [gh-ost](https://github.blog/news-insights/company-news/gh-ost-github-s-online-migration-tool-for-mysql/) describes the online schema migration tool it built so that changing a big table does not stop the service.

:::Spoiler
**These pass.**

- Press Cancel migration. It releases the lock, the queue drains, and checkouts work again.

**These fail.**

- Doing nothing. The migration runs until it times out, then comes back.
- A bigger Database. It waits behind the same lock.
:::
