When a Realtime Hub restarts, every client reconnects in the same second, and the Hub must accept all of them at once. That wave can knock it over again. See [Reconnect storm](/incidents/reconnect).

Look at the [Realtime Hub](/components/ws) when it restarts: connection attempts come in as one spike.

## In the real world

Slack's [write-up of its 22 February 2022 incident](https://slack.engineering/slacks-incident-on-2-22-22) says a client must boot by fetching channel lists and preferences before Slack is usable, and calls part of the incident a cascading failure. AWS's [timeouts, retries and backoff with jitter](https://aws.amazon.com/builders-library/timeouts-retries-and-backoff-with-jitter/) explains why clients that return at the same instant make recovery harder.

:::Spoiler
**These pass.**

- Turn on Reconnect backoff on the Hub, so clients retry at random times.
- Or press Throttle connects while the wave arrives, so the Hub admits connections at a steady rate.

**These fail.**

- Doing nothing.
- Clustering the Hub. It adds processes, but the wave is still one second wide.
:::
