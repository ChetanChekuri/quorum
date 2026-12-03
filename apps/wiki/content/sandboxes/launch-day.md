A game launch brings 6× the realtime messages, and every client connects at once. One Realtime Hub has to hold all those connections. See [Launch day](/incidents/launch-day).

Look at the [Realtime Hub](/components/ws): its message rate is far above what it carries.

## In the real world

Google Cloud's post on [bringing Pokémon GO to life](https://cloud.google.com/blog/products/containers-kubernetes/bringing-pokemon-go-to-life-on-google-cloud) describes the launch infrastructure, and the Guardian reports Pokémon GO [drew 50 times the traffic Niantic expected](https://www.theguardian.com/technology/2016/sep/30/pokemon-go-traffic-google). A launch is the case where a forecast, and the capacity built on it, is most likely to be wrong.

:::Spoiler
**These pass.**

- Switch the Hub's runtime to Go, which does more per core.
- Or turn on Clustering on the Hub and make it one size bigger, so the connections spread over several processes.

**These fail.**

- Doing nothing.
- A bigger Hub alone. Size does not help a Hub that is limited by its runtime.
:::
