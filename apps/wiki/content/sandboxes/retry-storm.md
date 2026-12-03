When a dependency slows, callers that retry immediately multiply the load on it, and the slowdown turns into an outage that outlasts its cause. See [Retry storm](/incidents/retry-storm).

Look at the policy on the Links from the App Servers to the Database: retries are immediate. A 20-second slowdown is enough to start the spiral.

## In the real world

Facebook's [account of its September 2010 outage](https://engineering.fb.com/2010/09/23/uncategorized/more-details-on-today-s-outage) describes a feedback loop in which client errors caused more queries to the databases, so they could not recover and the site had to be turned off. Google's [chapter on cascading failures](https://sre.google/sre-book/addressing-cascading-failures/) and AWS's [guide to retries and backoff](https://aws.amazon.com/builders-library/timeouts-retries-and-backoff-with-jitter/) explain how it starts.

:::Spoiler
**These pass.**

- Set the retries on both App Server to Database Links to backoff, so the retries spread out.
- Or turn on the circuit breaker on both Links, so callers stop calling a dependency that is failing.

**These fail.**

- Doing nothing.
- Making the Database two sizes bigger. It stops the storm but breaks the Burn cap on the last objective.
:::
