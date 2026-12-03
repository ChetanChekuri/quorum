A cache holds a value until its time to live (TTL) runs out. If a write-heavy table changes faster than the cache is invalidated, reads return old rows. See [Stale reads](/incidents/stale-read).

Look at the [Cache](/components/cache)'s TTL and its write strategy.

## In the real world

AWS's page on [caching strategies](https://docs.aws.amazon.com/AmazonElastiCache/latest/dg/Strategies.html) describes lazy loading, write-through and TTLs, and says the first can leave stale data in the cache. The DynamoDB docs on [read consistency](https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/HowItWorks.ReadConsistency.html) show a managed store that lets callers choose between faster and fresher reads.

:::Spoiler
**These pass.**

- Set the TTL to 10 seconds, so old values expire soon.
- Or set the Cache's strategy to Write-through, so a write updates the Cache as it goes.

**These fail.**

- Doing nothing.
- A TTL of one hour. The reads are stale even before the incident starts.
- A bigger Database. It makes reads faster, not fresher.
:::
