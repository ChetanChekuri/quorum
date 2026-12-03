In a multi-tenant system one tenant can be much bigger than the rest. If its key lands on one shard, that shard's reads and writes cost 3× the CPU, and everything else on it waits behind them. See [Big tenant hot shard](/incidents/hot-shard).

Look at the [Database](/components/database): its CPU is high while the App Servers are fine.

## In the real world

Slack's [account of moving to Vitess](https://slack.engineering/scaling-datastores-at-slack-with-vitess/) says its data was partitioned by workspace ID, so all of one workspace lived on one shard, and lists shard availability for large workspaces among the downsides. Notion's [lessons from sharding Postgres](https://www.notion.com/blog/sharding-postgres-at-notion) covers choosing a shard key for a multi-tenant product.

:::Spoiler
**These pass.**

- Make the Database bigger, which gives the shard room for the heavy tenant.
- Or put a [Cache](/components/cache) between the App Servers and the Database, so repeat reads never reach the shard.

**These fail.**

- Doing nothing.
- More App Servers. They send more load to the same Database.
:::
