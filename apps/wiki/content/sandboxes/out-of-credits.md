A burstable VM such as an AWS t3 earns CPU credits while it idles and spends them under load. When the balance hits zero, the provider throttles it to a baseline, so a blog that was fine for months slows to a crawl on the day it gets attention. The cheap box has a cliff.

Open the [App Server](/components/server)'s card and watch its credit balance fall. Apdex follows it down. Three objectives follow: survive the drain, survive a 4× newsletter, then get the bill back down.

## In the real world

AWS's [concepts for burstable performance instances](https://docs.aws.amazon.com/AWSEC2/latest/UserGuide/burstable-credits-baseline-concepts.html) explain CPU credits and the baseline an instance falls back to when they run out. Its page on [unlimited mode](https://docs.aws.amazon.com/AWSEC2/latest/UserGuide/burstable-performance-instances-unlimited-mode.html) shows the other trade: no throttling, but a charge for surplus credits.

:::Spoiler
**These pass.**

- Change the App Server's family from Burstable to General, so no credit balance runs out.
- Resize it up for the newsletter, because 4× traffic needs more than the General baseline.
- Once the rush is over, set the family back to Burstable and resize down one step. The last objective caps Burn.

**These fail.**

- Doing nothing: the credits run out and the first objective never passes.
- Only resizing the Burstable server. It gets through the first objective, then stalls on the newsletter.
:::
