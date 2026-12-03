A payment times out and the caller retries, but the first charge may have gone through, so the customer pays twice. See [Double charge](/incidents/double-charge).

Look at the policy on the App Server to Payment Provider Links: a short timeout and retries.

## In the real world

Stripe's engineering post on [idempotency](https://stripe.com/blog/idempotency) explains why a client that times out cannot tell whether a charge happened, and its API reference on [idempotent requests](https://docs.stripe.com/api/idempotent_requests) shows the key it expects on retries. AWS's [guide to timeouts, retries and backoff](https://aws.amazon.com/builders-library/timeouts-retries-and-backoff-with-jitter/) covers why retries are only safe on operations that tolerate repetition.

:::Spoiler
**These pass.**

- Set retries to none on both Links. A timed-out charge is not sent twice.
- Or give the Links a 30-second timeout, so a slow charge finishes before the caller gives up.

**These fail.**

- Doing nothing.
- A 5-second timeout. It cuts off charges that would have succeeded, and they are retried.
- Backoff retries. They are still retries.
- Bigger App Servers.
:::
