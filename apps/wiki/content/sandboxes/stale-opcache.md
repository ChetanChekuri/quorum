PHP's OPcache can run with timestamp validation off, which is fast but means it keeps serving old compiled code until something resets it. A deploy that skips the reset leaves some servers running old code against a new schema. See [Stale OPcache](/incidents/stale-opcache).

Look at which App Server shows the errors. The incident names one of the two.

## In the real world

The PHP manual's [OPcache configuration](https://www.php.net/manual/en/opcache.configuration.php) describes `opcache.validate_timestamps`, which when off means PHP does not check whether a file changed. Tideways explains [how to restart OPcache after a deployment](https://tideways.com/profiler/blog/properly-restart-opcache-after-deployment) so that servers do not run old code.

:::Spoiler
**These pass.**

- Restart the App Server that runs the old code. The restart clears the cache and it loads the new code. The Load Balancer keeps the other server up meanwhile.

**These fail.**

- Doing nothing.
- Restarting the other server, which has good code.
- Restarting a lone App Server. With one server, a restart is an outage.
:::
