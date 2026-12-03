A whole cloud region fails. A system that lives in one region goes down with it, and no amount of capacity inside it helps. See [Region outage](/incidents/region).

Look at the region switcher and the Wide-column Store's Spread setting.

## In the real world

AWS's [summary of the October 2025 DynamoDB disruption](https://aws.amazon.com/message/101925/) in US-EAST-1 says a latent race condition in DNS management left an empty record for the regional endpoint, which the automation failed to repair. The [Reliability pillar](https://docs.aws.amazon.com/wellarchitected/latest/reliability-pillar/welcome.html) of the Well-Architected Framework covers designing for failure of a region.

:::Spoiler
**These pass.**

- Open a second region, place an App Server there linked to the data stores, and link that region's Users to it. Turn on Spread on the Wide-column Store, so the data has a copy there.

**These fail.**

- Doing nothing.
- A second region with the data left in the first. The new servers have nothing to read.
- Bigger App Servers in the first region.
:::
