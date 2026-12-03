A deploy adds one synchronous call to every request, and every answer is 150 ms slower. Apdex counts anything over its threshold as unhappy, so a small constant delay can move a whole kind from satisfied to tolerating. See [Latency regression](/incidents/latency-regression).

Look at the response times on the [App Server](/components/server)s. They are slower by the same amount on every request, so they are not queueing.

## In the real world

The Apdex method, described on [Wikipedia](https://en.wikipedia.org/wiki/Apdex), counts a response as satisfied, tolerating or frustrated by a threshold, so a fixed added delay can move a whole class of requests across a line. Google's [chapter on monitoring distributed systems](https://sre.google/sre-book/monitoring-distributed-systems/) treats latency as one of the four signals to watch.

:::Spoiler
**These pass.**

- Switch both App Servers to a faster runtime, Go. Faster code leaves room for the extra 150 ms.

**These fail.**

- Doing nothing.
- Bigger App Servers. Capacity helps with queueing, and this delay is not queueing.
:::
