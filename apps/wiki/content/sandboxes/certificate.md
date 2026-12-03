A TLS certificate expires on a date nobody remembers, and every browser then refuses the site. The load is fine and the servers are up, but nobody can connect. See [Certificate expired](/incidents/certificate).

Look at the [Load Balancer](/components/lb): its certificate runs out in a minute.

## In the real world

Let's Encrypt wrote up the [expiry of its DST Root CA X3](https://letsencrypt.org/docs/dst-root-ca-x3-expiration-september-2021/) in September 2021, when older clients stopped trusting certificates that chained to it. Expired certificates have also taken a telecom network offline, as in [Ericsson's 2018 outage for O2 and SoftBank](https://www.theverge.com/2018/12/7/18130323/ericsson-software-certificate-o2-softbank-uk-japan-smartphone-4g-network-outage), and stopped [Microsoft Teams in 2020](https://www.theverge.com/2020/2/3/21120248/microsoft-teams-down-outage-certificate-issue-status).

:::Spoiler
**These pass.**

- Place [Secrets and Certificates](/components/pki). It renews the certificate before it runs out, so there is no outage.
- Or press Renew once the certificate has expired. It works, but only after the outage, and the objective then needs a full hold.

**These fail.**

- Doing nothing.
- Bigger App Servers or a bigger Load Balancer. The refusal is about trust, not capacity.
:::
