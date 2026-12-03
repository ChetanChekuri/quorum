A cloud zone is a data centre, and a whole zone can go dark. If everything runs in one zone, one failure takes the site down, no matter how many copies it has. Read [Zone outage](/incidents/zone) for the real cases.

Look at the zone label on each Node. Everything starts in zone a, and [Multiple zones](/research/multi-az) is researched.

## In the real world

AWS's [summary of the October 2012 event in US-East](https://aws.amazon.com/message/680342/) describes how a failure in storage servers led to a surge of recovery activity that made the root cause hard to find. The [Reliability pillar](https://docs.aws.amazon.com/wellarchitected/latest/reliability-pillar/welcome.html) of the Well-Architected Framework covers spreading workloads over several Availability Zones.

:::Spoiler
**These pass.**

- Move the second App Server to zone b and give the Database a Standby. When zone a goes down, the other App Server keeps serving and the Standby takes over the Database.

**These fail.**

- Doing nothing: the zone takes every Node with it.
- A third App Server in the same zone. It dies with the rest.
- A third App Server plus the zone and Standby fix. It survives the outage, but the last objective caps Burn at a level the extra server breaks.
:::
