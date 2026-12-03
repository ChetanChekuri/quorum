A store with several replicas can answer a read from one that has not seen the latest write yet. The fix is a quorum: read from R copies and write to W copies of N, and when R + W is greater than N the two sets share at least one up-to-date copy.

Look at the Wide-column Store's replicas, R and W. A later objective fails a replica, so the settings must survive that.

## In the real world

The [Dynamo paper](https://www.allthingsdistributed.com/files/amazon-dynamo-sosp2007.pdf) defines R and W as the number of replicas that must answer a read or a write, and uses a quorum-like protocol. Werner Vogels's [Eventually Consistent: Revisited](https://www.allthingsdistributed.com/2008/12/eventually_consistent.html) explains the tradeoffs, and Kyle Kingsbury's [Jepsen test of Cassandra](https://aphyr.com/posts/294-jepsen-cassandra) found bugs in the lightweight transactions of a replicated store.

:::Spoiler
**These pass.**

- Set N = 3, R = 2 and W = 2. R + W is 4, which is more than 3, so every read overlaps the latest write, and one replica can be down.

**These fail.**

- N = 5 with R = 1 and W = 1. More replicas do not help: R + W is 2, so reads still miss.
- N = 3, R = 1 and W = 3. Reads are fresh, but W = N means a write fails with one replica down.
:::
