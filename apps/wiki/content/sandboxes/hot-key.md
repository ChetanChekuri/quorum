A sharded store spreads keys evenly, until one key is not even. When a celebrity posts, one shard takes 30% of reads and saturates while the others idle. See [Hot key](/incidents/hot-key).

Look at the [Wide-column Store](/components/wide)'s shards: one is red and the rest are quiet. Adding capacity to the store adds it to every shard, including the ones that were never busy.

## In the real world

AWS's DynamoDB guide on [partition key design](https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/bp-partition-key-design.html) explains why traffic must spread across keys to use the table's capacity. Discord's post [How Discord Stores Trillions of Messages](https://discord.com/blog/how-discord-stores-trillions-of-messages) describes "hot partitions" in Cassandra, where concurrent reads on a busy channel degraded the whole node.

:::Spoiler
**These pass.**

- Turn on the store's Split option, so the hot key's reads spread over several shards.

**These fail.**

- Doing nothing.
- A bigger store. The hot key still lands on one shard.
:::
