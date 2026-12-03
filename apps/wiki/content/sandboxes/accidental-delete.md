An operator deletes a table, and every query that needs it fails. The only way back is a backup, and that backup has to exist before the mistake, not after. See [Accidental delete](/incidents/accidental-delete).

Look at the [Database](/components/database)'s backup setting. It starts with none, and the first objective says so.

## In the real world

GitLab's [postmortem of its January 2017 database outage](https://about.gitlab.com/blog/postmortem-of-database-outage-of-january-31/) says the service was down for many hours and that changes made between 17:20 and 00:00 UTC could not be recovered. The point the postmortem makes is that a backup is only worth what a restore can bring back. Google's [data integrity chapter](https://sre.google/sre-book/data-integrity/) of the SRE book treats recovery, not copying, as the thing to test.

:::Spoiler
**These pass.**

- Set a backup on the Database first, either nightly or point-in-time (PITR). When the table goes, press Restore. Queries work again and no customers are lost.

**These fail.**

- Doing nothing. Nothing restores the table by itself.
- Restoring with no backup. It does not bring the table back and customers leave, so the count of Users drops.
- Setting a backup and never restoring it.
:::
