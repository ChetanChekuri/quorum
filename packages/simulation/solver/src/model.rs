use crate::catalog::*;

pub(crate) const BURSTABLE_FAMILY: usize = 0;
pub(crate) const GENERAL_FAMILY: usize = 1;
pub(crate) const COMPUTE_FAMILY: usize = 2;
pub(crate) const MEMORY_FAMILY: usize = 3;
pub(crate) const ARM_FAMILY: usize = 4;
pub(crate) const NO_CAPACITY_UTILIZATION: f64 = 99.0;
pub(crate) const MS_PER_SECOND: f64 = 1_000.0;
pub(crate) const KB_PER_GB: f64 = 1_048_576.0;
const KB_PER_SECOND_PER_GBPS: f64 = 125_000.0;
pub(crate) const MIN_UTILIZATION: f64 = 1e-9;
#[inline]
pub(crate) fn bit_set(mask: u64, bit: usize) -> bool {
    (mask >> bit) & 1 == 1
}
pub mod topology {
    pub const MULTI: usize = 1;
    pub const SHARDED: usize = 2;
}
pub type Rates = [f64; NK];
#[derive(Clone, Copy, Debug)]
pub struct Order {
    kinds: [u8; NK],
    len: u8,
    seen: u64,
}
impl Default for Order {
    fn default() -> Self {
        Order {
            kinds: [0; NK],
            len: 0,
            seen: 0,
        }
    }
}
impl Order {
    pub fn indexed() -> Self {
        let mut order = Order::default();
        for kind in 0..NK {
            order.push(kind);
        }
        order
    }

    #[inline]
    pub fn push(&mut self, kind: usize) {
        debug_assert!(kind < u64::BITS as usize, "an Order's seen mask holds 64 kinds");
        if self.seen & 1 << kind == 0 {
            self.seen |= 1 << kind;
            self.kinds[self.len as usize] = kind as u8;
            self.len += 1;
        }
    }

    #[inline]
    pub fn iter(&self) -> impl Iterator<Item = usize> + '_ {
        self.kinds[..self.len as usize]
            .iter()
            .map(|&kind| kind as usize)
    }

    #[inline]
    pub fn len(&self) -> usize {
        self.len as usize
    }

    #[inline]
    pub fn is_empty(&self) -> bool {
        self.len == 0
    }

    #[inline]
    pub fn sum(&self, rates: &Rates) -> f64 {
        self.iter().fold(0.0, |total, kind| total + rates[kind])
    }
}
#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum Cause {
    Runtime,
    Collector,
    Opcache,
    Variant,
    Arm,
    Recycle,
    Warmup,
    Framework,
    Jit,
    Hashing,
    Async,
    Compression,
    LocalDb,
    Serialization,
    Auth,
    Sampling,
    Neighbours,
    Swapping,
    Gc,
    SlowQuery,
    Disk,
    Eviction,
    HotShard,
    Bloat,
    Denormalization,
    Indexes,
    Features,
    Engine,
    MultiLeader,
    Scatter,
    Report,
    Retention,
    View,
    BusiestShard,
}
#[derive(Clone, Copy)]
pub struct CostLine {
    pub cause: Cause,
    pub plus: bool,
    pub value: f64,
}
#[derive(Clone, Default)]
pub struct Receipt {
    pub base: f64,
    pub lines: Vec<CostLine>,
    pub total: f64,
}
pub trait Lines {
    fn times(&mut self, cause: Cause, value: f64);
    fn plus(&mut self, cause: Cause, value: f64);
}
impl Lines for () {
    #[inline]
    fn times(&mut self, _: Cause, _: f64) {}
    #[inline]
    fn plus(&mut self, _: Cause, _: f64) {}
}
impl Lines for Vec<CostLine> {
    fn times(&mut self, cause: Cause, value: f64) {
        if value != 1.0 {
            self.push(CostLine {
                cause,
                plus: false,
                value,
            });
        }
    }
    fn plus(&mut self, cause: Cause, value: f64) {
        if value != 0.0 {
            self.push(CostLine {
                cause,
                plus: true,
                value,
            });
        }
    }
}
#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum Incident {
    GcStorm,
    Loop,
    Connections,
    RetryStorm,
    SlowQuery,
    ReportDb,
    HotShard,
    TableBloat,
    Stuffing,
    ReplLag,
    Reconnect,
    SplitBrain,
    HotKey,
    Regex,
    StaleRead,
    Zone,
    Region,
    DrDrill,
    Bgp,
    Certificate,
    DoubleCharge,
    PspOutage,
    Partition,
    LeapSecond,
    Mtu,
    JvmWarmup,
    Poison,
    DiskFull,
    MigrationLock,
    AccidentalDelete,
    BadDeploy,
    ClusterUpgrade,
    LatencyRegression,

    Elsewhere,
}
#[derive(Clone, PartialEq)]
pub struct GameCtx {
    pub users: f64,

    pub researched_bits: [u64; 4],

    pub incident: Option<Incident>,

    pub incident_code_plus_one: usize,

    pub incident_region: Option<usize>,

    pub chaos_target: Option<usize>,

    pub any_certificate_issued: bool,
    pub incident_node: usize,

    pub incident_throttled: bool,
    pub incident_started_at_seconds: f64,
    pub sandbox: bool,
    pub scenario_tasks: bool,

    pub fixes_shipped_bits: u64,

    pub data_staffed: bool,

    pub cdn_on_board: bool,

    pub edge_on_board: bool,

    pub edge_auth: bool,

    pub data_gb: f64,

    pub static_pages: f64,

    pub mix: [f64; NR],

    pub spread_region_bits: f64,

    pub value: [f64; NR],
    pub payload: [f64; NR],
    pub query: [f64; NB],

    pub subscriptions_per_second: f64,

    pub insight_perk: f64,
    pub seed: f64,
    pub time: f64,

    pub service_count: usize,
    pub service_indexes: f64,

    pub stage: f64,

    pub venture: usize,

    pub fixed_mix: bool,

    pub scenario_daily: bool,

    pub deploy_share: f64,
    pub deploy_kinds: u64,

    pub runtime_failure: f64,

    pub cost_index: f64,
    pub egress_factor: f64,

    pub salaries: f64,

    pub shares: [f64; 4],

    pub kind_service: [usize; NR],
}
impl GameCtx {
    #[inline]
    pub fn has(&self, research: usize) -> bool {
        (self.researched_bits[research / 64] >> (research % 64)) & 1 == 1
    }

    #[inline]
    pub fn fixed(&self, fix: usize) -> bool {
        (self.sandbox && !self.scenario_tasks) || bit_set(self.fixes_shipped_bits, fix)
    }
}
#[derive(Clone, Copy, PartialEq)]
pub struct Node {
    pub id: usize,
    pub type_code: usize,
    pub size: f64,
    pub workers: f64,
    pub replicas: f64,
    pub runtime: usize,
    pub framework: usize,
    pub family: usize,
    pub compress: bool,
    pub local_db: bool,
    pub leak: f64,
    pub credits: f64,
    pub concurrency: f64,
    pub pm: usize,
    pub gogc: usize,
    pub collector: usize,
    pub recycle: bool,

    pub warm_share: f64,
    pub down: bool,
    pub zone: usize,
    pub region: usize,
    pub db_engine: usize,
    pub ryw: bool,
    pub materialized: bool,
    pub shed: bool,
    pub degrade: bool,
    pub sticky: bool,

    pub fanout: u8,
    pub policy: usize,
    pub variant: usize,
    pub depth: f64,

    pub shards: f64,
    pub shard_key: usize,
    pub iops: usize,
    pub keep: usize,

    pub topology: usize,

    pub pooler_mode: usize,

    pub synchronous_replica: bool,

    pub cert_expires_at_seconds: Option<f64>,

    pub rate_limit: f64,
    pub burst: f64,

    pub max_length: f64,
    pub dlq: bool,
    pub attempts: f64,

    pub transactions: bool,

    pub blast: f64,
    pub buggy: bool,

    pub databases_in_group: f64,
    pub sync_stalled: bool,

    pub has_primary: bool,

    pub mesh: bool,

    pub down_oom: bool,

    pub sampling_ms: f64,

    pub users_in_group: f64,

    pub r2: bool,

    pub archived_share: f64,

    pub search_variant: usize,
    pub search_shards: f64,
    pub heap: usize,
    pub search_replicas: f64,
    pub refresh_seconds: f64,

    pub second_provider: bool,

    pub gpu: usize,
    pub gpu_model: usize,
    pub precision: usize,
    pub batch: f64,

    pub quorum_n: f64,
    pub quorum_r: f64,
    pub quorum_w: f64,
    pub lost_replicas: f64,
    pub spread: bool,

    pub local_region_bits: u32,

    pub queue_attempts: f64,

    pub cache_engine: usize,
    pub ttl_seconds: f64,
    pub swr: bool,
    pub early_expiry: bool,
    pub coalesce: bool,
    pub cache_strategy: usize,
    pub split: bool,

    pub paranoia: f64,
    pub under_attack: bool,

    pub poisoned: bool,

    pub ramped: bool,

    pub sample_rate: f64,

    pub burn: f64,

    pub retrieval: f64,
    pub store_get: f64,
    pub store_put: f64,

    pub sync_wait: f64,

    pub iops_factor: f64,

    pub steal: f64,

    pub cluster: usize,

    pub index_type: usize,

    pub vec_recall: Option<f64>,

    pub majority_ms: f64,

    pub stale_until: f64,

    pub cache_key: usize,

    pub presence: bool,
    pub backoff: bool,
    pub clustering: bool,

    pub warming: bool,

    pub pinned: bool,

    pub partitions: f64,
    pub acks: usize,
    pub retain: f64,
    pub keyed: bool,

    pub cdc_mirrored: bool,

    pub auth_edge: bool,
    pub merge: bool,

    pub shut: bool,
}
#[derive(Clone, Copy)]
pub struct Model {
    pub utilization: f64,
    pub share: f64,
    pub capacity: f64,
    pub limit: Limit,
    pub service_fixed: [f64; NK],
    pub service_variable: [f64; NK],

    pub service_mask: u64,
    pub tail_p: f64,
    pub tail_ms: f64,
    pub processes: f64,
    pub inflight: f64,

    pub shares: [f64; NR],
    pub shares_mask: u64,

    pub efficiency: f64,
    pub collecting: f64,

    pub work_unit: Option<WorkUnit>,

    pub work: [f64; NK],
    pub resources: Resources,
    pub throttled: bool,
    pub swapping: bool,
    pub disk: bool,
}
#[derive(Clone, Copy, Default, PartialEq)]
pub struct Gauge {
    pub used: f64,
    pub total: f64,
}
#[derive(Clone, Copy, Default, PartialEq)]
pub struct Resources {
    pub cpu_cores: Option<Gauge>,
    pub ram_gb: Option<Gauge>,
    pub slots: Option<Gauge>,
    pub network_kbps: Option<Gauge>,

    pub credits: Option<(f64, f64)>,
}
#[derive(Clone, Copy, PartialEq, Eq)]
pub enum WorkUnit {
    Cpu,
    Workers,
    Network,
    Disk,
}
impl Default for Model {
    fn default() -> Self {
        Model {
            utilization: 0.0,
            share: 0.0,
            capacity: 0.0,
            limit: Limit::None,
            service_fixed: [0.0; NK],
            service_variable: [0.0; NK],
            service_mask: 0,
            tail_p: 0.0,
            tail_ms: 0.0,
            processes: 0.0,
            inflight: 0.0,
            shares: [0.0; NR],
            shares_mask: 0,
            efficiency: 1.0,
            collecting: 1.0,
            work_unit: None,
            work: [0.0; NK],
            resources: Resources::default(),
            throttled: false,
            swapping: false,
            disk: false,
        }
    }
}
#[derive(Clone, Copy, PartialEq, Eq, Default)]
pub enum Limit {
    #[default]
    None,
    Cpu,
    Workers,
    Network,
    Memory,
    Credits,
    Throughput,
    Disk,
}
impl Limit {
    pub fn as_str(self) -> &'static str {
        match self {
            Limit::None => "none",
            Limit::Cpu => "cpu",
            Limit::Workers => "workers",
            Limit::Network => "network",
            Limit::Memory => "memory",
            Limit::Credits => "credits",
            Limit::Throughput => "throughput",
            Limit::Disk => "disk",
        }
    }
}
#[derive(Clone, Copy, Default, PartialEq)]
pub struct ServerFlags {
    pub sampling: f64,
    pub hashing: f64,

    pub delegated: bool,
    pub local: bool,

    pub offloaded: bool,
    pub worker: bool,

    pub pod: bool,
    pub mesh: bool,
}
impl ServerFlags {
    pub fn of(
        game: &GameCtx,
        node: &Node,
        sampling: f64,
        delegated: bool,
        offloaded: bool,
        pod: bool,
    ) -> ServerFlags {
        let worker = node.type_code == component::WORKER;
        ServerFlags {
            sampling,

            hashing: if game.incident == Some(Incident::Loop) && !worker {
                4.0
            } else {
                1.0
            },
            delegated: delegated && !worker,
            local: node.local_db && !worker,
            offloaded: offloaded && !worker,
            worker,
            pod,
            mesh: node.mesh,
        }
    }
}
#[derive(Clone, Copy)]
pub struct ServerCtx {
    pub boost: f64,
    pub inflight: f64,
    pub flags: ServerFlags,
}
#[inline]
pub(crate) fn wait_for(service: f64, utilization: f64, servers: f64) -> f64 {
    let rho = if utilization < 0.98 {
        utilization
    } else {
        0.98
    };
    let s = if servers > 1.0 { servers } else { 1.0 };
    (service * rho) / (s * (1.0 - rho))
}
pub fn grown(base: f64, factor: f64, steps: f64) -> f64 {
    let mut value = base;
    let mut index = 0.0f64;
    while index < steps {
        value *= factor;
        index += 1.0;
    }
    let mut index = 0.0f64;
    while index > steps {
        value /= factor;
        index -= 1.0;
    }
    value
}
#[inline]
pub fn flat_scale(size: f64) -> f64 {
    grown(1.0, 2.0, size - 1.0)
}
#[inline]
pub fn vcpu_of(size: f64) -> f64 {
    match size as i64 {
        0 => 0.5,
        1 => 1.0,
        2 => 2.0,
        3 => 4.0,
        4 => 8.0,
        5 => 16.0,
        6 => 32.0,
        7 => 64.0,
        8 => 96.0,
        _ => 1.0,
    }
}
#[inline]
pub fn gbps_of(size: f64) -> f64 {
    match size as i64 {
        0 => 0.5,
        1 => 1.0,
        2 => 2.0,
        3 => 5.0,
        4 => 10.0,
        5 => 12.5,
        6 => 25.0,
        7 => 50.0,
        8 => 100.0,
        _ => 1.0,
    }
}
#[inline]
pub fn network_of(size: f64) -> f64 {
    gbps_of(size) * KB_PER_SECOND_PER_GBPS
}
#[inline]
pub fn ram_of(size: f64, family: usize) -> f64 {
    let per_vcpu = match family {
        BURSTABLE_FAMILY => 2.0,
        GENERAL_FAMILY => 4.0,
        COMPUTE_FAMILY => 2.0,
        MEMORY_FAMILY => 8.0,
        _ => 4.0,
    };
    vcpu_of(size) * per_vcpu
}
impl Model {
    #[inline]
    pub fn share_of(&self, kind: usize) -> f64 {
        if kind < NR && bit_set(self.shares_mask, kind) {
            self.shares[kind]
        } else {
            self.share
        }
    }
}
