Spot capacity is cheap because the provider can take it back, with about 10 seconds of warning. A site that runs only on Spot loses everything when it is reclaimed. See [Spot reclaim](/incidents/spot-reclaim).

Look at the only [App Server](/components/server): it runs on Spot, and the incident reclaims it.

## In the real world

AWS's page on [Spot Instance interruptions](https://docs.aws.amazon.com/AWSEC2/latest/UserGuide/spot-interruptions.html) says Amazon can take capacity back and gives a short warning before it does. Its [best practices for Spot](https://docs.aws.amazon.com/AWSEC2/latest/UserGuide/spot-best-practices.html) say to run workloads that tolerate interruption.

:::Spoiler
**These pass.**

- Add an on-demand App Server beside the Spot one, linked to the Load Balancer and to the data stores, two sizes bigger. When the Spot Node goes, the on-demand one carries the traffic.

**These fail.**

- Doing nothing.
- A bigger Spot server. It is reclaimed all the same.
:::
