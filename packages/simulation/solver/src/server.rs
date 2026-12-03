use crate::catalog::*;
use crate::dist::combine_tail;
use crate::extra::*;
use crate::model::{
    bit_set, network_of, ram_of, vcpu_of, wait_for, Cause, CostLine, GameCtx, Gauge, Incident,
    Limit, Lines, Model, Node, Rates, Receipt, Resources, ServerCtx, ServerFlags, WorkUnit,
    ARM_FAMILY, BURSTABLE_FAMILY, KB_PER_GB, MIN_UTILIZATION, MS_PER_SECOND,
    NO_CAPACITY_UTILIZATION,
};
use crate::pass::{Calls, Code};

const SHED_BISECTION_STEPS: usize = 16;
const BITS_PER_BYTE: f64 = 8.0;
struct VariantMemory {
    factor: f64,
    extra_mb: f64,
}
struct Collector {
    present: bool,
    memory_factor: f64,
    pause_ms: f64,
    cpu: f64,
    tuning: f64,
}
#[inline]
pub fn payload_of(node: &Node, kind: usize, offloaded: bool) -> f64 {
    let base = if offloaded && PROFILE_OFFLOAD[kind] > 0.0 {
        PROFILE_ASYNC_KB[kind]
    } else {
        PROFILE_PAYLOAD_KB[kind]
    };
    base * if node.compress && PROFILE_COMPRESSIBLE[kind] {
        GZIP_RATIO
    } else {
        1.0
    }
}
#[inline]
pub fn transfer_ms(node: &Node, kind: usize, offloaded: bool) -> f64 {
    let payload = payload_of(node, kind, offloaded);
    let streamed = if PROFILE_STREAM[kind] {
        payload.min(STREAM_KB)
    } else {
        payload
    };
    (streamed * BITS_PER_BYTE) / USER_MBPS + (PROFILE_IN_KB[kind] * BITS_PER_BYTE) / USER_UP_MBPS
}
#[inline]
fn hashes_on_pool(game: &GameCtx, node: &Node, kind: usize, flags: &ServerFlags) -> bool {
    RUNTIME_LANGUAGE[node.runtime] == language::NODE
        && game.has(research::LIBUV_POOL)
        && crate::pass::as_login(game, kind)
        && !flags.delegated
        && !flags.worker
}
#[inline]
pub fn cpu_base(
    game: &GameCtx,
    node: &Node,
    kind: usize,
    calls: &Calls,
    flags: &ServerFlags,
) -> f64 {
    cpu_base_with(game, node, kind, calls, flags, &mut ()).1
}
pub fn cpu_base_with(
    game: &GameCtx,
    node: &Node,
    kind: usize,
    calls: &Calls,
    flags: &ServerFlags,
    lines: &mut dyn Lines,
) -> (f64, f64) {
    let parts = speed_parts(game, node);
    let speed = parts.iter().fold(1.0, |speed, (_, part)| speed * part);
    let overhead = overhead_of(node, kind);

    let profile = crate::pass::profile_of(game, kind);
    let login = crate::pass::as_login(game, kind);
    let variant = kind_speed_of(game, node, kind);
    let delegated_login = login && flags.delegated && !flags.worker;

    let slowed = |lines: &mut dyn Lines| {
        lines.times(Cause::Framework, overhead);
        for (cause, part) in parts {
            lines.times(cause, 1.0 / part);
        }
    };
    let base = if delegated_login {
        LOGIN_DELEGATED_CPU
    } else {
        PROFILE_CPU[profile]
    };

    let mut cpu;
    if delegated_login {
        cpu = (LOGIN_DELEGATED_CPU * overhead) / speed;
        slowed(lines);
    } else if PROFILE_NATIVE[profile] {
        cpu = PROFILE_CPU[profile] * if login { flags.hashing } else { 1.0 };
        lines.times(Cause::Hashing, if login { flags.hashing } else { 1.0 });
    } else {
        cpu = (PROFILE_CPU[profile] * overhead) / speed;
        slowed(lines);
    }

    cpu /= variant;
    lines.times(Cause::Jit, 1.0 / variant);
    let mut made = 0.0;
    for &count in calls {
        made += count;
    }
    let serial = made
        * SERIALIZE_MS
        * if game.has(research::BINARY_RPC) {
            0.5
        } else {
            1.0
        };
    let auth =
        if AUTHENTICATED_KINDS_MASK[kind] == 1 && !game.edge_auth && !(login && flags.delegated) {
            AUTH_CHECK_MS
        } else {
            0.0
        };
    if flags.worker {
        lines.plus(Cause::Serialization, serial);
        lines.times(Cause::Async, PROFILE_OFFLOAD[profile]);
        lines.times(Cause::Sampling, 1.0 + flags.sampling);
        return (
            base,
            (cpu + serial) * PROFILE_OFFLOAD[profile] * (1.0 + flags.sampling),
        );
    }
    if flags.offloaded {
        cpu *= 1.0 - PROFILE_OFFLOAD[profile];
        lines.times(Cause::Async, 1.0 - PROFILE_OFFLOAD[profile]);
    }
    if node.compress && PROFILE_COMPRESSIBLE[profile] {
        cpu *= GZIP_CPU;
        lines.times(Cause::Compression, GZIP_CPU);
    }
    if flags.local {
        let mut queries = 0.0;
        for (&count, &each) in calls.iter().zip(&QUERY_CPU_BY_BACKEND) {
            if count != 0.0 && each >= 0.0 {
                queries += count * each;
            }
        }
        cpu += queries * LOCAL_DB_CONTENTION;
        lines.plus(Cause::LocalDb, queries * LOCAL_DB_CONTENTION);
    }
    lines.plus(Cause::Serialization, serial);
    lines.plus(Cause::Auth, auth);
    lines.times(Cause::Sampling, 1.0 + flags.sampling);
    (base, (cpu + serial + auth) * (1.0 + flags.sampling))
}
fn speed_parts(game: &GameCtx, node: &Node) -> [(Cause, f64); 7] {
    let runtime = node.runtime;
    let language = RUNTIME_LANGUAGE[runtime];
    let collector = if language == language::JAVA {
        COLLECTOR_SPEED[node.collector.min(2)]
    } else {
        1.0
    };
    let opcache = if language == language::PHP && game.has(research::OPCACHE) {
        1.0 + (OPCACHE_SPEED - 1.0) * node.warm_share
    } else {
        1.0
    };

    let variant = (if language == language::RUBY && game.has(research::YJIT) {
        YJIT_SPEED
    } else {
        1.0
    }) * if language == language::RUST && game.has(research::JEMALLOC) {
        JEMALLOC_SPEED
    } else {
        1.0
    };
    let arm = if node.family == ARM_FAMILY {
        LANGUAGE_ARM_SPEED[language]
    } else {
        1.0
    };

    let recycled = if node.recycle && RUNTIME_PERSISTENT[runtime] {
        1.0 - (RUNTIME_STARTUP_S[runtime]
            + (1.0 - RUNTIME_WARM_FROM[runtime]) * RUNTIME_WARMUP[runtime])
            / RECYCLE_CYCLE_SECONDS
    } else {
        1.0
    };

    let scaled_up_cold =
        game.incident == Some(Incident::JvmWarmup) && game.incident_node == node.id && !node.ramped;
    let warmup = RUNTIME_WARM_FROM[runtime]
        + (1.0 - RUNTIME_WARM_FROM[runtime]) * if scaled_up_cold { 0.0 } else { node.warm_share };
    [
        (Cause::Runtime, RUNTIME_SPEED[runtime]),
        (Cause::Collector, collector),
        (Cause::Opcache, opcache),
        (Cause::Variant, variant),
        (Cause::Arm, arm),
        (Cause::Recycle, recycled),
        (Cause::Warmup, warmup),
    ]
}
fn overhead_of(node: &Node, kind: usize) -> f64 {
    let runtime = node.runtime;
    let framework = node.framework;

    if FRAMEWORK_ASGI[framework] && RUNTIME_MODEL[runtime] != Concurrency::Loop {
        return FRAMEWORK_CPU[framework][kind];
    }
    let factor = RUNTIME_OVERHEAD_FACTOR[runtime];
    let booted = if factor == 0.0 {
        let kept = FRAMEWORK_WORKER_OVERHEAD[framework];
        if kept >= 0.0 {
            kept
        } else {
            1.0
        }
    } else {
        1.0 + (FRAMEWORK_OVERHEAD[framework] - 1.0) * factor
    };
    booted * FRAMEWORK_CPU[framework][kind]
}
fn kind_speed_of(game: &GameCtx, node: &Node, kind: usize) -> f64 {
    let runtime = node.runtime;
    let heavy = CPU_HEAVY_MASK[kind] == 1;
    let mut speed = 1.0;
    if RUNTIME_LANGUAGE[runtime] == language::PHP && game.has(research::PHP_JIT) {
        speed *= if heavy { PHP_JIT_HEAVY } else { PHP_JIT_SPEED };
    }
    if RUNTIME_LANGUAGE[runtime] == language::ELIXIR && game.has(research::NIFS) && heavy {
        speed *= NIF_SPEED;
    }
    speed
}
fn variant_memory(game: &GameCtx, node: &Node) -> VariantMemory {
    let mut factor = 1.0;
    if RUNTIME_LANGUAGE[node.runtime] == language::RUBY && game.has(research::YJIT) {
        factor *= YJIT_MEMORY;
    }
    if RUNTIME_LANGUAGE[node.runtime] == language::RUST && game.has(research::JEMALLOC) {
        factor *= JEMALLOC_MEMORY;
    }
    let mut extra_mb = 0.0;
    if RUNTIME_LANGUAGE[node.runtime] == language::NODE && game.has(research::WORKER_THREADS) {
        extra_mb += WORKER_THREADS * WORKER_THREAD_MB;
    }
    if RUNTIME_LANGUAGE[node.runtime] == language::NODE && game.has(research::LIBUV_POOL) {
        extra_mb += LIBUV_THREADS * LIBUV_THREAD_MB;
    }
    if RUNTIME_LANGUAGE[node.runtime] == language::RUST && game.has(research::SPAWN_BLOCKING) {
        extra_mb += SPAWN_BLOCKING_THREADS * SPAWN_BLOCKING_THREAD_MB;
    }
    VariantMemory { factor, extra_mb }
}
fn collector_of(node: &Node) -> Collector {
    let language = RUNTIME_LANGUAGE[node.runtime];
    if RUNTIME_GC_PAUSE[node.runtime] < 0.0 {
        return Collector {
            present: false,
            memory_factor: 1.0,
            pause_ms: 0.0,
            cpu: 0.0,
            tuning: 1.0,
        };
    }
    if language == language::JAVA {
        let index = node.collector.min(2);
        return Collector {
            present: true,
            memory_factor: COLLECTOR_MEMORY[index],
            pause_ms: COLLECTOR_PAUSE[index],
            cpu: RUNTIME_GC_CPU[node.runtime],
            tuning: 1.0,
        };
    }
    if language == language::GO {
        let index = if node.gogc < 3 { node.gogc } else { 1 };
        return Collector {
            present: true,
            memory_factor: GOGC_MEMORY[index],
            pause_ms: RUNTIME_GC_PAUSE[node.runtime],
            cpu: RUNTIME_GC_CPU[node.runtime] * GOGC_CPU[index],
            tuning: 1.0 + RUNTIME_GC_CPU[node.runtime] * (GOGC_CPU[index] - 1.0),
        };
    }
    Collector {
        present: true,
        memory_factor: 1.0,
        pause_ms: RUNTIME_GC_PAUSE[node.runtime],
        cpu: RUNTIME_GC_CPU[node.runtime],
        tuning: 1.0,
    }
}
pub fn server_model(
    game: &GameCtx,
    node: &Node,
    arriving: &Rates,
    code: &Code,
    call_latency: &[f64; NK],
    ctx: &ServerCtx,
) -> Model {
    let runtime = node.runtime;
    let framework = node.framework;
    let VariantMemory {
        factor: variant_factor,
        extra_mb: variant_extra,
    } = variant_memory(game, node);
    let copies = node.replicas;
    let vcpu = vcpu_of(node.size) * ctx.boost * copies;
    let ram = ram_of(node.size, node.family) * ctx.boost * copies;
    let model = RUNTIME_MODEL[runtime];

    let processes = if ctx.flags.worker {
        if RUNTIME_POOL[runtime] {
            node.concurrency * copies
        } else {
            copies
        }
    } else if runtime == runtime::MOD_PHP {
        APACHE_MAX_WORKERS.min((ctx.inflight).ceil() + APACHE_SPARE)
    } else if RUNTIME_POOL[runtime] {
        node.workers * copies
    } else if (model == Concurrency::Threads && !RUNTIME_PARALLEL[runtime])
        || runtime == runtime::NODE_CLUSTER
    {
        (vcpu / copies).round().max(1.0) * copies
    } else {
        copies
    };
    let slots = if ctx.flags.worker {
        node.concurrency * ctx.boost * copies
    } else if model == Concurrency::Loop
        || model == Concurrency::Green
        || model == Concurrency::Async
    {
        f64::INFINITY
    } else if model == Concurrency::Threads {
        processes * RUNTIME_THREADS[runtime]
    } else if runtime == runtime::MOD_PHP {
        APACHE_MAX_WORKERS * ctx.boost * copies
    } else {
        node.workers * ctx.boost * copies
    };

    let pm = if runtime == runtime::PHP_FPM {
        node.pm.min(PM_SPARES.len() - 1)
    } else {
        0
    };
    let (pm_spares, pm_spawn_share, pm_spawn_ms) =
        (PM_SPARES[pm], PM_SPAWN_SHARE[pm], PM_SPAWN_MS[pm]);
    let resident = if pm_spares < 0.0 {
        processes
    } else {
        processes.min((ctx.inflight.ceil() + pm_spares).max(1.0))
    };
    let connections = arriving[kind::RT] * RT_HOLD_SECONDS;
    let connection_kb = RUNTIME_CONNECTION_KB[runtime];
    let connection_ram = if connections > 0.0 && connection_kb >= 0.0 {
        (connections * connection_kb) / KB_PER_GB
    } else {
        0.0
    };
    let Collector {
        present: has_collector,
        memory_factor: collector_memory,
        pause_ms: gc_pause,
        cpu: gc_cpu,
        tuning: gc_tuning,
    } = collector_of(node);
    let usable = if RUNTIME_PARALLEL[runtime] {
        vcpu
    } else if model == Concurrency::Process {
        vcpu.min(processes.max(1.0))
    } else {
        vcpu.min(processes)
    };
    let throttled = node.family == BURSTABLE_FAMILY && node.credits < 1.0;
    let shared = if ctx.flags.mesh {
        usable * (1.0 - MESH_OVERHEAD)
    } else {
        usable
    };
    let cores = if throttled {
        shared.min(BURST_BASELINE * vcpu)
    } else {
        shared
    };
    let mut ram_used = OS_RAM * copies;
    ram_used += (resident
        * (RUNTIME_MEMORY_MB[runtime] * variant_factor * collector_memory
            + FRAMEWORK_MEMORY_MB[framework]))
        / 1024.0;
    ram_used += (resident * variant_extra) / 1024.0;
    if ctx.flags.local {
        ram_used += LOCAL_DB_RAM + game.users * LOCAL_DB_RAM_PER_USER;
    }

    if RUNTIME_PERSISTENT[runtime] && !ctx.flags.worker {
        let total_rate: f64 = arriving[..NR].iter().sum();
        let offered_work: f64 = (0..NR).map(|kind| arriving[kind] * code.cpu[kind]).sum();
        let admitted = if offered_work > 0.0 {
            (cores * 1000.0 / offered_work).min(1.0)
        } else {
            1.0
        };
        ram_used += (total_rate * admitted
            * ACTIVE_USERS_PER_RPS
            * LANGUAGE_SESSION_KB[RUNTIME_LANGUAGE[runtime]]
            * collector_memory)
            / KB_PER_GB;
    }
    if ctx.flags.worker {
        ram_used += (node.concurrency * ctx.boost * copies * WORKER_TASK_MB) / 1024.0;
    }
    ram_used += node.leak;
    ram_used += connection_ram;
    let swapping = ram_used > ram;
    let efficiency = if swapping {
        (1.0 - (2.5 * (ram_used - ram)) / ram).max(0.15)
    } else {
        1.0
    };
    let heap = if ram > 0.0 { ram_used / ram } else { 0.0 };
    let storm =
        has_collector && game.incident == Some(Incident::GcStorm) && game.incident_node == node.id;
    let live = if storm {
        (heap + GC_STORM_HEAP).min(1.0)
    } else {
        heap
    };
    let pressure = if has_collector && live > GC_HEAP_SHARE_BEFORE_PAUSES {
        ((live - GC_HEAP_SHARE_BEFORE_PAUSES) / (1.0 - GC_HEAP_SHARE_BEFORE_PAUSES)).min(1.0)
    } else {
        0.0
    };
    let collecting = if pressure > 0.0 && has_collector {
        1.0 + gc_cpu * pressure
    } else {
        1.0
    };

    let per_request = cores.min(1.0);

    let mut arrived = [0usize; NR];
    let mut count = 0;
    let mut rate = 0.0;
    for (kind, &arrives) in arriving[..NR].iter().enumerate() {
        if arrives > 0.0 {
            arrived[count] = kind;
            count += 1;
            rate += arrives;
        }
    }
    let kinds = &arrived[..count];
    let mut cpu = [0.0f64; NR];
    for &kind in kinds {
        cpu[kind] = ((code.cpu[kind] / efficiency) * gc_tuning)
            * if collecting > 1.0 { collecting } else { 1.0 };
    }
    let mut cpu_work = 0.0;
    for &kind in kinds {
        cpu_work += arriving[kind] * cpu[kind];
    }
    let cpu_utilization = if cores > 0.0 {
        cpu_work / (cores * 1000.0)
    } else if rate > 0.0 {
        NO_CAPACITY_UTILIZATION
    } else {
        0.0
    };
    let mean_service = if rate > 0.0 {
        cpu_work / rate / per_request
    } else {
        0.0
    };
    let cpu_wait = wait_for(mean_service, cpu_utilization, cores);

    let fetching = if ctx.flags.worker {
        FETCH_MS / PREFETCH_TASKS
    } else {
        0.0
    };
    let mut residence = [0.0f64; NR];
    let mut slot_work = 0.0;
    for &kind in kinds {
        let profile = crate::pass::profile_of(game, kind);
        let receiving = if ctx.flags.worker || PROFILE_IN_KB[profile] <= 0.0 {
            0.0
        } else {
            ((PROFILE_IN_KB[profile] * 8.0) / USER_UP_MBPS)
                * if ctx.flags.offloaded {
                    1.0 - PROFILE_OFFLOAD[profile]
                } else {
                    1.0
                }
        };
        let mut waiting = 0.0;
        if !ctx.flags.local {
            waiting = wait_of(&code.calls[kind], call_latency) + fetching;
        }
        let each = cpu[kind] / per_request + cpu_wait + waiting + receiving;
        residence[kind] = each;
        slot_work += arriving[kind] * each;
    }
    let slot_utilization = if slots.is_infinite() {
        0.0
    } else {
        slot_work / (slots * 1000.0)
    };
    let slot_wait = if rate > 0.0 {
        wait_for(slot_work / rate, slot_utilization, slots)
    } else {
        0.0
    };

    let mut bytes = 0.0;
    if !ctx.flags.worker {
        for &kind in kinds {
            bytes +=
                arriving[kind] * payload_of(node, kind, ctx.flags.offloaded) * game.payload[kind];
        }
    }
    let network_utilization = bytes / (network_of(node.size) * ctx.boost);

    let thread_utilization = if model == Concurrency::Threads && connection_ram > 0.0 && ram > 0.0 {
        ram_used / ram
    } else {
        0.0
    };

    let mut pooled = [false; NR];
    let mut pool_rate = 0.0;
    let mut pool_work = 0.0;
    for &kind in kinds {
        let on = hashes_on_pool(game, node, kind, &ctx.flags);
        pooled[kind] = on;
        if !on {
            continue;
        }
        pool_rate += arriving[kind];
        pool_work += (arriving[kind] * cpu[kind]) / per_request;
    }
    let pool_threads = (1.0f64).max((LIBUV_THREADS * processes.max(1.0)).min(cores));
    let pool_utilization = pool_work / (pool_threads * 1000.0);
    let pool_wait = if pool_rate > 0.0 {
        wait_for(pool_work / pool_rate, pool_utilization, pool_threads)
    } else {
        0.0
    };

    let utilization = cpu_utilization
        .max(slot_utilization)
        .max(network_utilization)
        .max(thread_utilization)
        .max(pool_utilization);
    let share = if utilization > 1.0 {
        1.0 / utilization
    } else {
        1.0
    };
    let limit = if utilization <= 0.0 {
        Limit::None
    } else if throttled {
        Limit::Credits
    } else if swapping {
        Limit::Memory
    } else if network_utilization >= utilization {
        Limit::Network
    } else if slot_utilization > cpu_utilization {
        Limit::Workers
    } else {
        Limit::Cpu
    };

    let blocking = if RUNTIME_BLOCKING[runtime] == Blocking::Worker
        && RUNTIME_LANGUAGE[runtime] == language::RUST
        && game.has(research::SPAWN_BLOCKING)
    {
        Blocking::None
    } else {
        RUNTIME_BLOCKING[runtime]
    };
    let mut loop_work = 0.0;
    let mut loop_squares = 0.0;
    if blocking != Blocking::None {
        for &kind in kinds {
            let is_login = kind == kind::LOGIN;
            let off_loop = (is_login && (pooled[kind] || ctx.flags.delegated))
                || (game.has(research::WORKER_THREADS)
                    && game.fixed(fix::OFF_LOOP)
                    && (RUNTIME_LANGUAGE[runtime] == language::NODE
                        || (RUNTIME_LANGUAGE[runtime] == language::PYTHON
                            && model == Concurrency::Loop))
                    && CPU_HEAVY_MASK[kind] == 1);
            if off_loop {
                continue;
            }
            let callback = cpu[kind] / per_request;
            loop_work += arriving[kind] * callback;
            loop_squares += arriving[kind] * callback * callback;
        }
    }
    let loop_block = if loop_work > 0.0 {
        loop_squares / loop_work
    } else {
        0.0
    };
    let stall_p = if loop_block > 0.0 {
        if blocking == Blocking::Worker {
            LOOP_TAIL_SHARE / cores.max(1.0)
        } else {
            LOOP_TAIL_SHARE
        }
    } else {
        pm_spawn_share
    };
    let stall_ms = if loop_block > 0.0 {
        loop_block * (1.0f64).min(2.0 * cpu_utilization.min(1.0))
    } else {
        pm_spawn_ms
    };
    let gc_p = if pressure > 0.0 {
        pressure * GC_TAIL_SHARE * if storm { GC_STORM } else { 1.0 }
    } else {
        0.0
    };
    let (mut tail_p, mut tail_ms) = if gc_p > 0.0 && has_collector {
        combine_tail(stall_p, stall_ms, gc_p, gc_pause)
    } else {
        (stall_p, stall_ms)
    };
    if ctx.flags.pod {
        let (p, ms) = combine_tail(
            tail_p,
            tail_ms,
            NOISY_SHARE * (0.5 + 1.5 * cpu_utilization.min(1.0)),
            NOISY_MS,
        );
        tail_p = p;
        tail_ms = ms;
    }

    let mut service_fixed = [0.0f64; NK];
    let mut service_variable = [0.0f64; NK];
    let mut service_mask = 0u64;
    for &kind in kinds {
        service_mask |= 1u64 << kind;
        service_fixed[kind] = 2.0;
        service_variable[kind] = cpu[kind] / per_request
            + cpu_wait
            + slot_wait
            + if pooled[kind] { pool_wait } else { 0.0 };
    }

    let used_cores = (cpu_work * share).min(cores * 1000.0) / 1000.0;

    let work_unit = if network_utilization >= utilization {
        WorkUnit::Network
    } else if slot_utilization > cpu_utilization {
        WorkUnit::Workers
    } else {
        WorkUnit::Cpu
    };
    let mut work = [1.0f64; NK];
    for (kind, each) in work[..NR].iter_mut().enumerate() {
        *each = match work_unit {
            WorkUnit::Network => payload_of(node, kind, ctx.flags.offloaded) * game.payload[kind],
            WorkUnit::Workers => residence[kind],
            WorkUnit::Cpu | WorkUnit::Disk => cpu[kind],
        };
    }
    Model {
        utilization,
        share,
        capacity: if rate > 0.0 {
            rate / utilization.max(MIN_UTILIZATION)
        } else {
            0.0
        },
        limit,
        service_fixed,
        service_variable,
        service_mask,
        tail_p,
        tail_ms,
        processes: resident,
        inflight: (slot_work * share) / 1000.0,
        shares: [0.0; NR],
        shares_mask: 0,
        efficiency,
        collecting,
        work_unit: Some(work_unit),
        work,
        resources: Resources {
            cpu_cores: Some(Gauge {
                used: used_cores,
                total: cores,
            }),
            ram_gb: Some(Gauge {
                used: ram_used,
                total: ram,
            }),
            slots: (!slots.is_infinite()).then(|| Gauge {
                used: (slot_work * share) / 1000.0,
                total: slots,
            }),
            network_kbps: Some(Gauge {
                used: bytes * share,
                total: network_of(node.size) * ctx.boost,
            }),
            credits: (node.family == BURSTABLE_FAMILY)
                .then_some((node.credits, BURST_BASELINE * vcpu - used_cores)),
        },
        throttled,
        swapping,
        disk: false,
    }
}
pub fn server_model_shed(
    game: &GameCtx,
    node: &Node,
    arriving: &Rates,
    code: &Code,
    call_latency: &[f64; NK],
    ctx: &ServerCtx,
) -> Model {
    let full = server_model(game, node, arriving, code, call_latency, ctx);
    if full.utilization <= SHED_FROM || ctx.flags.worker {
        return full;
    }
    let degrade = node.degrade && game.has(research::GRACEFUL_DEGRADATION);
    if !degrade && !(node.shed && game.has(research::LOAD_SHEDDING)) {
        return full;
    }

    let mut kinds: Vec<usize> = (0..NR).filter(|kind| arriving[*kind] > 0.0).collect();
    if degrade {
        let cpu = |kind: usize| PROFILE_CPU[crate::pass::profile_of(game, kind)];
        kinds.sort_by(|a, b| cpu(*b).total_cmp(&cpu(*a)));
    } else {
        let density = |kind: usize| {
            KIND_VALUE[kind] / PROFILE_CPU[crate::pass::profile_of(game, kind)].max(f64::EPSILON)
        };
        kinds.sort_by(|a, b| density(*a).total_cmp(&density(*b)));
    }
    let keep = |dropped: usize, fraction: f64| {
        let mut kept = [0.0f64; NK];
        for (index, &kind) in kinds.iter().enumerate() {
            kept[kind] = match index.cmp(&dropped) {
                core::cmp::Ordering::Less => 0.0,
                core::cmp::Ordering::Equal => arriving[kind] * fraction,
                core::cmp::Ordering::Greater => arriving[kind],
            };
        }
        kept
    };
    let run = |kept: &Rates| server_model(game, node, kept, code, call_latency, ctx);

    let mut dropped = 0;
    while dropped < kinds.len() && run(&keep(dropped + 1, 1.0)).utilization > SHED_TO {
        dropped += 1;
    }
    let (mut low, mut high) = (0.0f64, 1.0f64);
    for _ in 0..SHED_BISECTION_STEPS {
        let middle = (low + high) / 2.0;
        if run(&keep(dropped, middle)).utilization > SHED_TO {
            high = middle;
        } else {
            low = middle;
        }
    }
    let kept = keep(dropped, low);
    let mut model = run(&kept);
    let (mut total, mut left) = (0.0, 0.0);
    for &kind in &kinds {
        let rate = arriving[kind];
        model.shares[kind] = if rate > 0.0 { kept[kind] / rate } else { 1.0 };
        model.shares_mask |= 1 << kind;
        total += rate;
        left += kept[kind];
    }
    model.share = if total > 0.0 { left / total } else { 1.0 };
    model.capacity = full.capacity;
    model
}
#[inline]
pub fn wait_of(calls: &Calls, latency: &[f64; NK]) -> f64 {
    let mut sum = 0.0;
    for (&count, &each) in calls.iter().zip(&latency[NR..]) {
        if count != 0.0 {
            sum += count * each;
        }
    }
    sum
}
pub fn serverless_model(
    node: &Node,
    arriving: &Rates,
    code: &Code,
    latency: &Rates,
    boost: f64,
) -> Model {
    let waiting = |kind: usize| {
        code.calls[kind]
            .iter()
            .zip(&latency[NR..])
            .fold(0.0, |sum, (&count, &each)| {
                if count != 0.0 {
                    sum + count * each
                } else {
                    sum
                }
            })
    };
    let kinds = || (0..NR).filter(|&kind| arriving[kind] > 0.0);
    let rate = kinds().fold(0.0, |sum, kind| sum + arriving[kind]);
    let concurrency = SERVERLESS_CONCURRENCY * boost;
    let inflight = kinds().fold(0.0, |sum, kind| {
        sum + (arriving[kind] * (code.cpu[kind] + waiting(kind))) / MS_PER_SECOND
    });
    let utilization = if concurrency > 0.0 {
        inflight / concurrency
    } else if rate > 0.0 {
        NO_CAPACITY_UTILIZATION
    } else {
        0.0
    };
    let share = if utilization > 1.0 {
        1.0 / utilization
    } else {
        1.0
    };

    let cold_start_share =
        (1.0 - node.warm_share).max(1.0 / (1.0 + rate.max(0.0) * SERVERLESS_IDLE_SECONDS));
    let used = inflight * share;
    let mut service_fixed = [0.0f64; NK];
    let mut service_variable = [0.0f64; NK];
    for kind in 0..NR {
        service_fixed[kind] = SERVERLESS_MS;
        service_variable[kind] = code.cpu[kind] + waiting(kind);
    }

    let tail_ms = if node.runtime == runtime::GRAAL || node.runtime == runtime::NATIVE_AOT {
        NATIVE_COLD_MS
    } else {
        COLD_START_MS[RUNTIME_LANGUAGE[node.runtime]]
    };
    Model {
        utilization,
        share,
        capacity: if rate > 0.0 {
            rate / utilization.max(MIN_UTILIZATION)
        } else {
            0.0
        },
        limit: if utilization <= 0.0 {
            Limit::None
        } else {
            Limit::Throughput
        },
        service_fixed,
        service_variable,
        service_mask: (1u64 << NR) - 1,
        tail_p: cold_start_share,
        tail_ms,
        processes: used,
        inflight: used,
        resources: Resources {
            slots: Some(Gauge {
                used,
                total: concurrency,
            }),
            ..Resources::default()
        },
        ..Model::default()
    }
}
pub fn server_receipt(
    game: &GameCtx,
    node: &Node,
    model: &Model,
    kind: usize,
    calls: &Calls,
    flags: &ServerFlags,
    cpu: f64,
) -> Receipt {
    let mut lines: Vec<CostLine> = Vec::new();
    let (base, _) = cpu_base_with(game, node, kind, calls, flags, &mut lines);
    lines.times(Cause::Neighbours, 1.0 / (1.0 - node.steal));
    lines.times(Cause::Swapping, 1.0 / model.efficiency);
    lines.times(
        Cause::Gc,
        if model.collecting > 1.0 {
            model.collecting
        } else {
            1.0
        },
    );

    let shed = kind < NR && bit_set(model.shares_mask, kind) && model.shares[kind] == 0.0;
    let total = if shed {
        0.0
    } else {
        (cpu / model.efficiency)
            * if model.collecting > 1.0 {
                model.collecting
            } else {
                1.0
            }
    };
    Receipt { base, lines, total }
}
