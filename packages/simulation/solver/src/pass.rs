use crate::catalog::*;
use crate::dist::task_attempts;
use crate::extra::*;
use crate::flat::{cache, Waf};
use crate::database::database_model;
use crate::flat::flat_component;
use crate::model::{
    flat_scale, GameCtx, Incident, Model, Node, Order, Rates, ServerCtx, ServerFlags,
};
use crate::server::{cpu_base, server_model};
use crate::routing::{Design, Splits, Weights};

pub struct Pass {
    pub arriving: Vec<Rates>,

    pub order: Vec<Order>,
    pub models: Vec<Model>,
    pub links: Vec<Rates>,

    pub link_kinds: Vec<Order>,
    pub link_order: Vec<usize>,

    link_listed: Vec<bool>,
    pub connections: Vec<Option<(f64, f64)>>,

    pub hits: Vec<f64>,
    pub stale_hits: Vec<f64>,

    pub stranded: Vec<Option<(f64, Order)>>,

    pub repeated: Vec<f64>,

    pub tasks: Vec<Rates>,

    pub task_order: Vec<Order>,

    pub drained: Vec<f64>,
    pub lag_ms: f64,
    pub stale_share: f64,
}

impl Pass {
    #[inline]
    pub fn rates(&self, slot: usize) -> &Rates {
        self.arriving.get(slot).unwrap_or(&ZERO_RATES)
    }

    #[inline]
    pub fn model(&self, slot: usize) -> Option<&Model> {
        self.models.get(slot)
    }
}

static ZERO_RATES: Rates = [0.0; NK];

fn demand_order(game: &GameCtx, demand: &Rates) -> Order {
    let mut order = Order::default();
    let appended = game.mix[kind::BOT] <= 0.0;
    for kind in (0..NR).filter(|&kind| demand[kind] > 0.0 && !(appended && kind == kind::BOT)) {
        order.push(kind);
    }
    if appended && demand[kind::BOT] > 0.0 {
        order.push(kind::BOT);
    }
    order
}

#[inline]
pub fn is_down(node: &Node) -> bool {
    node.down
}

#[inline]
pub(crate) fn as_login(game: &GameCtx, kind: usize) -> bool {
    kind == kind::LOGIN || (kind == kind::BOT && game.incident == Some(Incident::Stuffing))
}

#[inline]
pub(crate) fn profile_of(game: &GameCtx, kind: usize) -> usize {
    if kind == kind::BOT && game.incident == Some(Incident::Stuffing) {
        kind::LOGIN
    } else {
        kind
    }
}

pub type Calls = [f64; NB];

#[derive(Clone, Copy)]
pub struct Code {
    pub calls: [Calls; NR],

    pub cpu: [f64; NR],
}

const NO_ROW: u32 = u32::MAX;
pub(crate) const BOOST_FACTOR: f64 = 2.0;
const FANOUT_ON_WRITE: u8 = 1;
const MAX_TASK_FAILURE_SHARE: f64 = 0.99;
const CONNECTIONS_SURGE_FACTOR: f64 = 2.0;
const MS_PER_SECOND: f64 = 1000.0;
const MAX_SURGE_STALE_SHARE: f64 = 0.5;
const MAX_STALE_SHARE: f64 = 0.15;
const SPLIT_IN_TWO: f64 = 2.0;

static NO_CODE: Code = Code {
    calls: [[0.0; NB]; NR],
    cpu: [0.0; NR],
};

#[derive(Default)]
pub struct CodeTable {
    row_of_slot: Vec<u32>,
    rows: Vec<Code>,
}

impl CodeTable {
    pub fn new(game: &GameCtx, nodes: &[Node], flags: &[ServerFlags]) -> CodeTable {
        let mut table = CodeTable {
            row_of_slot: vec![NO_ROW; nodes.len()],
            rows: Vec::new(),
        };
        for ((slot, node), flags) in nodes.iter().enumerate().zip(flags) {
            if !matches!(
                node.type_code,
                component::SERVER | component::FN | component::WORKER | component::EDGE
            ) {
                continue;
            }
            let mut code = NO_CODE;
            for kind in 0..NR {
                code.calls[kind] = if node.type_code == component::WORKER {
                    let mut calls = [0.0; NB];
                    calls.copy_from_slice(&async_calls_of(game, kind)[NR..]);
                    calls
                } else {
                    calls_of(game, node, kind, flags.delegated, flags.offloaded)
                };
                if node.type_code == component::EDGE {
                    let alone = ServerFlags {
                        sampling: 0.0,
                        hashing: 1.0,
                        offloaded: false,
                        local: false,
                        ..*flags
                    };
                    let calls = calls_of(game, node, kind, flags.delegated, false);
                    code.cpu[kind] = cpu_base(game, node, kind, &calls, &alone);
                } else if node.type_code == component::FN {
                    let code_flags = ServerFlags {
                        offloaded: false,
                        local: false,
                        ..*flags
                    };
                    code.cpu[kind] = cpu_base(game, node, kind, &code.calls[kind], &code_flags);
                } else {
                    code.cpu[kind] = cpu_base(game, node, kind, &code.calls[kind], flags);
                }

                code.cpu[kind] /= 1.0 - node.steal;
            }
            table.row_of_slot[slot] = table.rows.len() as u32;
            table.rows.push(code);
        }
        table
    }

    #[inline]
    pub fn node(&self, slot: usize) -> &Code {
        self.row_of_slot
            .get(slot)
            .and_then(|&row| self.rows.get(row as usize))
            .unwrap_or(&NO_CODE)
    }
}

pub fn calls_of(
    game: &GameCtx,
    node: &Node,
    kind: usize,
    delegated: bool,
    offloaded: bool,
) -> Calls {
    let profile = profile_of(game, kind);
    let mut calls = [0.0f64; NB];
    if as_login(game, kind) && delegated {
        calls[backend::AUTH] = 1.0;
        return calls;
    }
    let orm = PROFILE_ORM[profile]
        && FRAMEWORK_ORM[node.framework]
        && !(game.has(research::EAGER_LOADING) && game.fixed(fix::EAGER_LOADING));
    calls.copy_from_slice(&PROFILE_CALLS[profile][NR..]);
    calls[backend::Q_READ] *= if orm { ORM_READS } else { 1.0 };

    if node.fanout == FANOUT_ON_WRITE {
        let hybrid = game.has(research::HYBRID_FANOUT);
        if kind == kind::FEED {
            calls[backend::Q_READ] = if hybrid { HYBRID_READS } else { 1.0 };
        }
        if kind == kind::WRITE && mix_feed(game) > 0.0 {
            calls[backend::K_WRITE] = FOLLOWERS * if hybrid { HYBRID_WRITES } else { 1.0 };
        }
    }

    if node.pinned {
        calls[backend::Q_READ] *= 1.0 - STICKY_LOCAL_READ;
    }

    if offloaded && PROFILE_OFFLOAD[profile] > 0.0 {
        calls[backend::TASK] = 1.0;
    } else {
        for (call, extra) in calls.iter_mut().zip(&PROFILE_ASYNC_CALLS[profile][NR..]) {
            *call += extra;
        }
    }

    if kind == kind::AI && node.vec_recall.is_some() {
        calls[backend::Q_VECTOR] += 1.0;
    }
    calls
}

pub fn async_calls_of(game: &GameCtx, origin: usize) -> &'static Rates {
    &PROFILE_ASYNC_CALLS[profile_of(game, origin)]
}

#[inline]
fn mix_feed(game: &GameCtx) -> f64 {
    game.mix[kind::FEED]
}

#[inline]
pub fn edge_runs(node: &Node) -> bool {
    EDGE_LANGUAGES.contains(&LANGUAGE_IDS[RUNTIME_LANGUAGE[node.runtime]])
}

#[inline]
pub fn edge_fits(code: &Code, kind: usize) -> bool {
    kind < NR && code.cpu[kind] <= EDGE_CPU_MS
}

#[inline]
fn passes_on(type_code: usize) -> bool {
    type_code == component::USERS
        || type_code == component::LB
        || type_code == component::POOLER
        || type_code == component::DNS
}

pub fn gateway_kept_share(nodes: &[Node], arriving: &[Rates], order: &[Order]) -> f64 {
    let mut first = None;
    let mut rates = [0.0f64; NK];
    let mut keys = Order::default();
    for (slot, node) in nodes
        .iter()
        .enumerate()
        .filter(|(_, node)| node.type_code == component::GW)
    {
        first.get_or_insert(node);
        let Some((here, kinds)) = arriving.get(slot).zip(order.get(slot)) else {
            continue;
        };
        for kind in kinds.iter() {
            rates[kind] += here[kind];
            keys.push(kind);
        }
    }
    let Some(gateway) = first else { return 1.0 };
    let total = keys.sum(&rates);
    let limit = if gateway.rate_limit > 0.0 {
        gateway.rate_limit
    } else {
        f64::INFINITY
    };
    let unlimited = limit == f64::INFINITY;
    if total <= 0.0 || unlimited {
        return 1.0;
    }
    let allowed_per_step = limit * STEP_SECONDS + gateway.burst.max(0.0);
    let asked_per_step = total * STEP_SECONDS;
    if allowed_per_step < asked_per_step {
        allowed_per_step / asked_per_step
    } else {
        1.0
    }
}

fn merged_share(node: &Node, kind: usize, rate: f64) -> f64 {
    if !node.merge || !matches!(kind, kind::PAGE | kind::READ | kind::FEED | kind::SEARCH) {
        return 0.0;
    }
    let overlap = rate * COALESCE_WINDOW;
    (COALESCE_HOT * overlap) / (1.0 + overlap)
}

#[derive(Clone, Copy)]
pub struct Board<'a> {
    pub design: &'a Design,
    pub game: &'a GameCtx,
    pub nodes: &'a [Node],
    pub demand: &'a Rates,
    pub intake: &'a [f64],

    pub flags: &'a [ServerFlags],

    pub code: &'a CodeTable,
}

pub struct Run<'a> {
    pub board: Board<'a>,
    pub weights: Weights<'a>,

    pub call_latency: &'a [[f64; NK]],
    pub inflight: &'a [f64],

    pub connections: &'a [f64],

    pub failures: &'a [[f64; NK]],

    pub task_failure: &'a [f64],

    pub task_capacity: &'a [f64],

    pub boost: Option<usize>,
}

impl Run<'_> {
    #[inline]
    fn at(values: &[f64], index: usize) -> f64 {
        values.get(index).copied().unwrap_or(0.0)
    }

    #[inline]
    fn boosted(&self, index: usize) -> f64 {
        if self.boost == Some(index) {
            BOOST_FACTOR
        } else {
            1.0
        }
    }

    fn attempts_per_task(&self, node: &Node, slot: usize) -> f64 {
        if node.queue_attempts == 0.0 {
            return 1.0;
        }
        let failure = self
            .task_failure
            .get(slot)
            .copied()
            .filter(|share| !share.is_nan())
            .unwrap_or(0.0);
        task_attempts(failure.min(MAX_TASK_FAILURE_SHARE), node.queue_attempts)
    }

    fn drainable_tasks_per_second(&self, slot: usize, kind: usize) -> f64 {
        let design = self.board.design;
        let mut total = 0.0;
        let mut slowest = f64::INFINITY;
        let mut found = false;
        for &edge in design.out_edges_of(slot) {
            let child = design.edges[edge as usize].to as usize;
            let Some(node) = self.board.nodes.get(child) else {
                continue;
            };
            if is_down(node) || !crate::routing::accepts(node.type_code, kind) {
                continue;
            }

            let flat = FLAT_CAPACITY[node.type_code] * flat_scale(node.size);
            let capacity = match node.type_code {
                component::WORKER => self
                    .task_capacity
                    .get(child)
                    .copied()
                    .unwrap_or(f64::INFINITY),
                component::WAREHOUSE => f64::INFINITY,
                component::QUEUE | component::LOG => flat,
                _ if kind == kind::CHANGE => {
                    if flat == 0.0 {
                        1_000.0
                    } else {
                        flat
                    }
                }
                _ => 0.0,
            };
            found = true;

            if kind == kind::CHANGE {
                slowest = slowest.min(capacity);
            } else {
                total += capacity;
            }
        }
        if kind == kind::CHANGE {
            return if found { slowest } else { 0.0 };
        }
        total
    }
}

pub fn forward(run: &Run, splits: &mut Splits) -> Pass {
    let Board {
        design,
        game,
        nodes,
        demand,
        intake,
        flags,
        code,
    } = run.board;
    let count = design.nodes.len();
    let links = count.max(design.edges.len());
    let mut out = Pass {
        arriving: vec![[0.0; NK]; count],
        order: vec![Order::default(); count],
        models: vec![Model::default(); count],
        links: vec![[0.0; NK]; links],
        link_kinds: vec![Order::default(); links],
        link_order: Vec::new(),
        link_listed: vec![false; links],
        connections: vec![None; count],
        hits: vec![0.0; count],
        stale_hits: vec![0.0; count],
        stranded: vec![None; count],
        repeated: vec![0.0; count],
        tasks: vec![[0.0; NK]; count],
        task_order: vec![Order::default(); count],
        drained: vec![0.0; count],
        lag_ms: 0.0,
        stale_share: 0.0,
    };

    for &node_index in &design.order {
        let route_node = design.nodes[node_index];
        let type_code = route_node.type_code as usize;
        let slot = node_index;
        if slot >= count {
            continue;
        }

        if type_code == component::USERS {
            let share = Run::at(intake, slot);
            for (into, rate) in out.arriving[slot].iter_mut().zip(&demand[..NR]) {
                *into = rate * share;
            }

            if share > 0.0 {
                out.order[slot] = demand_order(game, demand);
            }
        }
        let rates = out.arriving[slot];
        let order = out.order[slot];
        let node = match nodes.get(slot) {
            Some(node) => node,
            None => continue,
        };
        let boost = run.boosted(slot);
        let ctx = ServerCtx {
            boost,
            inflight: Run::at(run.inflight, slot),
            flags: flags.get(slot).copied().unwrap_or_default(),
        };
        let model = if type_code == component::SERVER {
            let latency = run.call_latency.get(slot).unwrap_or(&[0.0; NK]);
            crate::server::server_model_shed(game, node, &rates, code.node(slot), latency, &ctx)
        } else if type_code == component::WORKER {
            let tasks = rates[NR + backend::TASK] * run.attempts_per_task(node, slot)
                / if node.poisoned {
                    1.0 - POISON_SHARE
                } else {
                    1.0
                };
            let mix = task_mix_of(game, &out.tasks, slot);
            let mut work = [0.0f64; NK];
            for kind in 0..NR {
                work[kind] = tasks * mix[kind];
            }
            let latency = run.call_latency.get(slot).unwrap_or(&[0.0; NK]);
            server_model(game, node, &work, code.node(slot), latency, &ctx)
        } else if type_code == component::FN {
            let latency = run.call_latency.get(slot).unwrap_or(&[0.0; NK]);
            crate::server::serverless_model(node, &rates, code.node(slot), latency, boost)
        } else if type_code == component::DATABASE || type_code == component::REPLICA {
            let connections = if type_code == component::DATABASE {
                Run::at(run.connections, slot)
            } else {
                0.0
            };
            database_model(game, node, &rates, boost, connections)
        } else {
            flat_component(game, node, &rates, &order, boost)
        };
        out.models[slot] = model;

        let shed = model.shares_mask != 0 && !is_down(node);
        let share = if is_down(node) {
            0.0
        } else if shed {
            1.0
        } else {
            model.share
        };
        let mut kept = [0.0f64; NK];
        for kind in 0..NK {
            kept[kind] = rates[kind] * if shed { model.share_of(kind) } else { share };
        }

        let composition = if type_code == component::SERVER {
            let mut offloaded = [0.0f64; NK];
            let mut keys = Order::default();
            for kind in 0..NR {
                let rate = if shed { kept[kind] } else { rates[kind] };
                if PROFILE_OFFLOAD[kind] > 0.0 && rate > 0.0 {
                    offloaded[kind] = rate;
                    keys.push(kind);
                }
            }
            shares_of(&offloaded, keys)
        } else if type_code == component::QUEUE || type_code == component::LOG {
            shares_of(&out.tasks[slot], out.task_order[slot])
        } else {
            None
        };

        if type_code == component::CACHE {
            let (hit, stale, sent, flush) = cache_serve(game, node, &rates);
            out.hits[slot] = hit;
            out.stale_hits[slot] = stale;
            for kind in order.iter() {
                let processed = kept[kind];

                if processed <= 0.0 || kind == kind::CHANGE {
                    continue;
                }
                let rate = match kind {
                    kind::Q_READ => processed * sent,

                    kind::Q_WRITE if flush < 1.0 => processed * flush,
                    _ => processed,
                };
                out.route(run, splits, slot, kind, rate, composition);
            }
        } else if type_code == component::GW {
            let through = gateway_kept_share(nodes, &out.arriving, &out.order);
            for kind in order.iter() {
                let processed = kept[kind];
                if processed > 0.0 {
                    out.route(
                        run,
                        splits,
                        slot,
                        kind,
                        processed * through * (1.0 - merged_share(node, kind, processed * through)),
                        composition,
                    );
                }
            }
        } else if type_code == component::CDN {
            out.hits[slot] = crate::flat::cdn_hit(game, node, kind::PAGE);
            out.stale_hits[slot] = 0.0;
            for kind in order.iter() {
                let processed = kept[kind];
                if processed > 0.0 {
                    out.route(
                        run,
                        splits,
                        slot,
                        kind,
                        processed * (1.0 - crate::flat::cdn_hit(game, node, kind)),
                        composition,
                    );
                }
            }
        } else if type_code == component::WAF {
            let waf = Waf::of(node, game);
            for kind in order.iter() {
                let processed = kept[kind];
                if processed > 0.0 {
                    out.route(
                        run,
                        splits,
                        slot,
                        kind,
                        processed * (1.0 - waf.stops(kind)),
                        composition,
                    );
                }
            }
        } else if passes_on(type_code) {
            for kind in order.iter() {
                let processed = kept[kind];
                if processed > 0.0 {
                    out.route(run, splits, slot, kind, processed, composition);
                }
            }
        } else if (type_code == component::SERVER || type_code == component::FN) && !node.local_db {
            let table = &code.node(slot).calls;
            for kind in order.iter().filter(|&kind| kind < NR) {
                let (processed, calls) = (kept[kind], &table[kind]);
                if processed <= 0.0 {
                    continue;
                }
                for (backend, &made) in calls.iter().enumerate() {
                    if made != 0.0 {
                        out.route(
                            run,
                            splits,
                            slot,
                            NR + backend,
                            processed * made,
                            composition,
                        );
                    }
                }
            }
        } else if type_code == component::EDGE && edge_runs(node) {
            let delegated = flags.get(slot).is_some_and(|flags| flags.delegated);
            for kind in order.iter().filter(|&kind| kind < NR) {
                let processed = kept[kind];
                if processed <= 0.0 || !edge_fits(code.node(slot), kind) {
                    continue;
                }
                let calls = calls_of(game, node, kind, delegated, false);
                for (backend, &made) in calls.iter().enumerate() {
                    if made != 0.0 {
                        out.route(
                            run,
                            splits,
                            slot,
                            NR + backend,
                            processed * made,
                            composition,
                        );
                    }
                }
            }
        } else if type_code == component::WORKER {
            let tasks = kept[NR + backend::TASK] * run.attempts_per_task(node, slot);
            if tasks > 0.0 {
                let mix = task_mix_of(game, &out.tasks, slot);
                for (origin, &share) in mix[..NR].iter().enumerate() {
                    let each = async_calls_of(game, origin);
                    for backend in 0..NB {
                        out.route(
                            run,
                            splits,
                            slot,
                            NR + backend,
                            tasks * share * each[NR + backend],
                            composition,
                        );
                    }
                }
            }
        } else if type_code == component::QUEUE {
            if share > 0.0 {
                let arrived = kept[NR + backend::TASK];
                let room =
                    (run.drainable_tasks_per_second(slot, NR + backend::TASK) - arrived).max(0.0);
                out.route(
                    run,
                    splits,
                    slot,
                    NR + backend::TASK,
                    arrived + (node.depth / DRAIN_SECONDS).min(room),
                    composition,
                );
            }
        } else if type_code == component::CDC {
            let changes = [kind::Q_WRITE, kind::Q_TX, kind::K_WRITE]
                .iter()
                .fold(0.0, |total, &kind| total + rates[kind] * share);
            if changes > 0.0 {
                out.route(run, splits, slot, kind::CHANGE, changes, composition);
            }
        } else if type_code == component::LOG && share > 0.0 {
            let task = rates[NR + backend::TASK] * share;
            let change = rates[kind::CHANGE] * share;
            let arrived = task + change;
            let room = (run.drainable_tasks_per_second(slot, NR + backend::TASK)
                + run.drainable_tasks_per_second(slot, kind::CHANGE)
                - arrived)
                .max(0.0);
            let read = LOG_READ_RATE * node.partitions.floor().max(1.0);
            let backlog = (node.depth / DRAIN_SECONDS).min(room).min(read);
            let offered = (arrived + backlog).min(read);
            if arrived > 0.0 {
                let ratio = offered / arrived;
                if task > 0.0 {
                    out.route(
                        run,
                        splits,
                        slot,
                        NR + backend::TASK,
                        task * ratio,
                        composition,
                    );
                }
                if change > 0.0 {
                    out.route(run, splits, slot, kind::CHANGE, change * ratio, composition);
                }
            } else if backlog > 0.0 {
                let consumers = || {
                    design
                        .out_edges_of(slot)
                        .iter()
                        .map(|&edge| design.edges[edge as usize].to as usize)
                };
                let takes = |kind: usize| {
                    consumers().any(|child| crate::routing::accepts(nodes[child].type_code, kind))
                };
                match (takes(NR + backend::TASK), takes(kind::CHANGE)) {
                    (true, true) => {
                        out.route(
                            run,
                            splits,
                            slot,
                            NR + backend::TASK,
                            backlog / SPLIT_IN_TWO,
                            composition,
                        );
                        out.route(
                            run,
                            splits,
                            slot,
                            kind::CHANGE,
                            backlog / SPLIT_IN_TWO,
                            composition,
                        );
                    }
                    (true, false) => {
                        out.route(run, splits, slot, NR + backend::TASK, backlog, composition)
                    }
                    (false, true) => {
                        out.route(run, splits, slot, kind::CHANGE, backlog, composition)
                    }
                    (false, false) => {}
                }
            }
        }

        for &edge in design.mirror_edges_of(slot) {
            let edge = edge as usize;
            let to = design.edges[edge].to as usize;
            for kind in [kind::Q_WRITE, kind::Q_TX, kind::K_WRITE] {
                let written = kept[kind];
                if written <= 0.0 {
                    continue;
                }
                out.arriving[to][kind] += written;
                out.order[to].push(kind);
                if !out.link_listed[edge] {
                    out.link_listed[edge] = true;
                    out.link_order.push(edge);
                }
                out.links[edge][kind] += written;
                out.link_kinds[edge].push(kind);
            }
        }
    }

    let mut connections_in: Vec<f64> = vec![0.0; count];
    for &node_index in &design.order {
        let slot = node_index;
        if slot >= count {
            continue;
        }
        let node = match nodes.get(slot) {
            Some(node) => node,
            None => continue,
        };
        let type_code = node.type_code;
        let through = type_code == component::LB;
        let held = if through {
            connections_in[slot]
        } else {
            connections_of(run, node, slot, out.models.get(slot), connections_in[slot])
        };
        if held <= 0.0 {
            continue;
        }
        let shares: &[(u32, f64)] = if through {
            splits.get(design, slot, kind::Q_READ, &run.weights)
        } else {
            &[]
        };
        let start = design.out_start(slot);
        let end = design.out_end(slot);
        for &edge in design.out_edges_in(start, end) {
            let edge = edge as usize;
            let child = design
                .edges
                .get(edge)
                .map(|edge| edge.to as usize)
                .unwrap_or(slot);
            let child_type = design
                .nodes
                .get(child)
                .map(|node| node.type_code as usize)
                .unwrap_or(0);
            if !crate::routing::accepts(child_type, kind::Q_READ)
                && !crate::routing::accepts(child_type, kind::Q_WRITE)
            {
                continue;
            }
            let share = if through {
                shares
                    .iter()
                    .find(|(each, _)| *each as usize == edge)
                    .map(|(_, share)| *share)
                    .unwrap_or(0.0)
            } else {
                1.0
            };
            if let Some(into) = connections_in.get_mut(child) {
                *into += held * share;
            }
        }
    }

    let mut writes = 0.0;
    for (node, &held) in connections_in.iter().enumerate() {
        let kind = nodes.get(node).map(|node| node.type_code).unwrap_or(0);
        if kind != component::DATABASE && kind != component::REPLICA {
            continue;
        }
        let engine = nodes
            .get(node)
            .map(|node| node.db_engine.min(1))
            .unwrap_or(0);
        let boost = run.boosted(node);
        out.connections[node] = Some((held, DB_CONNECTIONS[engine] * boost));
        writes += out
            .arriving
            .get(node)
            .map(|rates| rates[kind::Q_WRITE])
            .unwrap_or(0.0)
            * DB_LAG[engine];
    }

    for node in 0..count {
        if nodes.get(node).map(|node| node.type_code) != Some(component::QUEUE) {
            continue;
        }
        let mut total = 0.0;
        for &edge in design.out_edges_of(node) {
            let edge = edge as usize;
            let child = design
                .edges
                .get(edge)
                .map(|edge| edge.to as usize)
                .unwrap_or(node);
            if nodes.get(child).map(|node| node.type_code) != Some(component::WORKER) {
                continue;
            }
            let share = if nodes.get(child).map(|node| node.down).unwrap_or(false) {
                0.0
            } else {
                out.models
                    .get(child)
                    .map(|model| model.share)
                    .unwrap_or(1.0)
            };
            total += out
                .links
                .get(edge)
                .map(|rates| rates[NR + backend::TASK])
                .unwrap_or(0.0)
                * share;
        }
        out.drained[node] = total;
    }

    let lag_surging = game.incident == Some(Incident::ReplLag);
    let lag = REPLICA_LAG_MS + REPLICA_LAG_MS_PER_WRITE_PER_SECOND * writes;
    out.lag_ms = if lag_surging { lag * LAG_SURGE } else { lag };
    out.stale_share = if lag_surging {
        (lag * LAG_SURGE / MS_PER_SECOND).min(MAX_SURGE_STALE_SHARE)
    } else {
        (lag * JUST_WRITTEN_READ_SHARE / MS_PER_SECOND).min(MAX_STALE_SHARE)
    };
    out
}

fn cache_serve(game: &GameCtx, node: &Node, rates: &Rates) -> (f64, f64, f64, f64) {
    let reads = rates[kind::Q_READ];
    let writes = rates[kind::Q_WRITE];
    let write_share = if reads + writes > 0.0 {
        writes / (reads + writes)
    } else {
        0.0
    };
    let strategy = cache::strategy(game, node);
    let guarded = game.has(research::STAMPEDE_PROTECTION);
    let hit = cache::hit_ratio(game, node, write_share, node.warm_share);
    let ttl = cache::ttl_row(node);

    let revalidating = if node.swr && guarded {
        1.0 - CACHE_TTLS_FACTOR[ttl]
    } else {
        0.0
    };
    let stale_surge = if game.incident == Some(Incident::StaleRead) && game.incident_node == node.id
    {
        STALE_SURGE
    } else {
        1.0
    };
    let stale =
        (CACHE_TTLS_STALE[ttl] * write_share * CACHE_STRATEGIES_STALE[strategy] * stale_surge
            + revalidating)
            .min(1.0);

    let warm_hit = cache::hit_ratio(game, node, write_share, 1.0);
    let early = if node.early_expiry && guarded {
        hit * EARLY_REFRESH
    } else {
        0.0
    };
    let missed = if node.coalesce && guarded {
        1.0 - warm_hit + (warm_hit - hit) * COALESCED
    } else {
        1.0 - hit
    };
    let flush = if CACHE_STRATEGIES_WRITE[strategy] == "ahead" {
        CACHE_STRATEGIES_FLUSH[strategy]
    } else {
        1.0
    };
    (hit, stale, missed + early, flush)
}

pub fn shares_of(rates: &Rates, keys: Order) -> Option<(Rates, Order)> {
    let total = keys.sum(rates);
    if total <= 0.0 {
        return None;
    }
    let mut shares = [0.0f64; NK];
    for kind in keys.iter() {
        shares[kind] = rates[kind] / total;
    }
    Some((shares, keys))
}

pub fn task_mix_of(game: &GameCtx, tasks: &[Rates], slot: usize) -> Rates {
    let own = tasks.get(slot).copied().unwrap_or([0.0; NK]);
    let total: f64 = own.iter().sum();
    let mut shares = [0.0f64; NK];
    if total > 0.0 {
        for kind in 0..NR {
            shares[kind] = own[kind] / total;
        }
        return shares;
    }

    let mut sum = 0.0;
    for kind in 0..NR {
        if PROFILE_OFFLOAD[kind] > 0.0 && game.mix[kind] > 0.0 {
            shares[kind] = game.mix[kind];
            sum += game.mix[kind];
        }
    }
    if sum <= 0.0 {
        shares[kind::UPLOAD] = 1.0;
        return shares;
    }
    for share in &mut shares[..NR] {
        *share /= sum;
    }
    shares
}

fn connections_of(run: &Run, node: &Node, slot: usize, model: Option<&Model>, inbound: f64) -> f64 {
    let type_code = node.type_code;
    let processes = model.map(|model| model.processes).unwrap_or(0.0);
    let runtime = node.runtime;
    if type_code == component::SERVER {
        if node.local_db {
            return 0.0;
        }
        let surge_factor = if run.board.game.incident == Some(Incident::Connections) {
            CONNECTIONS_SURGE_FACTOR
        } else {
            1.0
        };
        return processes * RUNTIME_CONNECTIONS[runtime] * surge_factor;
    }
    if type_code == component::WORKER || type_code == component::FN {
        return processes * RUNTIME_CONNECTIONS[runtime];
    }
    if type_code == component::POOLER {
        return if node.pooler_mode == 0 {
            inbound
        } else {
            inbound.min(POOLER_CONNECTIONS)
        };
    }
    if type_code == component::CACHE {
        return inbound;
    }
    let _ = slot;
    0.0
}

impl Pass {
    fn route(
        &mut self,
        run: &Run,
        splits: &mut Splits,
        node: usize,
        kind: usize,
        rate: f64,
        composition: Option<(Rates, Order)>,
    ) {
        if rate <= 0.0 || kind == kind::CALLOUT {
            return;
        }
        let split = splits.range(run.board.design, node, kind, &run.weights);
        if split.is_empty() {
            if let Some(entry) = self.stranded.get_mut(node) {
                let (total, mut kinds) = entry.unwrap_or((0.0, Order::default()));
                kinds.push(kind);
                *entry = Some((total + rate, kinds));
            }
            return;
        }
        for index in split {
            let (edge, weight) = splits.pair(index);
            let edge = edge as usize;
            let policy = match run.board.design.edges.get(edge) {
                Some(edge) => *edge,
                None => continue,
            };

            let failure = run
                .failures
                .get(edge)
                .map(|shares| shares[kind])
                .filter(|share| !share.is_nan())
                .unwrap_or(0.0);
            let amplified = crate::routing::amplification(&policy, failure)
                * if policy.hedge { 1.0 + HEDGE_LOAD } else { 1.0 };
            let sent = rate * weight * amplified;
            if amplified > 1.0 {
                if let Some(entry) = self.repeated.get_mut(policy.to as usize) {
                    *entry = *entry + sent - rate * weight;
                }
            }
            if let Some(into) = self.arriving.get_mut(policy.to as usize) {
                into[kind] += sent;
                self.order[policy.to as usize].push(kind);
            }
            if let Some(carried) = self.links.get_mut(edge) {
                if carried[kind] == 0.0 && !self.link_listed[edge] {
                    self.link_listed[edge] = true;
                    self.link_order.push(edge);
                }
                carried[kind] += sent;
                self.link_kinds[edge].push(kind);
            }

            if kind == NR + backend::TASK {
                if let Some((origins, keys)) = composition {
                    let to = policy.to as usize;
                    if let (Some(into), Some(order)) =
                        (self.tasks.get_mut(to), self.task_order.get_mut(to))
                    {
                        for origin in keys.iter() {
                            into[origin] += sent * origins[origin];
                            order.push(origin);
                        }
                    }
                }
            }
        }
    }
}
