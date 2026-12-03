A garbage-collected runtime pauses to clean its heap, and the pause lands on whatever request is running. The mean barely moves, but the p99 does. See [GC pause storm](/incidents/gc-storm).

Watch the p99 of reads on the Java [App Server](/components/server)s. The p50 stays flat while the p99 climbs.

## In the real world

Discord's post [Why Discord is switching from Go to Rust](https://discord.com/blog/why-discord-is-switching-from-go-to-rust) describes latency spikes every couple of minutes in its Read States service that it traced to garbage collection, even though the code allocated little. Google's paper [The Tail at Scale](https://research.google/pubs/the-tail-at-scale/) explains why rare slow responses dominate what users see.

:::Spoiler
**These pass.**

- Switch both App Servers to the memory family. More heap means fewer collections.
- Or set the collector to ZGC on both, which pauses for far less time.

**These fail.**

- Doing nothing.
- Setting the collector to Parallel. It trades short pauses for long ones, so the p99 gets worse.
:::
