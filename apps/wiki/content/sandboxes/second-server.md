One App Server is a single point of failure. In the real world a cloud host can die without warning, and a lone server takes the whole site with it. The [Instance failure](/incidents/instance) incident kills the host under it.

Look at the Board: Users reach one App Server, and it reaches one Database. [Load balancing](/research/load-balancing) is already researched, so a [Load Balancer](/components/lb) is available.

## In the real world

AWS's page on [instance retirement](https://docs.aws.amazon.com/AWSEC2/latest/UserGuide/instance-retirement.html) says an instance is retired when the underlying hardware has an irreparable failure, and an instance store root volume is lost with it. The [Reliability pillar](https://docs.aws.amazon.com/wellarchitected/latest/reliability-pillar/welcome.html) of the Well-Architected Framework starts from the same assumption that components fail.

:::Spoiler
**These pass.**

- Put a Load Balancer between Users and the App Server, and add a second App Server behind it that links to the Database. When a host dies, the Load Balancer skips it and the other copy carries on.
- For the double failure, add a third App Server the same way.

**These fail.**

- One bigger App Server. It passes the first objective, but it still dies with its host, so the failure objective does not pass.
:::
