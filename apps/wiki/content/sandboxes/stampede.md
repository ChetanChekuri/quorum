A Cache that restarts empty sends every request to the Database at once, and the Database falls over. This is a [Cache stampede](/incidents/stampede). It is why real caches coalesce duplicate misses and warm up before taking traffic.

Look at the [Cache](/components/cache)'s guard options. The Database's load spikes the moment the Cache restarts.

## In the real world

Facebook's NSDI paper [Scaling Memcache at Facebook](https://www.usenix.org/system/files/conference/nsdi13/nsdi13-final170_update.pdf) introduces leases to address stale sets and thundering herds against the database. Its [account of the 2010 outage](https://engineering.fb.com/2010/09/23/uncategorized/more-details-on-today-s-outage) shows a cache deleting keys on database errors, which sent still more queries at a database that was already struggling.

:::Spoiler
**These pass.**

- Turn on Coalescing and Warming on the Cache. Coalescing sends one request to the Database for many identical misses, and warming fills the Cache before traffic arrives. Together they pass all three objectives.

**These fail.**

- No change: the first restart takes the Database down.
- Coalescing alone, or Coalescing with a bigger Database. Both pass the first restart, but the last objective brings 50% more traffic and another restart, and they stop there.
:::
