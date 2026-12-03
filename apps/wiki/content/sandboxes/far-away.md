Light takes about 150 ms to cross an ocean and back. A user in Sydney talking to a server in Virginia pays that on every call, and no amount of capacity changes it. It takes a copy of the system nearer to them.

Check the latency on the reads of the users outside North America. The App Servers are fast; the distance is not.

## In the real world

Cloudflare's [explainer on latency](https://www.cloudflare.com/learning/performance/glossary/what-is-latency/) separates the delay caused by distance from the delay caused by slow servers, and says why the first can only be cut by moving content nearer. Its [explainer on CDNs](https://www.cloudflare.com/learning/cdn/what-is-a-cdn/) shows how copies at edge locations do that.

:::Spoiler
**These pass.**

- Open the EU and Asia-Pacific regions and put an App Server in each, linked to the data stores. Link each region's Users to its own App Server.
- Turn on Spread on the Wide-column Store, so its data has a copy in each region.

**These fail.**

- Doing nothing.
- Making the App Servers in North America much bigger. Capacity does not shorten distance.
:::
