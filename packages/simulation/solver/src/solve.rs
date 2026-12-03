use crate::catalog::*;
use crate::ledger::{self, Ledger, Route};
use crate::database::database_model;
use crate::flat::flat_component;
use crate::model::{flat_scale, GameCtx, Order, Rates, ServerCtx};
use crate::outcomes::{hop_ms, tree, Memo};
use crate::pass::{forward, is_down, Board, Pass, Run, BOOST_FACTOR};
use crate::routing::{Splits, Weights};

pub const PASSES: usize = 6;

const REPEAT_RELATIVE_EPSILON: f64 = 1e-9;
const UNPROBED_CAPACITY_PER_SECOND: f64 = 1_000.0;

fn blend_with_last_pass(carried: f64, fresh: f64) -> f64 {
    (carried + fresh) / 2.0
}

#[derive(Default)]
pub struct State {
    pub call_latency: Vec<[f64; NK]>,
    pub inflight: Vec<f64>,
    pub weights: Vec<f64>,
    pub failures: Vec<[f64; NK]>,
    pub task_failure: Vec<f64>,
    pub task_capacity: Vec<f64>,
    pub connection_used: Vec<f64>,
    pub nominal: Vec<f64>,
    pub sick: Vec<bool>,

    /// Reused between passes, so a solve does not allocate them again.
    scratch_inflight: Vec<f64>,
    scratch_latency: Vec<[f64; NK]>,
    scratch_failures: Vec<[f64; NK]>,
    scratch_task_failure: Vec<f64>,
    scratch_task_capacity: Vec<f64>,
}

/// The carried state is copied into a Bottleneck candidate; the scratch buffers
/// are not, so a clone stays small and each solve allocates them once.
impl Clone for State {
    fn clone(&self) -> State {
        State {
            call_latency: self.call_latency.clone(),
            inflight: self.inflight.clone(),
            weights: self.weights.clone(),
            failures: self.failures.clone(),
            task_failure: self.task_failure.clone(),
            task_capacity: self.task_capacity.clone(),
            connection_used: self.connection_used.clone(),
            nominal: self.nominal.clone(),
            sick: self.sick.clone(),
            ..State::default()
        }
    }
}

pub struct Setup<'a> {
    pub board: Board<'a>,
    pub routes: &'a [Route],

    pub links: &'a [crate::ledger::LinkIn],

    pub probe_mix: &'a Rates,
}

pub struct Solved {
    pub ledger: Option<Ledger>,
    pub revenue: f64,
    pub state: State,
    pub passes: usize,
}

pub fn probe_capacity(setup: &Setup, slot: usize, boost: Option<usize>, state: &State) -> f64 {
    let board = &setup.board;
    let node = match board.nodes.get(slot) {
        Some(node) => node,
        None => return 1_000.0,
    };
    let mut probe = [0.0f64; NK];
    match node.type_code {
        component::SERVER | component::FN => probe = *setup.probe_mix,
        component::DATABASE | component::REPLICA | component::WIDE | component::DOC => {
            probe[kind::Q_READ] = 1.0
        }
        component::VEC => probe[kind::Q_VECTOR] = 1.0,
        component::DSQL => probe[kind::Q_TX] = 1.0,
        component::WS => probe[kind::RT] = 1.0,

        type_code => {
            let flat = FLAT_CAPACITY.get(type_code).copied().unwrap_or(0.0);
            return if flat == 0.0 {
                UNPROBED_CAPACITY_PER_SECOND
            } else {
                flat * flat_scale(node.size)
            };
        }
    }
    let boost = if boost == Some(slot) {
        BOOST_FACTOR
    } else {
        1.0
    };
    let ctx = ServerCtx {
        boost,
        inflight: state.inflight.get(slot).copied().unwrap_or(0.0),
        flags: board.flags.get(slot).copied().unwrap_or_default(),
    };

    let call_latency = state.call_latency.get(slot).unwrap_or(&[0.0; NK]);

    let connections = if node.type_code == component::DATABASE {
        state.connection_used.get(slot).copied().unwrap_or(0.0)
    } else {
        0.0
    };
    let model = match node.type_code {
        component::SERVER => crate::server::server_model_shed(
            board.game,
            node,
            &probe,
            board.code.node(slot),
            call_latency,
            &ctx,
        ),
        component::FN => {
            crate::server::serverless_model(node, &probe, board.code.node(slot), call_latency, boost)
        }
        component::DATABASE | component::REPLICA => {
            database_model(board.game, node, &probe, boost, connections)
        }

        _ => flat_component(board.game, node, &probe, &Order::indexed(), boost),
    };
    if model.utilization > 0.0 {
        1.0 / model.utilization
    } else {
        1_000.0
    }
}

#[derive(Clone, Copy, PartialEq, Eq)]
pub enum Want {
    Ledger,

    Revenue,

    Candidate,
}

pub fn solve_with(
    setup: &Setup,
    splits: &mut Splits,
    memo: &mut Memo,
    boost: Option<usize>,
    start: Option<&State>,
    passes: usize,
    want: Want,
) -> Solved {
    let board = setup.board;
    let count = board.nodes.len();
    let mut state = start.cloned().unwrap_or_default();
    state.call_latency.resize(count, [0.0; NK]);
    state.inflight.resize(count, 0.0);
    state.weights.resize(count, 1.0);
    state
        .failures
        .resize(board.design.edges.len(), [f64::NAN; NK]);
    state.task_failure.resize(count, f64::NAN);
    state.task_capacity.resize(count, f64::INFINITY);
    state.connection_used.resize(count, 0.0);
    state.nominal.resize(count, 1.0);
    state.sick.resize(count, false);
    if start.is_none() {
        for (edge, policy) in board.design.edges.iter().enumerate() {
            if policy.failure <= 0.0 || policy.retry == 0 {
                continue;
            }
            let target = board.design.nodes[policy.to as usize].type_code as usize;
            for (kind, share) in state.failures[edge].iter_mut().enumerate() {
                if crate::routing::accepts(target, kind) {
                    *share = policy.failure;
                }
            }
        }
        for slot in 0..count {
            state.nominal[slot] = probe_capacity(setup, slot, boost, &state);
        }
        state.weights.clear();
        state.weights.extend_from_slice(&state.nominal);
    } else if let Some(slot) = boost {
        state.nominal[slot] = probe_capacity(setup, slot, boost, &state);
    }

    splits.reset(board.design);

    let mut previous: Option<Pass> = None;

    let mut pending_weights = vec![1.0; count];
    let mut pending_sick: Vec<usize> = Vec::new();
    let mut pending = false;
    let mut passes_ran = 0;
    for index in 0..passes {
        if pending {
            apply(&mut state, &mut pending_weights, &mut pending_sick);
            splits.reset(board.design);
        }
        let current = forward(
            &Run {
                board,
                weights: weights_of(&state, board.game),
                call_latency: &state.call_latency,
                inflight: &state.inflight,
                connections: &state.connection_used,
                failures: &state.failures,
                task_failure: &state.task_failure,
                task_capacity: &state.task_capacity,
                boost,
            },
            splits,
        );
        passes_ran = index + 1;

        if previous
            .as_ref()
            .is_some_and(|before| pass_repeats(before, &current))
        {
            previous = Some(current);
            break;
        }

        let feeds_next_pass = !(want == Want::Candidate && index + 1 == passes);
        for (slot, node) in board.nodes.iter().enumerate() {
            let rate = ledger::sum_rates(current.rates(slot));
            pending_weights[slot] = if is_down(node) {
                0.0
            } else if rate > 0.0 {
                current
                    .models
                    .get(slot)
                    .map(|model| model.capacity)
                    .unwrap_or(state.weights[slot])
            } else {
                state.weights[slot]
            };
        }
        if feeds_next_pass {
            feed_back(board, &current, &mut state, splits, memo, index);
        }

        pending_sick.clear();
        pending_sick.extend((0..count).filter(|&slot| {
            board.nodes[slot].type_code == component::SERVER
                && ledger::database_sick(board.design, &current, board.nodes, slot)
        }));
        pending = true;
        previous = Some(current);
    }
    let current = match previous {
        Some(current) => current,
        None => {
            return Solved {
                ledger: None,
                revenue: 0.0,
                state,
                passes: passes_ran,
            };
        }
    };
    let mut tree = tree(board, &current, weights_of(&state, board.game), splits, memo);
    let revenue = ledger::revenue_of(
        board.game,
        board.demand,
        &current,
        board.nodes,
        &mut tree,
        setup.routes,
    );
    let ledger = (want == Want::Ledger).then(|| ledger::ledger_of(setup, &current, &mut tree));
    if pending {
        apply(&mut state, &mut pending_weights, &mut pending_sick);
    }
    Solved {
        ledger,
        revenue,
        state,
        passes: passes_ran,
    }
}

fn apply(state: &mut State, weights: &mut Vec<f64>, sick: &mut Vec<usize>) {
    core::mem::swap(&mut state.weights, weights);
    for slot in sick.drain(..) {
        state.sick[slot] = true;
    }
}

#[inline]
fn weights_of<'a>(state: &'a State, game: &GameCtx) -> Weights<'a> {
    Weights {
        lb_algorithms: game.has(crate::catalog::research::LB_ALGORITHMS),
        live: &state.weights,
        nominal: &state.nominal,
        sick: &state.sick,
    }
}

fn feed_back(
    board: Board,
    current: &Pass,
    state: &mut State,
    splits: &mut Splits,
    memo: &mut Memo,
    index: usize,
) {
    let count = board.nodes.len();
    let edge_count = board.design.edges.len();
    state.scratch_task_capacity.clear();
    state.scratch_task_capacity.resize(count, f64::INFINITY);
    for (slot, node) in board.nodes.iter().enumerate() {
        if node.type_code != component::WORKER {
            continue;
        }
        let utilization = current
            .models
            .get(slot)
            .map(|model| model.utilization)
            .unwrap_or(0.0);
        let offered = current.rates(slot)[NR + backend::TASK];
        if utilization > 0.0 && offered > 0.0 {
            state.scratch_task_capacity[slot] = offered / utilization;
        }
    }
    state.scratch_inflight.clear();
    state.scratch_inflight.resize(count, 0.0);
    state.scratch_latency.clear();
    state.scratch_latency.resize(count, [0.0; NK]);
    state.scratch_failures.clear();
    state.scratch_failures.resize(edge_count, [f64::NAN; NK]);
    state.scratch_task_failure.clear();
    state.scratch_task_failure.resize(count, f64::NAN);
    // The tree borrows `state`, so the buffers it would fill are taken out for the walk.
    let mut scratch_inflight = core::mem::take(&mut state.scratch_inflight);
    let mut scratch_latency = core::mem::take(&mut state.scratch_latency);
    let mut scratch_failures = core::mem::take(&mut state.scratch_failures);
    let mut scratch_task_failure = core::mem::take(&mut state.scratch_task_failure);
    let mut scratch_task_capacity = core::mem::take(&mut state.scratch_task_capacity);
    {
        let mut tree = tree(board, current, weights_of(state, board.game), splits, memo);
        let hop = hop_ms(board.game);
        for (slot, node) in board.nodes.iter().enumerate() {
            let model = current.models.get(slot);
            scratch_inflight[slot] = blend_with_last_pass(
                state.inflight[slot],
                model.map(|model| model.inflight).unwrap_or(0.0),
            );

            if !COMPONENT_STACK[node.type_code] {
                continue;
            }
            for (kind, latency) in scratch_latency[slot].iter_mut().enumerate().skip(NR) {
                if (COMPONENT_SENDS[node.type_code] >> kind) & 1 == 0 {
                    continue;
                }
                let fresh = if kind == kind::CALLOUT {
                    CALLOUT_MS
                } else {
                    tree.held(slot, kind, hop)
                };
                *latency = if index == 0 {
                    fresh
                } else {
                    blend_with_last_pass(state.call_latency[slot][kind], fresh)
                };
            }
        }

        for (slot, node) in board.nodes.iter().enumerate() {
            if node.type_code != component::WORKER
                || current
                    .tasks
                    .get(slot)
                    .is_none_or(|tasks| tasks.iter().all(|rate| *rate == 0.0))
            {
                continue;
            }
            let result = tree.outcome(slot, NR + backend::TASK);
            let fresh = (1.0 - (result.success + result.fail[crate::dist::DROPPED])).max(0.0);
            let carried = state.task_failure[slot];
            scratch_task_failure[slot] = if carried.is_nan() {
                fresh
            } else {
                blend_with_last_pass(carried, fresh)
            };
        }

        for &edge in &current.link_order {
            let policy = match board.design.edges.get(edge) {
                Some(policy) => *policy,
                None => continue,
            };
            if policy.retry == 0 {
                continue;
            }
            for kind in 0..NK {
                if current
                    .links
                    .get(edge)
                    .map(|rates| rates[kind])
                    .unwrap_or(0.0)
                    <= 0.0
                {
                    continue;
                }
                let fresh = tree.failure_on(edge, kind);
                let carried = state.failures[edge][kind];
                scratch_failures[edge][kind] = if carried.is_nan() {
                    fresh
                } else {
                    blend_with_last_pass(carried, fresh)
                };
            }
        }
    }
    state.connection_used = current
        .connections
        .iter()
        .map(|pool| pool.map(|(used, _)| used).unwrap_or(0.0))
        .collect();
    core::mem::swap(&mut state.call_latency, &mut scratch_latency);
    core::mem::swap(&mut state.inflight, &mut scratch_inflight);
    core::mem::swap(&mut state.failures, &mut scratch_failures);
    core::mem::swap(&mut state.task_failure, &mut scratch_task_failure);
    core::mem::swap(&mut state.task_capacity, &mut scratch_task_capacity);
    state.scratch_latency = scratch_latency;
    state.scratch_inflight = scratch_inflight;
    state.scratch_failures = scratch_failures;
    state.scratch_task_failure = scratch_task_failure;
    state.scratch_task_capacity = scratch_task_capacity;
}

pub fn bottleneck_of(
    setup: &Setup,
    base: &Ledger,
    base_revenue: f64,
    start: &State,
    splits: &mut Splits,
    memo: &mut Memo,
) -> Option<usize> {
    let busiest = ledger::busiest_nodes(setup.board.nodes, &base.nodes);
    let mut best: Option<usize> = None;
    let mut gain = (base_revenue * 0.01).max(0.005);
    for slot in busiest {
        let boosted = solve_with(
            setup,
            splits,
            memo,
            Some(slot),
            Some(start),
            1,
            Want::Candidate,
        );
        let revenue = boosted.revenue - base_revenue;
        if revenue > gain {
            gain = revenue;
            best = Some(slot);
        }
    }
    best
}

pub fn pass_repeats(previous: &Pass, current: &Pass) -> bool {
    if previous.models.len() != current.models.len() {
        return false;
    }
    if !near(previous.lag_ms, current.lag_ms) || !near(previous.stale_share, current.stale_share) {
        return false;
    }
    for slot in 0..current.models.len() {
        if !near_rates(previous.rates(slot), current.rates(slot)) {
            return false;
        }
        let before = previous.models.get(slot);
        let after = current.models.get(slot);
        match (before, after) {
            (None, None) => continue,
            (Some(before), Some(after)) => {
                if !near(before.capacity, after.capacity)
                    || !near(before.utilization, after.utilization)
                    || !near(before.share, after.share)
                    || !near(before.tail_p, after.tail_p)
                    || !near(before.tail_ms, after.tail_ms)
                {
                    return false;
                }
                if before.limit != after.limit {
                    return false;
                }
                if before.throttled != after.throttled || before.swapping != after.swapping {
                    return false;
                }
                if before.disk != after.disk {
                    return false;
                }
                if before.service_mask != after.service_mask {
                    return false;
                }
                for kind in 0..NK {
                    if !near(before.service_fixed[kind], after.service_fixed[kind])
                        || !near(before.service_variable[kind], after.service_variable[kind])
                    {
                        return false;
                    }
                }

                let near_gauge =
                    |was: Option<crate::model::Gauge>, is: Option<crate::model::Gauge>| match (
                        was, is,
                    ) {
                        (Some(was), Some(is)) => {
                            near(was.used, is.used) && near(was.total, is.total)
                        }
                        (was, is) => was.is_none() && is.is_none(),
                    };
                let (was, is) = (&before.resources, &after.resources);
                if !near_gauge(was.cpu_cores, is.cpu_cores)
                    || !near_gauge(was.ram_gb, is.ram_gb)
                    || !near_gauge(was.slots, is.slots)
                    || !near_gauge(was.network_kbps, is.network_kbps)
                {
                    return false;
                }
            }
            _ => return false,
        }

        if !near_rates(
            previous.tasks.get(slot).unwrap_or(&[0.0; NK]),
            current.tasks.get(slot).unwrap_or(&[0.0; NK]),
        ) {
            return false;
        }
        if !near(
            previous.hits.get(slot).copied().unwrap_or(0.0),
            current.hits.get(slot).copied().unwrap_or(0.0),
        ) {
            return false;
        }
        if !near(
            previous.stale_hits.get(slot).copied().unwrap_or(0.0),
            current.stale_hits.get(slot).copied().unwrap_or(0.0),
        ) {
            return false;
        }
        if !near(
            previous.repeated.get(slot).copied().unwrap_or(0.0),
            current.repeated.get(slot).copied().unwrap_or(0.0),
        ) {
            return false;
        }
        if !near(
            previous.drained.get(slot).copied().unwrap_or(0.0),
            current.drained.get(slot).copied().unwrap_or(0.0),
        ) {
            return false;
        }
        let was_stranded = previous.stranded.get(slot).copied().flatten();
        let is_stranded = current.stranded.get(slot).copied().flatten();
        if !near(
            was_stranded.map(|(rate, _)| rate).unwrap_or(0.0),
            is_stranded.map(|(rate, _)| rate).unwrap_or(0.0),
        ) {
            return false;
        }
        if was_stranded.map(|(_, kinds)| kinds.len()).unwrap_or(0)
            != is_stranded.map(|(_, kinds)| kinds.len()).unwrap_or(0)
        {
            return false;
        }
        let was_pool = previous.connections.get(slot).copied().flatten();
        let is_pool = current.connections.get(slot).copied().flatten();
        if !near(
            was_pool.map(|(used, _)| used).unwrap_or(0.0),
            is_pool.map(|(used, _)| used).unwrap_or(0.0),
        ) || !near(
            was_pool.map(|(_, max)| max).unwrap_or(0.0),
            is_pool.map(|(_, max)| max).unwrap_or(0.0),
        ) {
            return false;
        }
    }
    for edge in 0..current.links.len() {
        let left = previous.links.get(edge).copied().unwrap_or([0.0; NK]);
        let right = current.links.get(edge).copied().unwrap_or([0.0; NK]);
        if !near_rates(&left, &right) {
            return false;
        }
    }
    true
}

#[inline]
fn near(a: f64, b: f64) -> bool {
    if a == b {
        return true;
    }
    if !a.is_finite() || !b.is_finite() {
        return false;
    }
    let scale = a.abs().max(b.abs());
    scale == 0.0 || (a - b).abs() <= REPEAT_RELATIVE_EPSILON * scale
}

fn near_rates(a: &Rates, b: &Rates) -> bool {
    let mut left = 0;
    let mut right = 0;
    for kind in 0..NK {
        if a[kind] != 0.0 {
            left += 1;
        }
        if b[kind] != 0.0 {
            right += 1;
        }
        if !near(a[kind], b[kind]) {
            return false;
        }
    }
    left == right
}
