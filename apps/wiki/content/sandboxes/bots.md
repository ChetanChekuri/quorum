Scrapers can be half of a site's traffic, and every request costs the same to serve whether a person or a script sent it. A [WAF](/components/waf) filters them at the edge before they reach the App Servers. See the [Bot surge](/incidents/bot-surge) incident.

Look at where Users link in: straight to the Load Balancer. The bot share rises on the second objective and returns on the third, with a Burn cap.

## In the real world

OWASP's [catalogue of automated threats](https://owasp.org/www-project-automated-threats-to-web-applications/) names scraping, scalping and other abuse that arrives as ordinary-looking requests. Cloudflare's [explainer on bots](https://www.cloudflare.com/learning/bots/what-is-a-bot/) separates the harmless ones from the harmful and says why a server cannot tell them apart by cost alone.

:::Spoiler
**These pass.**

- Place a WAF between Users and the Load Balancer and set its paranoia to 2.

**These fail.**

- No WAF: the scrapers take the capacity and the second objective never passes.
- A WAF at paranoia 4. The test shows it fails even the first objective, which is the level's false positives turning real users away.
- A third App Server with 24 PHP workers. It absorbs the first wave but stops at the second, which sets a Burn cap.
:::
