A regular expression with nested repetition can take exponential time on an input that almost matches. A WAF rule like that burns the WAF's CPU on one long request. See [Regex backtracking](/incidents/regex).

Look at the [WAF](/components/waf): its CPU is at 100% while the App Servers behind it are quiet.

## In the real world

Cloudflare's [2 July 2019 post-mortem](https://blog.cloudflare.com/details-of-the-cloudflare-outage-on-july-2-2019/) traces a global outage to a WAF rule whose regular expression used CPU on its edge machines. Stack Exchange's [July 2016 postmortem](https://stackstatus.tumblr.com/post/147710624694/outage-postmortem-july-20-2016) records a 34-minute outage from a malformed post. OWASP's page on [ReDoS](https://owasp.org/www-community/attacks/Regular_expression_Denial_of_Service_-_ReDoS) explains the mechanism.

:::Spoiler
**These pass.**

- Press Disable rule on the incident. It takes the bad rule out, even after a slow reaction.
- Resize the WAF one step. It rides out the burn.
- Lower the WAF's paranoia to 2. That runs fewer rules.

**These fail.**

- Doing nothing.
- Bigger App Servers. The bottleneck is the WAF, not what sits behind it.
:::
