A routing change can withdraw your company from the internet. Every region is fine and none of them is reachable. See [BGP misconfiguration](/incidents/bgp).

Real outages of this kind have taken large sites off the internet for hours, because the fix lived on the same network the change had just cut. Look at the incident banner: nothing on the Board has failed, and the Apdex fell because no request arrives.

## In the real world

Meta's [account of the October 2021 outage](https://engineering.fb.com/2021/10/05/networking-traffic/outage-details/) says a change cut the connections between its data centers and the internet, and that engineers could not reach the data centers through their usual means because those networks were down too. Cloudflare's [explainer on BGP](https://www.cloudflare.com/learning/security/glossary/what-is-bgp/) shows how a network advertises itself to the rest of the internet.

:::Spoiler
**These pass.**

- Roll back the routes from the incident banner. You are reachable again.

**These fail.**

- Doing nothing.
- Bigger App Servers. They are not the problem.
:::
