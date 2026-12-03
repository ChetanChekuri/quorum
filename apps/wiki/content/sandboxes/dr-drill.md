A disaster recovery drill is a scripted failure of your home region, to measure whether you can recover. A plan that has never been run is a guess. See [DR drill](/incidents/dr-drill).

Look at the drill control and the region switcher.

## In the real world

ACM Queue's [discussion on resilience engineering](https://queue.acm.org/detail.cfm?id=2371297) includes Kripa Krishnan on running large disaster tests against real systems, which is where plans meet the parts nobody wrote down. AWS's [disaster recovery whitepaper](https://docs.aws.amazon.com/whitepapers/latest/disaster-recovery-workloads-on-aws/disaster-recovery-workloads-on-aws.html) defines the recovery objectives a drill measures.

:::Spoiler
**These pass.**

- Open a second region with an App Server, linked to the data stores, and turn on Spread on the Wide-column Store. Then run the drill. Every kind is served from the second region and no write is lost.

**These fail.**

- Doing nothing.
- Running the drill with one region.
- Running it with a second region but the data not spread.
:::
