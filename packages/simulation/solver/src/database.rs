use crate::catalog::*;
use crate::model::{
    ram_of, topology, vcpu_of, wait_for, Cause, CostLine, GameCtx, Gauge, Incident, Limit, Lines,
    Model, Node, Rates, Receipt, Resources, WorkUnit, BURSTABLE_FAMILY, MIN_UTILIZATION,
    MS_PER_SECOND, NO_CAPACITY_UTILIZATION,
};

const MB_PER_GB: f64 = 1024.0;
#[inline]
fn scan_eviction(scan_work: f64, cores: f64) -> f64 {
    if cores > 0.0 {
        (2.0 * scan_work / (cores * 1000.0)).min(1.0)
    } else {
        1.0
    }
}
#[inline]
pub fn index_write_factor(game: &GameCtx) -> f64 {
    1.0 + INDEX_WRITE_COST * game.service_indexes
}
#[derive(Clone, Copy)]
pub struct Sharding {
    pub shards: f64,
    pub hot: f64,
    pub cross: f64,
    pub scatter: f64,
    pub scatter_ms: f64,
    pub far_ms: f64,
}
pub fn sharding_of(node: &Node) -> Sharding {
    let shards = if node.shards.floor() > 1.0 {
        node.shards.floor()
    } else {
        1.0
    };
    let key = node.shard_key.min(3);
    let cross = if shards > 1.0 {
        SHARD_CROSS[key] * (1.0 - 1.0 / shards)
    } else {
        0.0
    };
    Sharding {
        shards,
        hot: if shards > 1.0 {
            SHARD_HOT[key] + (1.0 - SHARD_HOT[key]) / shards
        } else {
            1.0
        },
        cross,
        scatter: 1.0 + SCATTER_CPU * (shards - 1.0),
        scatter_ms: SCATTER_MS * (shards - 1.0),
        far_ms: if shards > 1.0 {
            SHARD_FAR_MS[key] * (1.0 - 1.0 / shards)
        } else {
            0.0
        },
    }
}
#[derive(Clone, Copy)]
pub struct DbCpu {
    pub engine: usize,
    pub warmth: f64,

    pub scan: f64,
    pub scans: f64,
    pub retention: usize,
    pub view: f64,
    pub report: f64,
    pub scatter: f64,
    pub evicted: f64,
    pub shard: f64,
    pub bloat: f64,
    pub denormalized: bool,
    pub multi_leader: bool,
    pub disk: bool,
    pub read_cpu: f64,
    pub write_cpu: f64,
    pub search_cpu: f64,
    pub put_cpu: f64,
    pub tx_cpu: f64,
    pub get_cpu: f64,
    pub scan_cpu: f64,
}
pub fn db_cpu(
    game: &GameCtx,
    node: &Node,
    arriving: &Rates,
    cores: f64,
    scatter: f64,
    disk: bool,
    database_count: f64,
) -> DbCpu {
    let engine = node.db_engine.min(1);
    let group_users = node.users_in_group;
    let topology = node.topology;
    let incident = game.incident;
    let report = if incident == Some(Incident::ReportDb) {
        REPORT_SURGE
    } else {
        1.0
    };
    let warmth = 0.5 + 0.5 * node.warm_share;
    let scan = if incident == Some(Incident::SlowQuery) {
        group_users * ROWS_PER_USER * UNINDEXED_MS_PER_ROW
    } else {
        0.0
    };
    let scans = arriving[NR + backend::Q_SCAN];
    let retention = node.keep.min(2);
    let view = if node.materialized && game.has(research::PRECOMPUTE) {
        MATERIALIZED_SCAN
    } else {
        1.0
    };
    let scan_cpu = (QUERY_CPU_BY_BACKEND[backend::Q_SCAN]
        * DB_SCAN[engine]
        * scatter
        * report
        * RETENTION_REBUILD[retention]
        * view)
        / warmth;
    let evicted = if scans > 0.0 {
        scan_eviction(scans * scan_cpu, cores)
    } else {
        0.0
    };
    let shard = if incident == Some(Incident::HotShard) && game.incident_node == node.id {
        HOT_SHARD_CPU
    } else {
        1.0
    };
    let bloat = if incident == Some(Incident::TableBloat) && game.incident_node == node.id {
        BLOAT_CPU
    } else {
        1.0
    };
    let denormalized = game.has(research::DENORMALIZATION);
    let read_cpu = (if evicted > 0.0 {
        ((QUERY_CPU_BY_BACKEND[backend::Q_READ] + scan)
            * if disk { 1.5 } else { 1.0 + 0.5 * evicted })
            / warmth
    } else {
        ((QUERY_CPU_BY_BACKEND[backend::Q_READ] + scan) * if disk { 1.5 } else { 1.0 }) / warmth
    }) * shard
        * bloat
        * if denormalized { DENORMALIZED_READ } else { 1.0 }
        * DB_READ[engine];
    let multi_leader = topology == topology::MULTI && database_count > 1.0;
    let write_cpu = ((QUERY_CPU_BY_BACKEND[backend::Q_WRITE] * game.query[backend::Q_WRITE])
        / warmth)
        * (1.0 + 0.5 * evicted)
        * shard
        * bloat
        * index_write_factor(game)
        * if denormalized {
            DENORMALIZED_WRITE
        } else {
            1.0
        }
        * DB_WRITE[engine]
        * if multi_leader { MULTI_WRITE_CPU } else { 1.0 };
    let search_cpu = (QUERY_CPU_BY_BACKEND[backend::Q_SEARCH]
        * game.query[backend::Q_SEARCH]
        * DB_SEARCH_COST[engine]
        * scatter)
        / warmth;
    let put_cpu = QUERY_CPU_BY_BACKEND[backend::BLOB_PUT] / warmth;
    let tx_cpu = (QUERY_CPU_BY_BACKEND[backend::Q_TX]
        * DB_WRITE[engine]
        * if multi_leader { MULTI_WRITE_CPU } else { 1.0 })
        / warmth;
    let get_cpu = QUERY_CPU_BY_BACKEND[backend::BLOB_GET] / warmth;
    DbCpu {
        engine,
        warmth,
        scan,
        scans,
        retention,
        view,
        report,
        scatter,
        evicted,
        shard,
        bloat,
        denormalized,
        multi_leader,
        disk,
        read_cpu,
        write_cpu,
        search_cpu,
        put_cpu,
        tx_cpu,
        get_cpu,
        scan_cpu,
    }
}
#[derive(Clone, Copy)]
pub struct DbShards {
    pub shards: f64,
    pub cross: f64,
    pub scatter: f64,
    pub hot: f64,
}
pub fn db_shards(node: &Node, logical: &Sharding, database_count: f64) -> DbShards {
    let shards = logical.shards
        * if node.topology == topology::SHARDED && node.type_code == component::DATABASE {
            database_count
        } else {
            1.0
        };
    let key = node.shard_key.min(3);
    DbShards {
        shards,
        cross: if shards > 1.0 {
            SHARD_CROSS[key] * (1.0 - 1.0 / shards)
        } else {
            0.0
        },
        scatter: 1.0 + SCATTER_CPU * (shards - 1.0),
        hot: if shards > 1.0 {
            SHARD_HOT[key] + (1.0 - SHARD_HOT[key]) / shards
        } else {
            1.0
        },
    }
}
#[inline]
pub fn database_count(node: &Node) -> f64 {
    if node.type_code == component::DATABASE {
        node.databases_in_group
    } else {
        1.0
    }
}
pub fn database_receipt(
    game: &GameCtx,
    node: &Node,
    model: &Model,
    arriving: &Rates,
    kind: usize,
) -> Option<Receipt> {
    let count = database_count(node);
    let DbShards { scatter, hot, .. } = db_shards(node, &sharding_of(node), count);
    let cores = model.resources.cpu_cores.map_or(0.0, |gauge| gauge.total);
    let cost = db_cpu(game, node, arriving, cores, scatter, model.disk, count);
    let engine = cost.engine;
    let cold = (Cause::Warmup, 1.0 / cost.warmth);
    let shard = [(Cause::HotShard, cost.shard), (Cause::Bloat, cost.bloat)];
    let multi = cost
        .multi_leader
        .then_some((Cause::MultiLeader, MULTI_WRITE_CPU));
    let backend = kind.checked_sub(NR)?;
    let (factors, total, added): (Vec<(Cause, f64)>, f64, f64) = match backend {
        backend::Q_READ => (
            [
                if cost.disk {
                    (Cause::Disk, 1.5)
                } else {
                    (Cause::Eviction, 1.0 + 0.5 * cost.evicted)
                },
                (Cause::Engine, DB_READ[engine]),
                cold,
            ]
            .into_iter()
            .chain(shard)
            .chain([(
                Cause::Denormalization,
                if cost.denormalized {
                    DENORMALIZED_READ
                } else {
                    1.0
                },
            )])
            .collect(),
            cost.read_cpu,
            cost.scan,
        ),
        backend::Q_WRITE => (
            [
                (Cause::Features, game.query[backend::Q_WRITE]),
                (Cause::Engine, DB_WRITE[engine]),
            ]
            .into_iter()
            .chain(multi)
            .chain([
                cold,
                (Cause::Eviction, 1.0 + 0.5 * cost.evicted),
                (Cause::Indexes, index_write_factor(game)),
                (
                    Cause::Denormalization,
                    if cost.denormalized {
                        DENORMALIZED_WRITE
                    } else {
                        1.0
                    },
                ),
            ])
            .chain(shard)
            .chain([(Cause::BusiestShard, hot)])
            .collect(),
            cost.write_cpu * hot,
            0.0,
        ),
        backend::Q_SEARCH => (
            vec![
                (Cause::Features, game.query[backend::Q_SEARCH]),
                (Cause::Engine, DB_SEARCH_COST[engine]),
                (Cause::Scatter, cost.scatter),
                cold,
            ],
            cost.search_cpu,
            0.0,
        ),
        backend::BLOB_PUT => (
            vec![cold, (Cause::BusiestShard, hot)],
            cost.put_cpu * hot,
            0.0,
        ),
        backend::Q_TX => (
            [(Cause::Engine, DB_WRITE[engine])]
                .into_iter()
                .chain(multi)
                .chain([cold])
                .collect(),
            cost.tx_cpu,
            0.0,
        ),
        backend::BLOB_GET => (vec![cold], cost.get_cpu, 0.0),
        backend::Q_SCAN => (
            vec![
                (Cause::Scatter, cost.scatter),
                (Cause::Report, cost.report),
                (Cause::Retention, RETENTION_REBUILD[cost.retention]),
                (Cause::View, cost.view),
                (Cause::Engine, DB_SCAN[engine]),
                cold,
            ],
            cost.scan_cpu,
            0.0,
        ),
        _ => return None,
    };
    let mut lines: Vec<CostLine> = Vec::new();
    lines.plus(Cause::SlowQuery, added);
    for (cause, value) in factors {
        lines.times(cause, value);
    }
    Some(Receipt {
        base: QUERY_CPU_BY_BACKEND[backend],
        lines,
        total,
    })
}
pub fn database_model(
    game: &GameCtx,
    node: &Node,
    arriving: &Rates,
    boost: f64,
    connections: f64,
) -> Model {
    let engine = node.db_engine.min(1);
    let vcpu = vcpu_of(node.size) * boost;
    let ram = ram_of(node.size, node.family) * boost;
    let connection_ram = (connections * DB_CONNECTION_MB[engine]) / MB_PER_GB;

    let group_users = node.users_in_group;
    let topology = node.topology;
    let database_count = database_count(node);
    let shard_share = if topology == topology::SHARDED && database_count > 1.0 {
        1.0 / database_count
    } else {
        1.0
    };
    let working_set = (LOCAL_DB_RAM + group_users * LOCAL_DB_RAM_PER_USER)
        * shard_share
        * RETENTION_HOT_SET[node.keep.min(2)];
    let footprint = working_set + connection_ram;
    let disk = footprint > ram - OS_RAM;
    let logical = sharding_of(node);
    let DbShards {
        shards,
        cross,
        scatter,
        hot,
    } = db_shards(node, &logical, database_count);
    let far_ms = if shards > 1.0 {
        SHARD_FAR_MS[node.shard_key.min(3)] * (1.0 - 1.0 / shards)
    } else {
        0.0
    };
    let iops = STORAGE_IOPS[node.iops.min(1)] * shards * node.iops_factor;
    let throttled = node.family == BURSTABLE_FAMILY && node.credits < 1.0;
    let incident = game.incident;
    let slowed = incident == Some(Incident::RetryStorm)
        && game.incident_node == node.id
        && game.time - game.incident_started_at_seconds < STORM_TRIGGER;
    let cores = (if throttled {
        BURST_BASELINE * vcpu
    } else {
        vcpu
    }) * if slowed { STORM_SLOWDOWN } else { 1.0 };
    let per_request = cores.min(1.0);
    let cost = db_cpu(game, node, arriving, cores, scatter, disk, database_count);
    let DbCpu {
        retention,
        scans,
        evicted,
        read_cpu,
        write_cpu,
        search_cpu,
        put_cpu,
        tx_cpu,
        get_cpu,
        scan_cpu,
        ..
    } = cost;

    let reads = arriving[NR + backend::Q_READ];
    let writes = arriving[NR + backend::Q_WRITE];
    let searches = arriving[NR + backend::Q_SEARCH];
    let puts = arriving[NR + backend::BLOB_PUT];
    let txs = arriving[NR + backend::Q_TX];
    let gets = arriving[NR + backend::BLOB_GET];
    let mut rate = reads + writes + searches + puts;
    let mut work =
        reads * read_cpu + (writes * write_cpu + puts * put_cpu) * hot + searches * search_cpu;
    if txs > 0.0 || gets > 0.0 {
        rate += txs + gets;
        work += txs * tx_cpu + gets * get_cpu;
    }
    if scans > 0.0 {
        rate += scans;
        work += scans * scan_cpu;
    }

    let cdc_ops = if node.cdc_mirrored { writes + txs } else { 0.0 };
    let disk_ops = (writes + puts) * IO_PER_WRITE
        + txs * IO_PER_TX
        + gets
        + scans * IO_PER_SCAN
        + if disk { reads * IO_PER_SPILLED_READ } else { 0.0 }
        + cdc_ops;
    let io_utilization = if iops > 0.0 { disk_ops / iops } else { 0.0 };
    let io_wait = wait_for(disk_ms(node.iops), io_utilization.min(0.98), 1.0);
    let cpu_utilization = if cores > 0.0 {
        work / (cores * 1000.0)
    } else if rate > 0.0 {
        NO_CAPACITY_UTILIZATION
    } else {
        0.0
    };
    let utilization = cpu_utilization.max(io_utilization);
    let capacity = if rate > 0.0 {
        rate / utilization.max(MIN_UTILIZATION)
    } else {
        0.0
    };
    let backlog = if node.depth > 0.0 && capacity > 0.0 {
        (node.depth / capacity) * 1000.0
    } else {
        0.0
    };
    let wait = if rate > 0.0 {
        wait_for(work / rate / per_request, utilization, cores) + backlog
    } else {
        backlog
    };
    let share = if utilization > 1.0 {
        1.0 / utilization
    } else {
        1.0
    };
    let used = (work * share).min(cores * 1000.0) / 1000.0;
    let on_disk = io_utilization > 0.0 && io_utilization >= cpu_utilization;
    let distributed = 1.0 + 2.0 * cross;
    let sync_ms = node.sync_wait;
    let tx_service_fixed = 2.5 * distributed + sync_ms + far_ms;
    let tx_service_variable = (tx_cpu / per_request + wait + io_wait) * distributed;

    let mut service_fixed = [0.0f64; NK];
    let mut service_variable = [0.0f64; NK];

    let mut service_mask = 0u64;
    let mut put = |backend: usize, fixed: f64, variable: f64, mask: &mut u64| {
        let kind = NR + backend;
        *mask |= 1u64 << kind;
        service_fixed[kind] = fixed;
        service_variable[kind] = variable;
    };
    put(
        backend::Q_READ,
        2.5 + far_ms
            + if disk {
                8.0
            } else if evicted > 0.0 {
                8.0 * evicted
            } else {
                0.0
            },
        read_cpu / per_request + wait + if disk { io_wait } else { 0.0 },
        &mut service_mask,
    );
    put(
        backend::Q_WRITE,
        2.5 + sync_ms + far_ms,
        write_cpu / per_request + wait + io_wait,
        &mut service_mask,
    );
    put(
        backend::Q_SEARCH,
        2.5 + logical.scatter_ms,
        search_cpu / per_request + wait,
        &mut service_mask,
    );
    put(
        backend::BLOB_PUT,
        2.5,
        put_cpu / per_request + wait + io_wait,
        &mut service_mask,
    );
    put(
        backend::Q_TX,
        tx_service_fixed,
        tx_service_variable,
        &mut service_mask,
    );
    put(
        backend::BLOB_GET,
        2.5 + 8.0,
        get_cpu / per_request + wait + io_wait,
        &mut service_mask,
    );
    put(
        backend::Q_SCAN,
        2.5 + 8.0 + RETENTION_SCAN_MS[retention] + logical.scatter_ms,
        scan_cpu / per_request + wait + io_wait,
        &mut service_mask,
    );

    let mut work = [0.0f64; NK];
    if on_disk {
        work = [1.0; NK];
        work[NR + backend::Q_SEARCH] = 0.0;
        if !disk {
            work[NR + backend::Q_READ] = 0.0;
        }
    } else {
        for (backend, total) in [
            (backend::Q_READ, read_cpu),
            (backend::Q_WRITE, write_cpu * hot),
            (backend::Q_SEARCH, search_cpu),
            (backend::BLOB_PUT, put_cpu * hot),
            (backend::Q_TX, tx_cpu),
            (backend::BLOB_GET, get_cpu),
            (backend::Q_SCAN, scan_cpu),
        ] {
            work[NR + backend] = total;
        }
    }
    Model {
        utilization,
        share,
        capacity,
        limit: if utilization <= 0.0 {
            Limit::None
        } else if throttled {
            Limit::Credits
        } else if disk || io_utilization >= cpu_utilization {
            Limit::Disk
        } else {
            Limit::Cpu
        },
        service_fixed,
        service_variable,
        service_mask,
        tail_p: 0.0,
        tail_ms: 0.0,
        processes: 0.0,
        inflight: 0.0,
        shares: [0.0; NR],
        shares_mask: 0,
        efficiency: 1.0,
        collecting: 1.0,
        work_unit: Some(if on_disk {
            WorkUnit::Disk
        } else {
            WorkUnit::Cpu
        }),
        work,
        resources: Resources {
            cpu_cores: Some(Gauge { used, total: cores }),
            ram_gb: Some(Gauge {
                used: (footprint + OS_RAM).min(ram),
                total: ram,
            }),
            credits: (node.family == BURSTABLE_FAMILY)
                .then_some((node.credits, BURST_BASELINE * vcpu - used)),
            ..Resources::default()
        },
        throttled,
        swapping: false,
        disk,
    }
}
#[inline]
fn disk_ms(iops: usize) -> f64 {
    let volume_iops = STORAGE_IOPS[iops.min(1)];
    MS_PER_SECOND / volume_iops
}
