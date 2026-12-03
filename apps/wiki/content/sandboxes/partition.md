When two regions lose contact, calls between them time out, and a leader that cannot see its followers may keep taking writes that diverge from theirs. See [Network partition](/incidents/partition).

Look at the Board: the Database is in Europe and the App Servers are in North America, so every write crosses the cut.

## In the real world

ACM Queue's [The Network is Reliable](https://queue.acm.org/detail.cfm?id=2655736) collects real reports of partitions and packet loss in production networks. GitHub's [October 2018 post-incident analysis](https://github.blog/news-insights/company-news/oct21-post-incident-analysis/) says connectivity between two sites was lost for 43 seconds, which started 24 hours and 11 minutes of degraded service.

:::Spoiler
**These pass.**

- Fence the old leader from its incident banner, so only one side takes writes.
- Or move the Database to the App Servers' region, North America, before the partition. Then no write crosses the cut.

**These fail.**

- Doing nothing. The partition never ends by itself.
- More App Servers. The problem is where the Database is.
:::
