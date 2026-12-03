A DDoS floods the edge with traffic far beyond what the site serves. The defence is to stop it before it reaches the App Servers, with a [WAF](/components/waf) that can drop or challenge the flood. See [DDoS](/incidents/ddos).

Look at the WAF: its capacity and its paranoia level. The attack arrives at 50× normal traffic, and returns when the customers have doubled.

## In the real world

GitHub's [report on its February 2018 DDoS](https://github.blog/news-insights/company-news/ddos-incident-report/) says the site was unavailable from 17:21 to 17:26 UTC and intermittently unavailable until 17:30, with no loss of data confidentiality or integrity. Cloudflare's [explainer on DDoS attacks](https://www.cloudflare.com/learning/ddos/what-is-a-ddos-attack/) covers the kinds of floods and why capacity alone rarely absorbs them.

:::Spoiler
**These pass.**

- Turn on Under attack mode on the WAF when the attack starts, even after a slow reaction. Resize the WAF one step for the second attack, since there is twice the traffic.
- Or resize the WAF and raise its paranoia to 3 while Under attack mode is on.

**These fail.**

- Doing nothing.
- A bigger WAF, or a stricter paranoia level of 3 or 4, with Under attack mode left off.
- Under attack mode alone. It beats the first attack, but not the larger second one.
:::
