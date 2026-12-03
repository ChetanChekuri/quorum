A read replica copies the primary a moment late. A customer who pays and reloads can read an order that does not exist yet. See [Replication lag](/incidents/repl-lag). Systems fix it by sending a user's reads to the primary for a short time after they write.

Look at the replica lag when the write burst hits: it is a few seconds, and the checkout reads fall behind it.

## In the real world

AWS's page on [Aurora MySQL replication](https://docs.aws.amazon.com/AmazonRDS/latest/AuroraUserGuide/AuroraMySQL.Replication.html) describes replica lag, the delay before a read replica shows a write. Werner Vogels's [Eventually Consistent: Revisited](https://www.allthingsdistributed.com/2008/12/eventually_consistent.html) names read-your-writes as a guarantee that a system may or may not give.

:::Spoiler
**These pass.**

- Turn on Read your writes on both App Servers. A user's reads then follow their writes to a copy that has them.

**These fail.**

- Doing nothing.
- Adding more replicas and linking the servers to them. More copies lag the same way, so checkouts still read old data.
:::
