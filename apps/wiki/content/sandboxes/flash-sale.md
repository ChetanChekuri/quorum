A flash sale sends 20× the checkouts for a few minutes. Unlike a CDN-friendly spike, every checkout is a write that reaches the servers, so the App Servers themselves have to grow and shrink with the sale. See [Flash sale](/incidents/flash-sale).

Look at both [App Server](/components/server)s as the sale starts. The last objective returns to normal traffic with a Burn cap.

## In the real world

CNBC's report on [Amazon's Prime Day 2018 internal documents](https://www.cnbc.com/2018/07/19/amazon-internal-documents-what-caused-prime-day-crash-company-scramble.html) says the root cause may have involved a failure in auto-scaling, which adjusts server capacity as traffic changes. AWS documents [scheduled scaling](https://docs.aws.amazon.com/autoscaling/ec2/userguide/ec2-auto-scaling-scheduled-scaling.html) for events that start at a known time.

:::Spoiler
**These pass.**

- Place an [Autoscaler](/components/autoscaler) on each App Server with min copies at 1, or at 3 for the sale and back to 1 after.

**These fail.**

- Doing nothing.
- Autoscalers with min copies left at 3. They cover the sale, then break the Burn cap.
- Bigger fixed App Servers. They cover the sale, then break the Burn cap.
:::
