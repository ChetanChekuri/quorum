Most web traffic is reads, and a small Database can only run so many of them. A [Cache](/components/cache) answers repeat reads from memory, which is far cheaper than making the Database bigger. Later a new query ships without an index and every read scans the table.

Watch the Database's load against the read share of traffic. The objectives escalate from a steady state to a viral spike, then to a [slow query](/incidents/slow-query).

## In the real world

Facebook's NSDI paper [Scaling Memcache at Facebook](https://www.usenix.org/system/files/conference/nsdi13/nsdi13-final170_update.pdf) is about a workload dominated by reads, where a cache in front of the database does most of the work. AWS's [caching strategies](https://docs.aws.amazon.com/AmazonElastiCache/latest/dg/Strategies.html) for ElastiCache describe the ways to fill and expire it.

:::Spoiler
**These pass.**

- Put a Cache between the App Servers and the Database.
- For the viral spike, resize the Database one step.
- When the slow query appears, add an index to the Database.

**These fail.**

- A [Read Replica](/components/replica). It passes the first objective, but its reads can be stale, so stale errors show on the Board.
- Only a bigger Database. It stalls on the viral objective, which sets a Burn cap.
:::
