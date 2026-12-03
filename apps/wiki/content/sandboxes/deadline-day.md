Some businesses have a day when everyone shows up at once: a tax deadline, a registration cutoff. The load is 3× for a short time, and then it is gone. Capacity sized for the peak wastes money on every other day. See [Deadline day](/incidents/deadline-day).

Look at the [App Server](/components/server): it is fine in the quiet, and saturated when the deadline lands.

## In the real world

The ABC's [timeline of Australia's 2016 census night](https://www.abc.net.au/news/2016-08-10/census-night-how-the-shambles-unfolded/7712964), as the government described it, starts with a traffic surge that caused an outage on the day everyone was told to file. AWS documents [scheduled scaling](https://docs.aws.amazon.com/autoscaling/ec2/userguide/ec2-auto-scaling-scheduled-scaling.html) for load that arrives at a known date.

:::Spoiler
**These pass.**

- Place an [Autoscaler](/components/autoscaler), link the App Server to it, and keep min copies at 1. It adds copies for the surge and removes them after.
- Or set min copies to 2 for the day and back to 1 afterwards.

**These fail.**

- Doing nothing.
- A bigger fixed App Server. It takes the surge, but the last objective caps Burn.
- An Autoscaler with min copies left at 2. It also takes the surge, and then breaks the Burn cap.
:::
