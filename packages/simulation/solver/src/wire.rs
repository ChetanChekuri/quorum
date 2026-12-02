use crate::catalog::*;
use crate::ledger::{Keyed, Ledger, LinkRow, NodeRow};
use crate::model::{Gauge, Order, Resources};

const NO_SLOT: f64 = -1.0;
const NODE_ROW_WIDTH_ESTIMATE: usize = 96;
const LEDGER_HEADER_WIDTH_ESTIMATE: usize = 64;

#[derive(Default)]
pub struct Wire(Vec<f64>);

impl Wire {
    #[inline]
    fn num(&mut self, value: f64) {
        self.0.push(value);
    }

    #[inline]
    fn flag(&mut self, on: bool) {
        self.num(if on { 1.0 } else { 0.0 });
    }

    #[inline]
    fn slot_or_none(&mut self, slot: Option<usize>) {
        self.num(slot.map_or(NO_SLOT, |slot| slot as f64));
    }

    fn present_or_zero(&mut self, value: Option<f64>) {
        self.flag(value.is_some());
        self.num(value.unwrap_or(0.0));
    }

    fn present_pair(&mut self, value: Option<(f64, f64)>) {
        self.flag(value.is_some());
        let (a, b) = value.unwrap_or((0.0, 0.0));
        self.num(a);
        self.num(b);
    }

    fn gauge(&mut self, gauge: Option<Gauge>) {
        self.present_pair(gauge.map(|gauge| (gauge.used, gauge.total)));
    }

    fn keyed_in_order(&mut self, keyed: &Keyed) {
        self.num(keyed.keys.len() as f64);
        for (kind, value) in keyed.entries() {
            self.num(kind as f64);
            self.num(value);
        }
    }

    fn order(&mut self, order: &Order) {
        self.num(order.len() as f64);
        for kind in order.iter() {
            self.num(kind as f64);
        }
    }

    fn nonzero_by_kind(&mut self, values: &[f64]) {
        let present = values.iter().filter(|value| **value != 0.0).count();
        self.num(present as f64);
        for (kind, value) in values
            .iter()
            .enumerate()
            .filter(|(_, value)| **value != 0.0)
        {
            self.num(kind as f64);
            self.num(*value);
        }
    }

    fn counted_pairs(&mut self, pairs: &[(usize, f64)]) {
        self.num(pairs.len() as f64);
        for &(key, value) in pairs {
            self.num(key as f64);
            self.num(value);
        }
    }

    fn resources(&mut self, resources: &Resources) {
        self.gauge(resources.cpu_cores);
        self.gauge(resources.ram_gb);
        self.gauge(resources.slots);
        self.gauge(resources.network_kbps);
        self.present_pair(resources.credits);
    }

    fn node(&mut self, row: &NodeRow) {
        self.num(row.inbound);
        self.keyed_in_order(&row.traffic);
        self.num(row.capacity);
        self.num(row.utilization);
        self.num(row.limit as f64);
        self.num(row.latency);
        self.num(row.p99);
        self.keyed_in_order(&row.hop_by_kind);
        self.keyed_in_order(&row.wait_by_kind);
        self.keyed_in_order(&row.work_share);
        self.num(row.work_unit.map_or(NO_SLOT, |unit| unit as usize as f64));
        self.num(row.cost);
        self.num(row.receipts.len() as f64);
        for (kind, receipt) in &row.receipts {
            self.num(*kind as f64);
            self.num(receipt.base);
            self.num(receipt.lines.len() as f64);
            for line in &receipt.lines {
                self.num(line.cause as usize as f64);
                self.flag(line.plus);
                self.num(line.value);
            }
            self.num(receipt.total);
        }
        self.num(row.repeated);
        self.keyed_in_order(&row.origins);
        self.num(row.dropped);
        self.num(row.refused);
        self.num(row.stranded);
        self.order(&row.stranded_kinds);
        self.present_pair(row.connections);
        self.present_or_zero(row.hit_ratio);
        self.present_or_zero(row.evictions);
        self.present_or_zero(row.age);
        self.present_or_zero(row.lag_ms);
        self.flag(row.disk);
        self.keyed_in_order(&row.out);
        self.resources(&row.resources);
        self.flag(row.throttled);
        self.flag(row.swapping);
        self.num(row.status as usize as f64);
    }

    fn link(&mut self, row: &LinkRow) {
        self.num(row.rate);
        self.keyed_in_order(&row.traffic);
        self.num(row.kind as f64);
        self.flag(row.failing);
        self.num(row.failure);
        self.num(row.timeout);
        self.num(row.mean);
        self.num(row.p99);
    }

    pub fn ledger(ledger: &Ledger) -> Vec<f64> {
        let mut wire = Wire(Vec::with_capacity(
            LEDGER_HEADER_WIDTH_ESTIMATE + ledger.nodes.len() * NODE_ROW_WIDTH_ESTIMATE,
        ));
        wire.num(ledger.nodes.len() as f64);
        for row in &ledger.nodes {
            wire.node(row);
        }
        for row in &ledger.links {
            wire.link(row);
        }
        let kinds: Vec<usize> = (0..NR)
            .filter(|kind| ledger.kinds[*kind].rate > 0.0)
            .collect();
        wire.num(kinds.len() as f64);
        for kind in kinds {
            let row = ledger.kinds[kind];
            wire.num(kind as f64);
            for figure in [row.rate, row.success, row.apdex] {
                wire.num(figure);
            }
            wire.present_or_zero(row.completion);
            for figure in [row.mean, row.p50, row.p95, row.p99] {
                wire.num(figure);
            }
        }
        wire.num(ledger.demand);
        wire.num(ledger.served);
        for error in &ledger.errors {
            wire.num(*error);
        }
        for figure in [
            ledger.error_share,
            ledger.latency,
            ledger.p50,
            ledger.p95,
            ledger.p99,
            ledger.apdex,
        ] {
            wire.num(figure);
        }
        wire.num(ledger.regions.len() as f64);
        for &(region, apdex) in &ledger.regions {
            wire.num(region as f64);
            wire.num(apdex);
        }
        wire.num(ledger.region_kinds.len() as f64);
        for (region, rows) in &ledger.region_kinds {
            wire.num(*region as f64);
            wire.num(rows.len() as f64);
            for (kind, row) in rows {
                wire.num(*kind as f64);
                for figure in [row.rate, row.success, row.apdex, row.near] {
                    wire.num(figure);
                }
                for fail in row.fail {
                    wire.num(fail);
                }
                wire.num(row.hop_ms);
                wire.num(row.p99);
            }
        }
        wire.num(ledger.revenue);
        wire.num(ledger.subscriptions_per_second);
        for pool in ledger.insight {
            wire.num(pool);
        }
        wire.keyed_in_order(&ledger.breadth);
        wire.keyed_in_order(&ledger.breadth_regions);
        let bill = ledger.bill;
        let [compute, data, storage, observability] = ledger.game_shares;
        wire.num(bill.total);
        wire.num(ledger.fines);
        wire.num(ledger.salaries);
        wire.num(bill.egress);
        wire.num(bill.third_party);
        for figure in [
            compute,
            data,
            storage + bill.retrieval,
            bill.egress,
            bill.third_party,
            bill.requests,
            observability,
            ledger.salaries,
        ] {
            wire.num(figure);
        }
        wire.nonzero_by_kind(&ledger.revenue_by_kind);
        wire.nonzero_by_kind(&ledger.fines_by_kind);
        wire.counted_pairs(&ledger.costs.per_kind);
        wire.counted_pairs(&ledger.costs.per_service);
        wire.num(ledger.costs.services.len() as f64);
        for service in &ledger.costs.services {
            wire.num(service.kinds.len() as f64);
            for kind in &service.kinds {
                wire.num(*kind as f64);
            }
            for figure in [
                service.rate,
                service.served,
                service.satisfied,
                service.latency,
                service.p99,
            ] {
                wire.num(figure);
            }
        }
        wire.num(ledger.velocity);
        wire.num(ledger.failing.len() as f64);
        for kind in &ledger.failing {
            wire.num(*kind as f64);
        }
        wire.slot_or_none(ledger.bottleneck);
        let bottlenecks: Vec<(usize, usize)> = ledger
            .bottleneck_by_kind
            .iter()
            .enumerate()
            .filter_map(|(kind, slot)| slot.map(|slot| (kind, slot)))
            .collect();
        wire.num(bottlenecks.len() as f64);
        for (kind, slot) in bottlenecks {
            wire.num(kind as f64);
            wire.num(slot as f64);
        }
        wire.0
    }
}
