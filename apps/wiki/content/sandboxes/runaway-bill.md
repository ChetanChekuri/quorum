An Autoscaler grows to its ceiling when it sees load, and when the load is not real, it pays for servers that serve nothing. A ceiling and an alarm on spend keep that bill bounded. See [Runaway bill](/incidents/runaway-bill).

Look at the [Autoscaler](/components/autoscaler)'s max copies and at Burn, which rises with no extra revenue.

## In the real world

AWS documents the [capacity limits of an Auto Scaling group](https://docs.aws.amazon.com/autoscaling/ec2/userguide/asg-capacity-limits.html), which set how far it can grow, and [AWS Budgets](https://docs.aws.amazon.com/cost-management/latest/userguide/budgets-managing-costs.html), which can alert on spend. They are the settings a team checks after an autoscaler has grown for traffic that was not real.

:::Spoiler
**These pass.**

- Lower the Autoscaler's max copies to 4.
- Or unlink the Autoscaler from the App Server.

**These fail.**

- Doing nothing.
- A ceiling of 8. It is too high for the Burn cap.
:::
