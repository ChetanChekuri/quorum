An analyst's quarter-end report scans every table, and if it runs on the primary Database it competes with checkouts. See [Report kills the database](/incidents/report-db). Real teams run reports on a warehouse, fed from the primary.

Look at the Database's load when the report starts, and which Node serves the `report` requests.

## In the real world

PostgreSQL's [hot standby documentation](https://www.postgresql.org/docs/current/hot-standby.html) describes running read-only queries on a replica, which is how teams keep long reports off the primary. The [high availability chapter](https://www.postgresql.org/docs/current/high-availability.html) lists the other ways to copy a database to a second server and what each one allows readers to see.

:::Spoiler
**These pass.**

- Place a [Data Warehouse](/components/warehouse) and link both App Servers to it, so reports no longer touch the primary.

**These fail.**

- Doing nothing.
- A Database three sizes bigger. It absorbs the report, but the last objective's Burn cap is out of reach.
:::
