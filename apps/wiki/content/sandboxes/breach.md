A vulnerability the team did not patch in time gets used. The intruder is inside until you patch the hole and rotate what they might have taken. See [Data breach](/incidents/breach).

Look at the incident banner and the App Servers' outbound traffic. Nothing on the Board's capacity side is wrong.

## In the real world

The Apache Software Foundation [said the Equifax breach](https://news.apache.org/foundation/entry/media-alert-the-apache-software) came from a failure to install patches that had already been published for a Struts flaw. The flaw itself is described in the Struts project's [S2-045 bulletin](https://cwiki.apache.org/confluence/display/WW/S2-045).

:::Spoiler
**These pass.**

- Use Patch and rotate from the incident banner. It closes the hole and changes the credentials, so the intruder is out. A slow reaction still works.

**These fail.**

- Doing nothing.
- Bigger App Servers, or a WAF placed in front. Neither shuts out someone already inside.
:::
