use crate::catalog::*;
use crate::dist::*;
use crate::model::{GameCtx, Incident, Model, Node};
use crate::pass::{Board, Pass};
use crate::routing::{amplification, Splits, Weights};

const EMPTY_STAMP: u32 = 0;
const FIRST_EPOCH: u32 = 1;
const DOWNSTREAM_BUCKETS: usize = 2;
const NO_CLUSTER: usize = usize::MAX;
const REGION_BIT_CAP: usize = 31;
const LAST_SHARD_KEY: usize = 3;
const POOLER_TRANSACTION_MODE: usize = 2;
const ALWAYS_CALLED_BACKENDS: usize = 3;
const SERIES_B_STAGE: f64 = 4.0;
const WRITE_THROUGH: &str = "through";
const WRITE_BEHIND: &str = "ahead";
const RETRY_NONE: u8 = 0;
const RETRY_ONCE: u8 = 1;
const WEAK_QUORUM_MISSED_WRITE_STALE: f64 = 0.05;
const QUORUM_STALE_CAP: f64 = 0.5;
const MULTI_CONFLICT_CAP: f64 = 0.5;

#[derive(Default)]
struct Table {
    values: Vec<Outcome>,
    stamps: Vec<u32>,
}

impl Table {
    fn grow(&mut self, len: usize) {
        if self.values.len() < len {
            self.values.resize(len, Outcome::default());
            self.stamps.resize(len, EMPTY_STAMP);
        }
    }

    #[inline]
    fn get(&self, key: usize, epoch: u32) -> Option<Outcome> {
        match self.stamps.get(key) {
            Some(&stamp) if stamp == epoch => Some(self.values[key]),
            _ => None,
        }
    }

    #[inline]
    fn put(&mut self, key: usize, epoch: u32, value: Outcome) -> Outcome {
        if let (Some(slot), Some(stamp)) = (self.values.get_mut(key), self.stamps.get_mut(key)) {
            *slot = value;
            *stamp = epoch;
        }
        value
    }
}

#[derive(Default)]
pub struct Memo {
    epoch: u32,
    outcome: Table,
    attempts: Table,
    downstream: Table,
}

impl Memo {
    fn reset(&mut self, nodes: usize, edges: usize) {
        self.outcome.grow(nodes * NK);
        self.downstream.grow(nodes * NK * DOWNSTREAM_BUCKETS);
        self.attempts.grow(edges * NK);
        self.epoch = self.epoch.wrapping_add(1);
        if self.epoch == EMPTY_STAMP {
            for table in [&mut self.outcome, &mut self.attempts, &mut self.downstream] {
                table.stamps.fill(EMPTY_STAMP);
            }
            self.epoch = FIRST_EPOCH;
        }
    }
}

pub struct Tree<'a> {
    board: Board<'a>,
    pass: &'a Pass,
    weights: Weights<'a>,
    splits: &'a mut Splits,
    memo: &'a mut Memo,
}

impl Tree<'_> {
    #[inline]
    fn slot(&self, node: usize, kind: usize) -> usize {
        node * NK + kind
    }

    #[inline]
    fn edge_slot(&self, edge: usize, kind: usize) -> usize {
        edge * NK + kind
    }
}

pub fn tree<'a>(
    board: Board<'a>,
    pass: &'a Pass,
    weights: Weights<'a>,
    splits: &'a mut Splits,
    memo: &'a mut Memo,
) -> Tree<'a> {
    memo.reset(board.design.nodes.len(), board.design.edges.len());
    Tree {
        board,
        pass,
        weights,
        splits,
        memo,
    }
}

impl<'a> Tree<'a> {
    #[inline]
    pub fn game(&self) -> &'a GameCtx {
        self.board.game
    }

    #[inline]
    pub fn own_hop(&self, node: usize, kind: usize, value: f64) -> Hop {
        let model: &Model = match self.pass.models.get(node) {
            Some(model) => model,
            None => {
                return Hop {
                    value,
                    ..Hop::default()
                }
            }
        };
        let (type_code, sampling_ms) = self
            .board
            .nodes
            .get(node)
            .map(|node| (node.type_code, node.sampling_ms))
            .unwrap_or((0, 0.0));

        let has_service_record = kind < NK && (model.service_mask >> kind) & 1 == 1;
        let (fixed, variable) = if has_service_record {
            (model.service_fixed[kind], model.service_variable[kind])
        } else {
            (COMPONENT_LATENCY[type_code], 0.0)
        };
        Hop {
            share: model.share_of(kind),
            fixed_ms: fixed + sampling_ms,
            variable_ms: variable,
            tail_p: model.tail_p,
            tail_ms: model.tail_ms,
            value,
            ..Hop::default()
        }
    }

    fn attempt(&mut self, edge: usize, kind: usize) -> Outcome {
        let slot = self.edge_slot(edge, kind);
        if let Some(memo) = self.memo.attempts.get(slot, self.memo.epoch) {
            return memo;
        }
        let Some(policy) = self.board.design.edges.get(edge).copied() else {
            return failed(STRANDED);
        };
        let wait_ms = if policy.bulkhead {
            policy.timeout.min(BULKHEAD_MS)
        } else {
            policy.timeout
        };
        let answer = timed_out(self.outcome(policy.to as usize, kind), wait_ms);
        let result = if policy.hedge { hedged(answer) } else { answer };
        self.memo.attempts.put(slot, self.memo.epoch, result)
    }

    fn call(&mut self, edge: usize, kind: usize) -> Outcome {
        let policy = match self.board.design.edges.get(edge) {
            Some(policy) => *policy,
            None => return failed(STRANDED),
        };
        if policy.open {
            return failed(REFUSED);
        }
        let once = self.attempt(edge, kind);
        let again = match policy.retry {
            RETRY_NONE => return once,
            RETRY_ONCE => retried(once, policy.timeout),
            _ => backed_off(once, policy.timeout, RETRY_BUDGET),
        };

        let timed_out_share = if once.success < 1.0 {
            once.fail[TIMEOUT] / (1.0 - once.success)
        } else {
            0.0
        };
        let duplicate_charge_share = if again.success > 0.0 {
            ((again.success - once.success).max(0.0) / again.success) * timed_out_share
        } else {
            0.0
        };
        let charge_without_idempotency = kind == kind::CHARGE
            && !(self.board.game.has(research::IDEMPOTENCY_KEYS)
                && self.board.game.fixed(fix::IDEMPOTENCY_KEYS));
        if charge_without_idempotency && duplicate_charge_share > 0.0 {
            return fail_some(again, duplicate_charge_share, DUPLICATE);
        }
        again
    }

    pub fn failure_on(&mut self, edge: usize, kind: usize) -> f64 {
        1.0 - self.attempt(edge, kind).success
    }

    pub fn over_budget_on(&mut self, edge: usize, kind: usize) -> f64 {
        let policy = match self.board.design.edges.get(edge) {
            Some(policy) => *policy,
            None => return 0.0,
        };
        let (from, to) = (policy.from as usize, policy.to as usize);
        if policy.open || self.partitioned(from, to) {
            return 0.0;
        }
        let wait_ms = if policy.bulkhead {
            policy.timeout.min(BULKHEAD_MS)
        } else {
            policy.timeout
        };
        let answer = self.outcome(to, kind);
        answer.success * slower_than(&answer, wait_ms)
    }

    pub fn latency(&mut self, edge: usize, kind: usize) -> Outcome {
        let endpoint = match self.board.design.edges.get(edge) {
            Some(policy) => (policy.from as usize, policy.to as usize),
            None => return failed(STRANDED),
        };
        let (from, to) = endpoint;
        if self.partitioned(from, to) {
            return failed(TIMEOUT);
        }
        let extra_ms = self.reach_ms(from, to);
        let answer = self.outcome(to, kind);
        if extra_ms > 0.0 {
            through_one(hop(extra_ms, 0.0), answer, false)
        } else {
            answer
        }
    }

    fn partitioned(&self, from: usize, to: usize) -> bool {
        if self.board.game.incident != Some(Incident::Partition) {
            return false;
        }
        let (source, target) = (&self.board.nodes[from], &self.board.nodes[to]);
        source.region != target.region
            && source.type_code != component::USERS
            && !COMPONENT_GLOBAL[source.type_code]
            && !COMPONENT_GLOBAL[target.type_code]
    }

    fn reach_ms(&self, from: usize, to: usize) -> f64 {
        self.place_ms(from, to) + self.mesh_ms(from)
    }

    fn placed(&mut self, edge: usize, kind: usize) -> Outcome {
        let (from, to) = match self.board.design.edges.get(edge) {
            Some(policy) => (policy.from as usize, policy.to as usize),
            None => return failed(STRANDED),
        };

        if self.partitioned(from, to) {
            return failed(TIMEOUT);
        }
        let extra_ms = self.reach_ms(from, to);
        let answer = self.call(edge, kind);
        if extra_ms > 0.0 {
            through_one(hop(extra_ms, 0.0), answer, false)
        } else {
            answer
        }
    }

    pub fn place_ms(&self, from: usize, to: usize) -> f64 {
        let source = match self.board.nodes.get(from) {
            Some(node) => node,
            None => return 0.0,
        };
        let target = match self.board.nodes.get(to) {
            Some(node) => node,
            None => return 0.0,
        };
        if COMPONENT_GLOBAL[source.type_code] || COMPONENT_GLOBAL[target.type_code] {
            return 0.0;
        }

        let target_is_local_quorum = target.type_code == component::WIDE
            && target.local_region_bits >> source.region.min(REGION_BIT_CAP) & 1 == 1;
        if target_is_local_quorum {
            return 0.0;
        }
        if source.region != target.region {
            return if source.type_code == component::USERS {
                user_rtt_ms(self.board.game, source.region, target.region)
            } else {
                REGION_RTT[source.region.min(REGIONS.len() - 1)]
                    [target.region.min(REGIONS.len() - 1)]
            };
        }
        zone_ms(source, target)
    }

    #[inline]
    fn mesh_ms(&self, node: usize) -> f64 {
        if self
            .board
            .nodes
            .get(node)
            .map(|node| node.mesh)
            .unwrap_or(false)
        {
            MESH_HOP_MS
        } else {
            0.0
        }
    }

    pub fn downstream(&mut self, node: usize, kind: usize, extra_hop_ms: f64) -> Outcome {
        if kind == kind::CALLOUT {
            return callout_outcome();
        }
        let pays_extra_hop = extra_hop_ms != 0.0;
        let bucket = if pays_extra_hop { 1 } else { 0 };
        let slot = self.slot(node, kind) * DOWNSTREAM_BUCKETS + bucket;
        if let Some(memo) = self.memo.downstream.get(slot, self.memo.epoch) {
            return memo;
        }
        let split = self
            .splits
            .range(self.board.design, node, kind, &self.weights);
        let total: f64 = split.clone().map(|index| self.splits.pair(index).1).sum();

        let has_targets = !split.is_empty();
        let mixed = match Blend::new(total).filter(|_| has_targets) {
            Some(mut mix) => {
                for index in split {
                    let (edge, weight) = self.splits.pair(index);
                    let answer = self.placed(edge as usize, kind);
                    mix.add(&answer, weight);
                }
                mix.finish()
            }
            None => {
                return self
                    .memo
                    .downstream
                    .put(slot, self.memo.epoch, failed(STRANDED))
            }
        };
        let result = if extra_hop_ms > 0.0 {
            through_one(hop(extra_hop_ms, 0.0), mixed, false)
        } else {
            mixed
        };
        self.memo.downstream.put(slot, self.memo.epoch, result)
    }

    pub fn held(&mut self, node: usize, kind: usize, extra_hop_ms: f64) -> f64 {
        let split = self
            .splits
            .range(self.board.design, node, kind, &self.weights);
        let mut total = 0.0;
        for index in split {
            let (edge, weight) = self.splits.pair(index);
            let edge = edge as usize;
            let policy = match self.board.design.edges.get(edge) {
                Some(policy) => *policy,
                None => continue,
            };
            if policy.open {
                continue;
            }
            let attempts_per_call = if policy.retry == RETRY_NONE {
                1.0
            } else {
                amplification(&policy, self.failure_on(edge, kind))
            };
            let wait_ms = if policy.bulkhead {
                policy.timeout.min(BULKHEAD_MS)
            } else {
                policy.timeout
            };
            let hedge_load_factor = if policy.hedge { 1.0 + HEDGE_LOAD } else { 1.0 };
            let answer = self.outcome(policy.to as usize, kind);
            let each_ms = held_for(&answer, wait_ms)
                + extra_hop_ms
                + self.place_ms(node, policy.to as usize)
                + self.mesh_ms(node);
            total += weight * attempts_per_call * hedge_load_factor * wait_ms.min(each_ms);
        }
        total
    }

    pub fn outcome(&mut self, node: usize, kind: usize) -> Outcome {
        let slot = self.slot(node, kind);
        if let Some(memo) = self.memo.outcome.get(slot, self.memo.epoch) {
            return memo;
        }
        let game_node = match self.board.nodes.get(node) {
            Some(game_node) => game_node,
            None => return failed(STRANDED),
        };

        let certificate_expired = game_node
            .cert_expires_at_seconds
            .map(|until| self.board.game.time >= until)
            .unwrap_or(false);
        let result = if game_node.down {
            let down_cause = if game_node.down_oom { OOM } else { DOWN };
            failed(down_cause)
        } else if certificate_expired {
            failed(DOWN)
        } else {
            let answer = self.rule(node, kind);
            let game = self.board.game;

            let leap_second_here = game.incident == Some(Incident::LeapSecond)
                && game
                    .incident_region
                    .is_some_and(|region| region == game_node.region);
            let answer = if leap_second_here {
                fail_some(
                    through_one(hop(CLOCK_SKEW_MS, 0.0), answer, false),
                    CLOCK_SKEW_LOSS,
                    TIMEOUT,
                )
            } else {
                answer
            };

            let chaos_target_here = game.chaos_target == Some(node);
            if chaos_target_here {
                fail_some(answer, CHAOS_FAILURE, REFUSED)
            } else {
                answer
            }
        };
        self.memo.outcome.put(slot, self.memo.epoch, result)
    }

    fn site_unreachable(&self) -> bool {
        let game = self.board.game;
        matches!(game.incident, Some(Incident::Bgp))
            || (game.incident == Some(Incident::Certificate) && !game.any_certificate_issued)
    }

    fn first_provider_outage_unbacked(&self, node: usize) -> bool {
        self.board.game.incident == Some(Incident::PspOutage)
            && !self.board.nodes[node].second_provider
    }

    fn rule(&mut self, node: usize, kind: usize) -> Outcome {
        let type_code = match self.board.nodes.get(node) {
            Some(game_node) => game_node.type_code,
            None => return failed(STRANDED),
        };
        match type_code {
            component::USERS if self.site_unreachable() => failed(DOWN),
            component::USERS | component::LB | component::DNS | component::CDC => {
                self.relay(node, kind)
            }
            component::POOLER => {
                let mode = self.board.nodes[node].pooler_mode;
                if mode == POOLER_TRANSACTION_MODE && kind == kind::Q_TX {
                    return failed(REFUSED);
                }
                let relayed = self.relay(node, kind);
                let crashes = if mode != 0 && !self.board.game.fixed(fix::SESSION_STATE) {
                    SESSION_STATE_CRASHES
                } else {
                    0.0
                };
                fail_some(relayed, crashes, CRASH)
            }
            component::DATABASE | component::REPLICA => self.database(node, kind),
            component::SERVER
                if !crate::routing::serves(&self.board.design.nodes[node], kind) =>
            {
                failed(MISROUTED)
            }
            component::SERVER => self.answer_calls(node, kind),

            component::FN if kind == kind::JOB => {
                let export_ms = self.board.game.data_gb * EXPORT_MS_PER_GB;
                if export_ms > FUNCTION_LIMIT_MS {
                    return failed(TIMEOUT);
                }
                let own = self.answer_calls(node, kind);
                through(hop(export_ms, 0.0), &[(own, 1.0)], false)
            }
            component::FN => self.answer_calls(node, kind),

            component::PSP if self.first_provider_outage_unbacked(node) => failed(UPSTREAM),
            component::AUTH
            | component::MSGP
            | component::WAREHOUSE
            | component::PSP
            | component::DSQL => through(self.own_hop(node, kind, 1.0), &[], false),

            component::LLM => through(
                Hop {
                    cause: THROTTLED,
                    ..self.own_hop(node, kind, 1.0)
                },
                &[],
                false,
            ),
            component::STORAGE => self.storage(node, kind),
            component::GPU => self.gpu(node, kind),
            component::SEARCH => self.search(node, kind),
            component::WIDE => self.wide(node, kind),
            component::QUEUE => self.queue(node, kind),
            component::LOG => self.stream(node, kind),
            component::CACHE => self.cache(node, kind),

            component::WAF => {
                let Some(game_node) = self.board.nodes.get(node).copied() else {
                    return failed(STRANDED);
                };
                let stops = crate::flat::Waf::of(&game_node, self.board.game).stops(kind);
                fail_some(self.relay(node, kind), stops, BLOCKED)
            }
            component::WORKER => self.worker(node, kind),
            component::CDN => self.cdn(node, kind),

            component::GW => {
                let kept = crate::pass::gateway_kept_share(
                    self.board.nodes,
                    &self.pass.arriving,
                    &self.pass.order,
                );
                fail_some(self.relay(node, kind), 1.0 - kept, THROTTLED)
            }
            component::WS => self.hub(node, kind),
            component::EDGE => {
                if !crate::pass::edge_runs(&self.board.nodes[node]) {
                    failed(REFUSED)
                } else if !crate::pass::edge_fits(self.board.code.node(node), kind) {
                    failed(TIMEOUT)
                } else {
                    self.answer_calls(node, kind)
                }
            }

            component::DOC => {
                let reply = through(self.own_hop(node, kind, 1.0), &[], false);
                if kind == kind::Q_TX && !self.board.nodes[node].transactions {
                    fail_some(reply, DOC_PARTIAL, DUPLICATE)
                } else {
                    reply
                }
            }

            component::VEC => {
                let miss = 1.0 - VEC_INDEXES_RECALL[self.board.nodes[node].index_type];
                Outcome {
                    stale: if kind == kind::Q_VECTOR { miss } else { 0.0 },
                    ..through(self.own_hop(node, kind, 1.0), &[], false)
                }
            }

            _ => failed(STRANDED),
        }
    }

    fn hub(&mut self, node: usize, kind: usize) -> Outcome {
        let game_node = self.board.nodes[node];
        let game = self.board.game;

        if RUNTIME_CONNECTION_KB[game_node.runtime] < 0.0 {
            return failed(REFUSED);
        }
        let incident_here = game.incident_node == node;

        let throttled =
            incident_here && game.incident == Some(Incident::Reconnect) && game.incident_throttled;
        let reconnect_herd = game_node.warming && !game_node.backoff && !throttled;
        let split_loss = if incident_here && game.incident == Some(Incident::SplitBrain) {
            game.runtime_failure
        } else {
            0.0
        };
        let own = self.own_hop(
            node,
            kind,
            if game_node.presence {
                PRESENCE_VALUE
            } else {
                1.0
            },
        );

        let refused = if reconnect_herd {
            HERD_REFUSED * if game_node.pinned { STICKY_HERD } else { 1.0 }
        } else {
            0.0
        };
        fail_some(
            fail_some(through(own, &[], false), split_loss, STALE),
            refused,
            REFUSED,
        )
    }

    fn stream(&mut self, node: usize, kind: usize) -> Outcome {
        let game_node = self.board.nodes[node];
        let own = self.own_hop(node, kind, 1.0);

        if self.downstream(node, kind, 0.0).fail[STRANDED] >= 1.0 {
            return failed(STRANDED);
        }
        let appended = through(
            Hop {
                fixed_ms: own.fixed_ms + BACKLOG_MS * game_node.depth,
                ..own
            },
            &[],
            false,
        );
        let rates = self.pass.rates(node);
        let inflow = rates[NR + backend::TASK] + rates[kind::CHANGE];

        let lag_seconds = if inflow > 0.0 {
            game_node.depth / inflow
        } else {
            0.0
        };
        let expired = if lag_seconds > game_node.retain && lag_seconds > 0.0 {
            1.0 - game_node.retain / lag_seconds
        } else {
            0.0
        };
        let unordered = if game_node.keyed {
            0.0
        } else {
            1.0 - 1.0 / game_node.partitions.floor().max(1.0)
        };
        fail_some(fail_some(appended, expired, DROPPED), unordered, STALE)
    }

    fn cdn(&mut self, node: usize, kind: usize) -> Outcome {
        let game_node = self.board.nodes[node];
        let game = self.board.game;
        let hit = crate::flat::cdn_hit(game, &game_node, kind);
        if hit <= 0.0 {
            return self.relay(node, kind);
        }

        let stale_after_deploy = if kind == kind::PAGE && game.time < game_node.stale_until {
            STALE_AFTER_DEPLOY
        } else {
            0.0
        };
        let down = self.downstream(node, kind, 0.0);
        let mixed = blend(&[
            (
                Outcome {
                    stale: stale_after_deploy,
                    ..answered(0.0, 0.0)
                },
                hit,
            ),
            (down, 1.0 - hit),
        ]);
        let own = self.own_hop(node, kind, 1.0);
        match mixed {
            Some(mixed) => through(own, &[(mixed, 1.0)], false),
            None => through(own, &[], false),
        }
    }

    fn cache(&mut self, node: usize, kind: usize) -> Outcome {
        let Some(game_node) = self.board.nodes.get(node).copied() else {
            return failed(STRANDED);
        };
        let own = self.own_hop(node, kind, 1.0);
        if kind == kind::CHANGE {
            return through(own, &[], false);
        }
        let strategy = crate::flat::cache::strategy(self.board.game, &game_node);
        let write = CACHE_STRATEGIES_WRITE[strategy];
        let call_hop_ms = hop_ms(self.board.game);

        if kind == kind::Q_WRITE && write == WRITE_THROUGH {
            let stored = self.downstream(node, kind, call_hop_ms);
            return through(
                Hop {
                    fixed_ms: own.fixed_ms + CACHE_STRATEGIES_WRITE_MS[strategy],
                    ..own
                },
                &[(stored, 1.0)],
                false,
            );
        }
        if kind == kind::Q_WRITE && write == WRITE_BEHIND {
            return through(own, &[], false);
        }
        if kind != kind::Q_READ {
            return self.relay(node, kind);
        }
        let hit = self.pass.hits.get(node).copied().unwrap_or(0.0);
        let stale = self.pass.stale_hits.get(node).copied().unwrap_or(0.0);
        let missed = self.downstream(node, kind, call_hop_ms + CACHE_STRATEGIES_LOAD_MS[strategy]);
        match blend(&[
            (
                Outcome {
                    stale,
                    ..answered(0.0, 0.0)
                },
                hit,
            ),
            (missed, 1.0 - hit),
        ]) {
            Some(mixed) => through(own, &[(mixed, 1.0)], false),
            None => through(own, &[], false),
        }
    }

    fn queue(&mut self, node: usize, kind: usize) -> Outcome {
        let Some(game_node) = self.board.nodes.get(node).copied() else {
            return failed(STRANDED);
        };
        let own = self.own_hop(node, kind, 1.0);

        if self.downstream(node, kind, 0.0).fail[STRANDED] >= 1.0 {
            return failed(STRANDED);
        }
        let enqueued = through(
            Hop {
                fixed_ms: own.fixed_ms + BACKLOG_MS * game_node.depth,
                ..own
            },
            &[],
            false,
        );

        if game_node.max_length <= 0.0 || game_node.depth < game_node.max_length {
            return enqueued;
        }
        let inflow = self.pass.rates(node)[NR + backend::TASK];
        let drained = self.pass.drained.get(node).copied().unwrap_or(0.0);
        if inflow > 0.0 {
            fail_some(enqueued, (1.0 - drained / inflow).max(0.0), DROPPED)
        } else {
            enqueued
        }
    }

    fn worker(&mut self, node: usize, kind: usize) -> Outcome {
        let Some(game_node) = self.board.nodes.get(node).copied() else {
            return failed(STRANDED);
        };
        let mix = crate::pass::task_mix_of(self.board.game, &self.pass.tasks, node);
        let mut calls = [0.0f64; NB];
        for (origin, &share) in mix[..NR].iter().enumerate() {
            if share <= 0.0 {
                continue;
            }
            let each = crate::pass::async_calls_of(self.board.game, origin);
            for (call, made) in calls.iter_mut().zip(&each[NR..]) {
                *call += share * made;
            }
        }
        let own = self.own_hop(node, kind, 1.0);
        let call_hop_ms = hop_ms(self.board.game);
        let mut entries = [(Outcome::default(), 0.0); NB];
        let mut made = 0;
        for (backend, &count) in calls.iter().enumerate() {
            if count > 0.0 {
                entries[made] = (self.downstream(node, NR + backend, call_hop_ms), count);
                made += 1;
            }
        }

        let origin_bits = mix[..NR]
            .iter()
            .enumerate()
            .filter(|(_, share)| **share > 0.0)
            .fold(0u64, |bits, (origin, _)| bits | 1 << origin);
        let crashes = self.code_crashes(&game_node, origin_bits);
        fail_some(through(own, &entries[..made], false), crashes, CRASH)
    }

    fn storage(&mut self, node: usize, kind: usize) -> Outcome {
        let own = through(self.own_hop(node, kind, 1.0), &[], false);
        if kind != kind::BLOB_GET {
            return own;
        }
        let archived = self
            .board
            .nodes
            .get(node)
            .map(|node| node.archived_share)
            .unwrap_or(0.0);
        fail_some(own, archived, TIMEOUT)
    }

    fn gpu(&mut self, node: usize, kind: usize) -> Outcome {
        let Some(game_node) = self.board.nodes.get(node).copied() else {
            return failed(STRANDED);
        };
        let need = GPU_MODELS_GB[game_node.gpu_model] * GPU_PRECISIONS_MEMORY[game_node.precision]
            + GPU_CACHE_GB * game_node.batch;
        let held = GPU_TYPES_GB[game_node.gpu] * crate::model::flat_scale(game_node.size);
        if need > held {
            return failed(OOM);
        }
        let value =
            GPU_PRECISIONS_VALUE[game_node.precision] * GPU_MODELS_VALUE[game_node.gpu_model];
        through(self.own_hop(node, kind, value), &[], false)
    }

    fn search(&mut self, node: usize, kind: usize) -> Outcome {
        let own = through(self.own_hop(node, kind, 1.0), &[], false);
        if kind != kind::Q_SEARCH {
            return own;
        }
        let Some(game_node) = self.board.nodes.get(node).copied() else {
            return failed(STRANDED);
        };
        let game = self.board.game;

        let mut diverged = 0.0;
        if game.stage >= SERIES_B_STAGE {
            let fed_by_changes = self.pass.rates(node)[kind::CHANGE] > 0.0;
            let mut cdcs = 0;
            let mut share = 1.0f64;
            if fed_by_changes {
                for (slot, cdc) in self.board.nodes.iter().enumerate() {
                    if cdc.type_code == component::CDC && !cdc.down {
                        cdcs += 1;
                        share = share.min(
                            self.pass
                                .models
                                .get(slot)
                                .map(|model| model.share)
                                .unwrap_or(0.0),
                        );
                    }
                }
            }
            diverged = if cdcs > 0 {
                CDC_LAG_STALE + (1.0 - share) * CDC_DROP_STALE
            } else if game.has(research::OUTBOX) {
                OUTBOX_STALE
            } else {
                DUAL_WRITE_STALE
            };
        }

        let variant = game_node.search_variant;
        let relevance =
            SEARCH_VARIANTS_CAP[variant].min(game.users * SEARCH_VARIANTS_RELEVANCE[variant]);
        let stale = SEARCH_REFRESH_STALE[crate::flat::refresh_row(&game_node)]
            .max(diverged)
            .max(relevance);
        Outcome { stale, ..own }
    }

    fn wide(&mut self, node: usize, kind: usize) -> Outcome {
        use crate::flat::{quorum_n, quorum_r, quorum_w, split_work};
        let Some(game_node) = self.board.nodes.get(node).copied() else {
            return failed(STRANDED);
        };
        let n = quorum_n(&game_node);
        let lost_replicas = if game_node.lost_replicas > 0.0 {
            1.0
        } else {
            0.0
        };
        let replicas_needed = if kind == kind::Q_READ {
            quorum_r(&game_node)
        } else {
            quorum_w(&game_node)
        };
        if replicas_needed > n - lost_replicas {
            return failed(REFUSED);
        }
        let reply = through(self.own_hop(node, kind, 1.0), &[], false);

        if kind == kind::Q_TX {
            return fail_some(
                Outcome {
                    stale: WIDE_TX_STALE,
                    ..reply
                },
                WIDE_TX_DUPLICATE,
                DUPLICATE,
            );
        }
        if kind != kind::Q_READ {
            return reply;
        }
        let (reads, writes) = split_work(self.pass.rates(node));
        let write_share = if reads + writes > 0.0 {
            writes / (reads + writes)
        } else {
            0.0
        };
        let (r, w) = (quorum_r(&game_node), quorum_w(&game_node));

        let quorums_overlap = r + w > n;
        let quorum_stale = if quorums_overlap {
            0.0
        } else {
            let missed = (n - w) / n;
            (WIDE_STALE * write_share * missed * (2.0 / (r + 1.0))
                + WEAK_QUORUM_MISSED_WRITE_STALE * missed)
                .min(QUORUM_STALE_CAP)
        };

        let regions = self.board.game.spread_region_bits;
        let spread_stale = if game_node.spread && regions > 1.0 {
            WIDE_SPREAD_LAG_STALE * (1.0 - 1.0 / regions) * write_share
        } else {
            0.0
        };
        Outcome {
            stale: (quorum_stale + spread_stale).min(1.0),
            ..reply
        }
    }

    fn relay(&mut self, node: usize, kind: usize) -> Outcome {
        let own = self.own_hop(node, kind, 1.0);
        let down = self.downstream(node, kind, 0.0);
        through_one(own, down, false)
    }

    fn database(&mut self, node: usize, kind: usize) -> Outcome {
        let game_node = match self.board.nodes.get(node) {
            Some(game_node) => *game_node,
            None => return failed(STRANDED),
        };
        let incident = if self.board.game.incident_node == node {
            self.board.game.incident
        } else {
            None
        };
        let writes = kind == kind::Q_WRITE || kind == kind::Q_TX;
        match incident {
            Some(Incident::DiskFull) if writes || kind == kind::BLOB_PUT => return failed(REFUSED),

            Some(Incident::MigrationLock) if writes => return failed(TIMEOUT),

            Some(Incident::AccidentalDelete) if writes || kind == kind::Q_READ => {
                return failed(REFUSED)
            }
            _ => {}
        }

        let is_database = game_node.type_code == component::DATABASE;
        if is_database && writes && game_node.sync_stalled {
            return failed(TIMEOUT);
        }
        let refused = match self.pass.connections.get(node).copied().flatten() {
            Some((used, max)) if used > max && used > 0.0 => 1.0 - max / used,
            _ => 0.0,
        };

        let reads_materialized_view = kind == kind::Q_SCAN
            && game_node.materialized
            && self.board.game.has(research::PRECOMPUTE);
        let stale_scan = if reads_materialized_view {
            MATERIALIZED_STALE
        } else {
            0.0
        };
        let async_replica_read = game_node.type_code == component::REPLICA
            && kind == kind::Q_READ
            && !game_node.synchronous_replica;
        let replica_stale = if async_replica_read {
            self.pass.stale_share
        } else {
            0.0
        };
        let mut reply = Outcome {
            success: 1.0 - refused,
            value: 1.0,
            stale: replica_stale.max(stale_scan),
            ..Outcome::default()
        };
        reply.fail[REFUSED] = refused;
        let own = through(self.own_hop(node, kind, 1.0), &[(reply, 1.0)], false);

        let multi_leader_write = is_database
            && (writes || kind == kind::BLOB_PUT)
            && game_node.topology == crate::model::topology::MULTI
            && game_node.databases_in_group > 1.0;
        if multi_leader_write {
            let conflict =
                (MULTI_CONFLICT * (game_node.databases_in_group - 1.0)).min(MULTI_CONFLICT_CAP);
            return fail_some(own, conflict, REFUSED);
        }

        if kind == kind::Q_TX {
            let sharded = is_database && game_node.topology == crate::model::topology::SHARDED;
            let logical = crate::database::sharding_of(&game_node);
            let shards = logical.shards
                * if sharded {
                    game_node.databases_in_group.max(1.0)
                } else {
                    1.0
                };
            let cross = if shards > 1.0 {
                SHARD_CROSS[game_node.shard_key.min(LAST_SHARD_KEY)] * (1.0 - 1.0 / shards)
            } else {
                0.0
            };
            let failure = cross * DISTRIBUTED_TX_FAILURE * shards;
            return fail_some(own, failure, TIMEOUT);
        }
        own
    }

    fn answer_calls(&mut self, node: usize, kind: usize) -> Outcome {
        let game_node = match self.board.nodes.get(node) {
            Some(game_node) => *game_node,
            None => return failed(STRANDED),
        };
        if kind >= NR {
            return failed(STRANDED);
        }

        let served = self.own_hop(
            node,
            kind,
            FRAMEWORK_VALUE[game_node.framework][kind] * ai_value(&game_node, kind),
        );

        let offloaded = self
            .board
            .flags
            .get(node)
            .map(|flags| flags.offloaded)
            .unwrap_or(false);
        let own = Hop {
            fixed_ms: served.fixed_ms
                + crate::server::transfer_ms(&game_node, kind, offloaded)
                    * self.board.game.payload[kind],
            ..served
        };

        if kind == kind::RT && RUNTIME_CONNECTION_KB[game_node.runtime] < 0.0 {
            return failed(REFUSED);
        }
        let crashes = self.code_crashes(&game_node, 1 << kind);
        if game_node.local_db {
            return fail_some(through(own, &[], false), crashes, CRASH);
        }
        let calls = self.board.code.node(node).calls[kind];
        let call_hop_ms = hop_ms(self.board.game);

        let ryw = game_node.ryw && self.board.game.has(research::RYW_ROUTING);
        let mut entries = [(Outcome::default(), 0.0); NB];
        let mut made = 0;
        for (backend, &count) in calls.iter().enumerate() {
            if backend < ALWAYS_CALLED_BACKENDS || count > 0.0 {
                let mut outcome = self.downstream(node, NR + backend, call_hop_ms);
                let reads_primary = ryw && backend == backend::Q_READ;
                if reads_primary && outcome.stale > 0.0 {
                    // A leaderless store has no primary to route a read to, so its stale
                    // share stays; only the share from stores with a primary is routed.
                    let leaderless = self.leaderless_stale(node, NR + backend).min(outcome.stale);
                    let routed = outcome.stale - leaderless;
                    outcome.stale = leaderless
                        + if kind == kind::BUY {
                            0.0
                        } else {
                            routed * crate::extra::READ_YOUR_WRITES_STALE_SHARE
                        };
                }
                entries[made] = (outcome, count);
                made += 1;
            }
        }

        let stale_counts = kind == kind::READ || kind == kind::BUY || kind == kind::SEARCH;
        let relayed = fail_some(through(own, &entries[..made], stale_counts), crashes, CRASH);

        if self.board.game.incident == Some(Incident::Mtu) && kind == kind::UPLOAD {
            fail_some(relayed, MTU_LOSS, TIMEOUT)
        } else {
            relayed
        }
    }

    /// The stale share `node`'s calls of `kind` get from the Wide-column Stores it links to.
    fn leaderless_stale(&mut self, node: usize, kind: usize) -> f64 {
        let split = self
            .splits
            .range(self.board.design, node, kind, &self.weights);
        let mut total = 0.0;
        let mut stale = 0.0;
        for index in split {
            let (edge, weight) = self.splits.pair(index);
            total += weight;
            let to = match self.board.design.edges.get(edge as usize) {
                Some(policy) => policy.to as usize,
                None => continue,
            };
            let leaderless = self
                .board
                .nodes
                .get(to)
                .map(|target| target.type_code == component::WIDE)
                .unwrap_or(false);
            if leaderless {
                stale += self.placed(edge as usize, kind).stale * weight;
            }
        }
        if total > 0.0 {
            stale / total
        } else {
            0.0
        }
    }

    fn code_crashes(&self, node: &Node, kinds: u64) -> f64 {
        let game = self.board.game;

        let clustered = node.cluster != NO_CLUSTER;
        let deploy = if game.deploy_kinds & kinds != 0 {
            game.deploy_share * if clustered { ROLLOUT_SHARE } else { 1.0 }
        } else {
            0.0
        };
        let upgrade = if game.incident == Some(Incident::ClusterUpgrade)
            && clustered
            && node.cluster == game.incident_node
        {
            UPGRADE_CRASHES
        } else {
            0.0
        };
        let runtime = if game.incident_node == node.id {
            game.runtime_failure
        } else {
            0.0
        };
        let bugs = if node.buggy { MIGRATION_BUGS } else { 0.0 };
        ((deploy + upgrade + runtime + bugs) * node.blast).min(1.0)
    }
}

fn callout_outcome() -> Outcome {
    fail_some(
        through(hop(CALLOUT_MS / 2.0, CALLOUT_MS / 2.0), &[], false),
        CALLOUT_FAILURE,
        UPSTREAM,
    )
}

#[inline]
fn zone_ms(from: &Node, to: &Node) -> f64 {
    let zoned = |node: &Node| {
        let spread_across_regions =
            node.spread && matches!(node.type_code, component::WIDE | component::DSQL);
        COMPONENT_LIMITING[node.type_code]
            && !COMPONENT_FIXED[node.type_code]
            && !COMPONENT_SPANS_ZONES[node.type_code]
            && !spread_across_regions
    };
    if zoned(from) && zoned(to) && from.zone != to.zone {
        CROSS_ZONE_MS
    } else {
        0.0
    }
}

#[inline]
pub fn hop_ms(game: &GameCtx) -> f64 {
    HOP_MS
        + if game.has(research::KEEPALIVE) {
            0.0
        } else {
            HANDSHAKE_MS
        }
}

pub fn user_rtt_ms(game: &GameCtx, from: usize, to: usize) -> f64 {
    let a = from.min(REGIONS.len() - 1);
    let b = to.min(REGIONS.len() - 1);
    let rtt_ms = REGION_RTT[a][b] * USER_ROUND_TRIPS;
    if rtt_ms <= 0.0 {
        return rtt_ms;
    }
    let cut_ms = if game.has(research::HTTP3) {
        rtt_ms * (1.0 - HTTP3_CUT)
    } else {
        rtt_ms
    };
    if game.has(research::ANYCAST) {
        (cut_ms - ANYCAST_MS).max(0.0)
    } else {
        cut_ms
    }
}

fn ai_value(node: &Node, kind: usize) -> f64 {
    let Some(recall) = node.vec_recall.filter(|_| kind == kind::AI) else {
        return 1.0;
    };
    let python_ml =
        RUNTIME_LANGUAGE[node.runtime] == language::PYTHON && node.runtime != runtime::PYPY;
    let ml_bonus = if python_ml { ML_AI_BONUS } else { 1.0 };
    (1.0 + (VEC_AI_LIFT - 1.0) * recall) * ml_bonus
}
