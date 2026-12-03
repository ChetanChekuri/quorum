use crate::catalog::*;
use crate::model::{
    bit_set, flat_scale, grown, wait_for, GameCtx, Incident, Limit, Model, Node, Order, Rates,
    KB_PER_GB,
};

const DOC_FIXED_MS: f64 = 3.0;
pub fn flat_model(
    capacity: f64,
    arriving: &Rates,
    order: &Order,
    fixed_ms: f64,
    variable_ms: f64,
    boost: f64,
) -> Model {
    let rate = order.sum(arriving);
    let utilization = if capacity.is_infinite() {
        0.0
    } else {
        rate / (capacity * boost)
    };
    let share = if utilization > 1.0 {
        1.0 / utilization
    } else {
        1.0
    };
    let wait = wait_for(variable_ms, utilization, 1.0);
    let mut service_fixed = [0.0f64; NK];
    let mut service_variable = [0.0f64; NK];

    let mut service_mask = 0u64;
    for kind in order.iter() {
        service_mask |= 1u64 << kind;
        service_fixed[kind] = fixed_ms;
        service_variable[kind] = variable_ms + wait;
    }
    Model {
        utilization,
        share,
        capacity: capacity * boost,
        limit: if utilization <= 0.0 {
            Limit::None
        } else {
            Limit::Throughput
        },
        service_fixed,
        service_variable,
        service_mask,
        tail_p: 0.0,
        tail_ms: 0.0,
        processes: 0.0,
        inflight: 0.0,
        ..Model::default()
    }
}
pub fn flat_component(
    game: &GameCtx,
    node: &Node,
    rates: &Rates,
    order: &Order,
    boost: f64,
) -> Model {
    let scale = flat_scale(node.size);
    let flat = |capacity: f64, fixed_ms: f64, variable_ms: f64| {
        flat_model(capacity, rates, order, fixed_ms, variable_ms, boost)
    };

    let unlimited = |fixed_ms: f64, variable_ms: f64| {
        flat_model(f64::INFINITY, rates, order, fixed_ms, variable_ms, 1.0)
    };
    match node.type_code {
        component::USERS => unlimited(30.0, 0.0),
        component::DNS => unlimited(0.0, 0.0),
        component::AUTH => unlimited(120.0, 15.0),
        component::WAREHOUSE => unlimited(1_500.0, 200.0),
        component::LB => flat(
            FLAT_CAPACITY[component::LB]
                * scale
                * if node.variant == 1 { L4_CAPACITY } else { 1.0 }
                * if node.policy == 3 && game.has(research::LB_ALGORITHMS) {
                    P2C_CAPACITY
                } else {
                    1.0
                },
            if node.variant == 1 { L4_MS } else { 1.0 },
            0.1,
        ),
        component::POOLER => flat(FLAT_CAPACITY[component::POOLER] * scale, 0.3, 0.0),

        component::CDC => flat(
            CDC_RATE * scale,
            CDC_MS
                * if game.data_staffed {
                    DATA_TEAM_LAG
                } else {
                    1.0
                },
            0.05,
        ),
        component::MSGP => flat(MSGP_RATE * scale, 100.0, 10.0),
        component::PSP => {
            let slow = if game.incident == Some(Incident::DoubleCharge) {
                SLOW_CHARGE_MS
            } else {
                0.0
            };
            flat(PSP_CAPACITY * scale, 400.0, 30.0 + slow)
        }
        component::LLM => flat(LLM_RATE * scale, LLM_FIRST_TOKEN_MS, 0.0),

        component::STORAGE => unlimited(
            40.0 + if node.r2 && !game.cdn_on_board {
                R2_FIRST_BYTE_MS
            } else {
                0.0
            },
            5.0,
        ),
        component::GPU => {
            let batch = GPU_BATCHES_BATCH
                .iter()
                .position(|size| *size == node.batch)
                .unwrap_or(0);
            let capacity = (GPU_TYPES_TOKENS[node.gpu] * scale) / TOKENS_PER_PROMPT
                * GPU_MODELS_SPEED[node.gpu_model]
                * GPU_PRECISIONS_SPEED[node.precision]
                * if node.precision == gpu_precision::INT4 {
                    GPU_BATCHES_INT4[batch]
                } else {
                    1.0
                }
                * GPU_BATCHES_GAIN[batch]
                * node.warm_share.max(0.1);

            let ttft = if game.has(research::CONTINUOUS_BATCHING) {
                0.0
            } else {
                GPU_BATCHES_TTFT[batch]
            };
            flat(capacity, GPU_FIRST_TOKEN_MS + ttft, 100.0)
        }
        component::SEARCH => search_model(game, node, rates, order, boost),
        component::WIDE => wide_model(game, node, rates, order, boost),
        component::QUEUE => flat(QUEUE_RATE * scale, 2.0, 0.05),
        component::DSQL => dsql_model(node, rates, order, boost),
        component::DOC => doc_model(game, node, rates, order, boost),
        component::CDN => unlimited(8.0, 0.0),
        component::EDGE => flat(f64::INFINITY, EDGE_MS, 0.0),
        component::WS => ws_model(game, node, rates, order, boost),
        component::GW => flat(
            FLAT_CAPACITY[component::GW] * scale,
            6.0 + if node.auth_edge { GATEWAY_AUTH_MS } else { 0.0 },
            0.1,
        ),
        component::LOG => flat(
            LOG_RATE * scale / hot_key_factor(game, node),
            LOG_ACKS_LATENCY[node.acks] * 5.0,
            0.1,
        ),

        component::VEC => flat(
            VEC_QUERIES * scale * VEC_INDEXES_QUERIES[node.index_type] / hot_key_factor(game, node),
            20.0,
            2.0,
        ),

        component::CACHE => {
            let cores = grown(1.0, CACHE_ENGINES_GROWTH[node.cache_engine], node.size - 3.0).max(1.0);
            flat(
                CACHE_OPS * CACHE_ENGINES_SPEED[node.cache_engine] * cores
                    / hot_key_factor(game, node),
                0.5,
                0.2,
            )
        }
        component::WAF => {
            let waf = Waf::of(node, game);
            let regex = if game.incident == Some(Incident::Regex) {
                REGEX_CAPACITY
            } else {
                1.0
            };
            let attack = if node.under_attack {
                UNDER_ATTACK_LATENCY[0]
            } else {
                0.0
            };
            flat(
                FLAT_CAPACITY[component::WAF] * scale / waf.cpu * regex,
                2.0 + attack,
                0.1,
            )
        }

        _ => flat_model(f64::INFINITY, &[0.0; NK], &Order::default(), 0.0, 0.0, 1.0),
    }
}
fn hot_key_factor(game: &GameCtx, node: &Node) -> f64 {
    if game.incident != Some(Incident::HotKey) || game.incident_node != node.id {
        return 1.0;
    }
    if node.split && game.has(research::HYBRID_FANOUT) {
        return 1.0;
    }
    let shards = flat_scale(node.size).max(2.0);
    HOT_KEY_SHARE * shards + 1.0 - HOT_KEY_SHARE
}
pub struct Waf {
    pub block: f64,
    pub false_positive: f64,
    pub cpu: f64,
}
impl Waf {
    pub fn of(node: &Node, game: &GameCtx) -> Waf {
        let soften = |rate: f64| {
            if game.has(research::BOT_MANAGEMENT) {
                rate * BOT_MANAGEMENT_FALSE
            } else {
                rate
            }
        };
        if node.under_attack {
            return Waf {
                block: UNDER_ATTACK_BLOCK[0],
                false_positive: soften(UNDER_ATTACK_FALSE_POSITIVE[0]),
                cpu: UNDER_ATTACK_CPU[0],
            };
        }
        let level = (node.paranoia - 1.0).clamp(0.0, (PARANOIA_BLOCK.len() - 1) as f64) as usize;
        Waf {
            block: PARANOIA_BLOCK[level],
            false_positive: soften(PARANOIA_FALSE_POSITIVE[level]),
            cpu: PARANOIA_CPU[level],
        }
    }

    #[inline]
    pub fn stops(&self, kind: usize) -> f64 {
        if kind == kind::BOT {
            self.block
        } else {
            self.false_positive
        }
    }
}
pub mod cache {
    use super::*;

    #[inline]
    pub fn hot_data_gb(users: f64) -> f64 {
        (users.min((users * HOT_BASE_USERS).sqrt()) * HOT_KB_PER_USER) / KB_PER_GB
    }

    #[inline]
    pub fn ttl_row(node: &Node) -> usize {
        if node.ttl_seconds <= 10.0 {
            0
        } else if node.ttl_seconds < 3_600.0 {
            1
        } else {
            2
        }
    }

    #[inline]
    pub fn strategy(game: &GameCtx, node: &Node) -> usize {
        if game.has(research::CACHE_STRATEGIES) {
            node.cache_strategy
        } else {
            cache_strategy::ASIDE
        }
    }

    pub fn ttl_factor(game: &GameCtx, node: &Node) -> f64 {
        let factor = CACHE_TTLS_FACTOR[ttl_row(node)];
        if !game.has(research::STAMPEDE_PROTECTION) {
            return factor;
        }
        if node.swr {
            return 1.0;
        }
        if node.early_expiry {
            factor + (1.0 - factor) * EARLY_LIFT
        } else {
            factor
        }
    }

    pub fn hit_ratio(game: &GameCtx, node: &Node, write_share: f64, warm_share: f64) -> f64 {
        let memory = flat_scale(node.size) * CACHE_ENGINES_MEMORY[node.cache_engine];
        let hot = hot_data_gb(game.users);
        let fits = if hot > 0.0 {
            (memory / hot).min(1.0)
        } else {
            1.0
        };
        fits.sqrt() * ttl_factor(game, node) * (1.0 - (2.0 * write_share).min(0.5)) * warm_share
    }
}
#[inline]
pub fn refresh_row(node: &Node) -> usize {
    SEARCH_REFRESH_SECONDS
        .iter()
        .position(|seconds| *seconds == node.refresh_seconds)
        .unwrap_or(0)
}
fn search_model(game: &GameCtx, node: &Node, rates: &Rates, order: &Order, boost: f64) -> Model {
    let variant = node.search_variant;
    let jvm = SEARCH_VARIANTS_JVM[variant];
    let shards = if jvm { node.search_shards } else { 1.0 };
    let heap = if jvm { node.heap } else { search_heap::HALF };
    let capacity = (SEARCH_QPS
        * flat_scale(node.size)
        * SEARCH_REFRESH_CAPACITY[refresh_row(node)]
        * SEARCH_VARIANTS_CAPACITY[variant]
        * (shards / (1.0 + SEARCH_FANOUT * (shards - 1.0)))
        * (1.0 + if jvm { node.search_replicas } else { 0.0 })
        * SEARCH_HEAPS_CAPACITY[heap]
        * node.warm_share)
        / game.query[backend::Q_SEARCH];
    Model {
        tail_p: SEARCH_HEAPS_TAIL_P[heap],
        tail_ms: SEARCH_HEAPS_TAIL_MS[heap],
        ..flat_model(
            capacity,
            rates,
            order,
            SEARCH_VARIANTS_FIXED_MS[variant],
            2.0,
            boost,
        )
    }
}
#[inline]
pub fn quorum_n(node: &Node) -> f64 {
    node.quorum_n.clamp(1.0, 5.0)
}
#[inline]
pub fn quorum_r(node: &Node) -> f64 {
    node.quorum_r.min(quorum_n(node)).max(1.0)
}
#[inline]
pub fn quorum_w(node: &Node) -> f64 {
    node.quorum_w.min(quorum_n(node)).max(1.0)
}
#[inline]
pub fn split_work(rates: &Rates) -> (f64, f64) {
    (
        rates[kind::Q_READ],
        rates[kind::Q_WRITE] + rates[kind::Q_TX] + rates[kind::K_WRITE],
    )
}
fn dsql_model(node: &Node, rates: &Rates, order: &Order, boost: f64) -> Model {
    let (reads, writes) = split_work(rates);
    let rate = reads + writes;
    let work = reads * DSQL_READ_COST + writes;
    let capacity = (DSQL_TX * flat_scale(node.size)) / if work > 0.0 { work / rate } else { 1.0 };
    let mut model = flat_model(capacity, rates, order, 3.0, 1.0, boost);
    for kind in (0..NK).filter(|&kind| kind != kind::Q_READ && bit_set(model.service_mask, kind)) {
        model.service_fixed[kind] += node.majority_ms;
    }
    model
}
pub fn cdn_hit(game: &GameCtx, node: &Node, kind: usize) -> f64 {
    let ttl = CDN_TTL_VALUES
        .iter()
        .position(|ttl| *ttl == node.ttl_seconds)
        .unwrap_or(1);
    let base = if kind == kind::PAGE {
        let esi = if game.has(research::ESI) {
            ESI_PAGE_HIT
        } else {
            0.0
        };
        CDN_HIT[kind::PAGE] * ANONYMOUS_PAGE + (CDN_HIT[kind::PAGE] + esi) * (1.0 - ANONYMOUS_PAGE)
    } else if kind == kind::MEDIA && game.has(research::TIERED_CACHING) {
        TIERED_MEDIA_HIT
    } else if kind == kind::READ && game.edge_on_board {
        EDGE_READ_HIT
    } else {
        CDN_HIT[kind]
    };
    let factor = CDN_TTL_FACTOR[ttl];
    let hit = base * factor * CACHE_KEYS_HIT[node.cache_key] * node.warm_share;
    let regenerated = if kind == kind::PAGE {
        game.static_pages
    } else {
        0.0
    };
    (hit + (1.0 - hit) * regenerated * factor * node.warm_share).min(0.95)
}
pub fn hub_connections(node: &Node, built_in: bool) -> f64 {
    let per_connection = RUNTIME_CONNECTION_KB[node.runtime];
    if per_connection < 0.0 {
        return 0.0;
    }
    (HUB_RAM_KB
        * if node.clustering || built_in {
            flat_scale(node.size)
        } else {
            1.0
        })
        / per_connection
}
fn ws_model(game: &GameCtx, node: &Node, rates: &Rates, order: &Order, boost: f64) -> Model {
    if RUNTIME_CONNECTION_KB[node.runtime] < 0.0 {
        return flat_model(f64::INFINITY, rates, order, 1.0, 0.0, boost);
    }

    let built_in = game.has(research::DISTRIBUTED_ERLANG)
        && RUNTIME_LANGUAGE[node.runtime] == language::ELIXIR;
    let rate = (hub_connections(node, built_in) / RT_HOLD_SECONDS)
        * if node.presence {
            1.0 - PRESENCE_CPU
        } else {
            1.0
        };
    flat_model(rate, rates, order, 1.0, 0.0, boost)
}
fn doc_model(game: &GameCtx, node: &Node, rates: &Rates, order: &Order, boost: f64) -> Model {
    let join = |kind: usize| {
        if kind == kind::Q_TX || kind == kind::Q_SCAN {
            DOC_JOIN_COST
        } else {
            1.0
        }
    };
    let (rate, ops) = order.iter().fold((0.0, 0.0), |(rate, ops), kind| {
        (rate + rates[kind], ops + rates[kind] * join(kind))
    });
    let per_op = if rate > 0.0 { ops / rate } else { 1.0 };
    let capacity = DOC_OPS * flat_scale(node.size) / hot_key_factor(game, node) / per_op;
    let mut model = flat_model(capacity, rates, order, DOC_FIXED_MS, DOC_OP_MS, boost);
    let read = if bit_set(model.service_mask, kind::Q_READ) {
        model.service_variable[kind::Q_READ]
    } else {
        DOC_OP_MS
    };
    let wait = read - DOC_OP_MS;
    for kind in (0..NK).filter(|&kind| bit_set(model.service_mask, kind)) {
        let slower = if node.transactions && (kind == kind::Q_WRITE || kind == kind::Q_TX) {
            1.0 + DOC_TXN_LATENCY
        } else {
            1.0
        };
        model.service_variable[kind] = DOC_OP_MS * join(kind) * slower + wait;
    }
    model
}
const WIDE_REPLICA_MS: f64 = 2.0;
fn wide_model(game: &GameCtx, node: &Node, rates: &Rates, order: &Order, boost: f64) -> Model {
    let (reads, writes) = split_work(rates);
    let ops = reads * quorum_r(node) + writes * quorum_n(node);
    let rate = reads + writes;
    let capacity = (WIDE_OPS * flat_scale(node.size))
        / hot_key_factor(game, node)
        / if ops > 0.0 { ops / rate } else { 1.0 };
    let mut model = flat_model(capacity, rates, order, 1.0, 0.0, boost);
    let wait = if bit_set(model.service_mask, kind::Q_READ) {
        model.service_variable[kind::Q_READ]
    } else {
        0.0
    };
    for kind in 0..NK {
        if !bit_set(model.service_mask, kind) {
            continue;
        }
        let quorum = if kind == kind::Q_READ {
            quorum_r(node)
        } else {
            quorum_w(node)
        };
        model.service_fixed[kind] = 1.0;
        model.service_variable[kind] =
            wait + WIDE_REPLICA_MS * crate::dist::kth_fastest(quorum, quorum_n(node));
    }
    model
}
