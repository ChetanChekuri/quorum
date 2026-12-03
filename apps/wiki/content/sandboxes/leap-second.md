A leap second repeats a second of the clock. Timers fire twice, leases expire early, and requests and locks across a region time out. See [Leap second or clock skew](/incidents/leap-second).

Real systems have crashed on this when software assumed time only moves forward. Look at the incident banner: the whole region misbehaves at once, and none of its Nodes has failed. A new App Server or a bigger one would run on the same clock.

## In the real world

Cloudflare's [account of the leap second at the start of 2017](https://blog.cloudflare.com/how-and-why-the-leap-second-affected-cloudflare-dns/) says a number that should never go negative did, in its DNS software, and a little later caused a panic. Google's [leap smear](https://developers.google.com/time/smear) page explains the alternative of spreading the extra second over many hours.

:::Spoiler
**These pass.**

- Use Restart clocks on the incident. The clocks resync and the timeouts stop.

**These fail.**

- Doing nothing.
- Bigger App Servers.
:::
