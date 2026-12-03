A premiere makes video demand 4× in a single minute. Video is bytes, and bytes are what a CDN is for: it serves them from edge caches near the viewer, so they never reach your servers. See [Premiere spike](/incidents/premiere-spike).

Look at the load on the [App Server](/components/server)s from the video requests, and at the Burn cap on the second objective.

## In the real world

Cloudflare's [explainer on CDNs](https://www.cloudflare.com/learning/cdn/what-is-a-cdn/) describes serving content from edge caches near the viewer instead of from the origin. Netflix's [Open Connect](https://openconnect.netflix.com/en/) is its own CDN, built so that video bytes come from servers placed close to its viewers.

:::Spoiler
**These pass.**

- Place a [CDN](/components/cdn) between Users and the Load Balancer. It answers the video from the edge.

**These fail.**

- Doing nothing.
- Bigger App Servers. They pass the surge, but they break the Burn cap.
:::
