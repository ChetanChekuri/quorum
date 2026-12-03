A [Payment Provider](/components/psp) is a managed service, so when it goes down you cannot fix it. The fix is a second provider to switch to. See [Payment provider outage](/incidents/psp-outage).

Look at the [Payment Provider](/components/psp)'s Provider setting: the Design has a second one available, and switching costs Cash, which the Sandbox gives you. Every checkout fails until traffic reaches a provider that is up.

## In the real world

Square's [analysis of a Square and Cash App outage](https://developer.squareup.com/blog/an-analysis-of-the-square-and-cash-app-outage) says the root cause was a certificate validation problem that stopped its payment systems from talking to their databases. Stripe's [guide to payment failover](https://stripe.com/resources/more/payment-failover) covers why businesses keep a second route for payments.

:::Spoiler
**These pass.**

- Switch the provider to the second one, either when the outage starts or ahead of time.

**These fail.**

- Doing nothing.
- Making the Payment Provider bigger. Its size does not matter when it is down.
:::
