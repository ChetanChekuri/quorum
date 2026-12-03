Attackers replay a leaked password list against your login page. Every attempt costs a slow hash on an App Server, so 20× the logins can saturate the CPU. See [Credential stuffing](/incidents/stuffing).

Look at the CPU on the App Servers when logins surge: it is hashing, not page rendering.

## In the real world

OWASP's page on [credential stuffing](https://owasp.org/www-community/attacks/Credential_stuffing) describes replaying username and password pairs from earlier breaches against another site's login. 23andMe's [account of its 2023 incident](https://blog.23andme.com/articles/addressing-data-security-concerns) says a threat actor reached individual accounts this way, because the same passwords were reused on other, already compromised sites.

:::Spoiler
**These pass.**

- Put a [WAF](/components/waf) in front of the Load Balancer at paranoia 2, so bots are filtered before they reach a hash.
- Or link both App Servers to an [Auth Provider](/components/auth), which takes the hashing off them.

**These fail.**

- Doing nothing.
- Making both App Servers two sizes bigger. It copes with the load but breaks the Burn cap on the last objective.
:::
