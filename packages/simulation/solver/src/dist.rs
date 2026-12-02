pub const CAUSE_COUNT: usize = 13;

const NEGLIGIBLE_SHARE: f64 = 1e-12;
const DECAY_SQUARINGS: usize = 8;
const DECAY_SERIES_SCALE: f64 = 256.0;
const DECAY_UNDERFLOW_X: f64 = 60.0;
const PERCENTILE_BISECTIONS: usize = 25;
const PERCENTILE_VARIABLE_SPAN: f64 = 12.0;
const APDEX_FRUSTRATED_MULTIPLE: f64 = 4.0;
const HEDGED_COPIES: f64 = 2.0;
pub const STRANDED: usize = 0;
pub const DROPPED: usize = 1;
pub const REFUSED: usize = 2;
pub const DOWN: usize = 3;
pub const STALE: usize = 4;
pub const OOM: usize = 5;
pub const TIMEOUT: usize = 6;
pub const CRASH: usize = 7;
pub const BLOCKED: usize = 8;
pub const UPSTREAM: usize = 9;
pub const THROTTLED: usize = 10;
pub const DUPLICATE: usize = 11;
pub const MISROUTED: usize = 12;

#[derive(Clone, Copy, Debug, Default)]
pub struct Outcome {
    pub success: f64,
    pub fixed_ms: f64,
    pub variable_ms: f64,
    pub tail_p: f64,
    pub tail_ms: f64,
    pub stale: f64,
    pub value: f64,

    pub fail: [f64; CAUSE_COUNT],
}

impl Outcome {
    #[inline]
    pub fn failure(&self, cause: usize) -> f64 {
        self.fail[cause]
    }

    #[inline]
    pub fn scaled_failures(&self, by: f64) -> Outcome {
        let mut next = *self;
        for cause in 0..CAUSE_COUNT {
            next.fail[cause] = self.fail[cause] * by;
        }
        next
    }

    #[inline]
    pub fn without_failures(&self) -> Outcome {
        let mut next = *self;
        next.fail = [0.0; CAUSE_COUNT];
        next
    }
}

pub fn failed(cause: usize) -> Outcome {
    let mut fail = [0.0f64; CAUSE_COUNT];
    fail[cause] = 1.0;
    Outcome {
        success: 0.0,
        value: 1.0,
        fail,
        ..Outcome::default()
    }
}

pub fn answered(fixed_ms: f64, variable_ms: f64) -> Outcome {
    Outcome {
        success: 1.0,
        value: 1.0,
        fixed_ms,
        variable_ms,
        ..Outcome::default()
    }
}

pub fn fail_some(outcome: Outcome, share: f64, cause: usize) -> Outcome {
    if share <= 0.0 {
        return outcome;
    }
    let add = outcome.success * share;
    let mut next = outcome;
    next.success = outcome.success * (1.0 - share);
    next.fail[cause] = outcome.fail[cause] + add;
    next
}

#[derive(Clone, Copy, Debug)]
pub struct Hop {
    pub share: f64,
    pub cause: usize,
    pub fixed_ms: f64,
    pub variable_ms: f64,
    pub tail_p: f64,
    pub tail_ms: f64,
    pub value: f64,
}

impl Default for Hop {
    fn default() -> Self {
        Hop {
            share: 1.0,
            cause: DROPPED,
            fixed_ms: 0.0,
            variable_ms: 0.0,
            tail_p: 0.0,
            tail_ms: 0.0,
            value: 1.0,
        }
    }
}

#[inline]
pub fn hop(fixed_ms: f64, variable_ms: f64) -> Hop {
    Hop {
        fixed_ms,
        variable_ms,
        ..Hop::default()
    }
}

#[inline]
pub fn hop_share(share: f64, fixed_ms: f64, variable_ms: f64, tail_p: f64, tail_ms: f64) -> Hop {
    Hop {
        share,
        fixed_ms,
        variable_ms,
        tail_p,
        tail_ms,
        ..Hop::default()
    }
}

#[inline]
pub fn combine_tail(a: f64, a_ms: f64, b: f64, b_ms: f64) -> (f64, f64) {
    let p = 1.0 - (1.0 - a) * (1.0 - b);
    (
        p,
        if a + b > 0.0 {
            (a * a_ms + b * b_ms) / (a + b)
        } else {
            0.0
        },
    )
}

#[inline]
pub fn through(own: Hop, calls: &[(Outcome, f64)], stale_counts: bool) -> Outcome {
    let mut success = 1.0;
    let mut fixed_ms = own.fixed_ms;
    let mut variable_ms = own.variable_ms;
    let mut value = own.value;
    let (mut tail_p, mut tail_ms) = (own.tail_p, own.tail_ms);
    let mut fail = [0.0f64; CAUSE_COUNT];
    let mut cause_weight = 0.0;
    let mut stale = 0.0;

    for &(call, count) in calls {
        if count <= 0.0 {
            continue;
        }
        let mut calls_all_succeed = 1.0;

        let mut index = 0.0;
        while index < count {
            calls_all_succeed *= call.success;
            index += 1.0;
        }
        success *= calls_all_succeed;
        fixed_ms += call.fixed_ms * count;
        variable_ms += call.variable_ms * count;
        let (p, ms) = combine_tail(tail_p, tail_ms, call.tail_p, call.tail_ms);
        tail_p = p;
        tail_ms = ms;
        for (fail, add) in fail.iter_mut().zip(&call.fail) {
            *fail += add * count;
        }
        cause_weight += (1.0 - call.success) * count;
        if call.stale > stale {
            stale = call.stale;
        }
        value *= call.value;
    }

    let stale_loss = if stale_counts { stale } else { 0.0 };
    let child_failure = 1.0 - success;
    let child_failure_per_cause_weight = if cause_weight > 0.0 {
        child_failure / cause_weight
    } else {
        0.0
    };
    let own_reached = own.share;
    let own_fail = 1.0 - own_reached;
    let mut out_fail = [0.0f64; CAUSE_COUNT];
    for cause in 0..CAUSE_COUNT {
        out_fail[cause] = fail[cause] * child_failure_per_cause_weight * own_reached
            + if own.cause == cause { own_fail } else { 0.0 };
    }
    out_fail[STALE] = (fail[STALE] * child_failure_per_cause_weight + success * stale_loss)
        * own_reached
        + if own.cause == STALE { own_fail } else { 0.0 };

    Outcome {
        success: own_reached * success * (1.0 - stale_loss),
        fixed_ms,
        variable_ms,
        tail_p,
        tail_ms,
        stale: if stale_counts { 0.0 } else { stale },
        value,
        fail: out_fail,
    }
}

#[inline]
pub fn through_one(own: Hop, call: Outcome, stale_counts: bool) -> Outcome {
    through(own, &[(call, 1.0)], stale_counts)
}

#[inline]
pub fn blend(entries: &[(Outcome, f64)]) -> Option<Outcome> {
    let total: f64 = entries.iter().map(|(_, weight)| *weight).sum();
    if entries.is_empty() {
        return None;
    }
    let mut mix = Blend::new(total)?;
    for (entry, weight) in entries {
        mix.add(entry, *weight);
    }
    Some(mix.finish())
}

pub struct Blend {
    total: f64,
    out: Outcome,
    tail_weight: f64,
}

impl Blend {
    #[inline]
    pub fn new(total: f64) -> Option<Blend> {
        if total <= 0.0 {
            return None;
        }
        Some(Blend {
            total,
            out: Outcome::default(),
            tail_weight: 0.0,
        })
    }

    #[inline]
    pub fn add(&mut self, entry: &Outcome, weight: f64) {
        let w = weight / self.total;
        let out = &mut self.out;
        self.tail_weight += entry.tail_p * w * entry.tail_ms;
        out.success += entry.success * w;
        out.fixed_ms += entry.fixed_ms * w;
        out.variable_ms += entry.variable_ms * w;
        out.tail_p += entry.tail_p * w;
        out.stale += entry.stale * w;
        out.value += entry.value * w;
        for (fail, add) in out.fail.iter_mut().zip(&entry.fail) {
            *fail += add * w;
        }
    }

    #[inline]
    pub fn finish(self) -> Outcome {
        let mut out = self.out;
        out.tail_ms = if out.tail_p > 0.0 {
            self.tail_weight / out.tail_p
        } else {
            0.0
        };
        out
    }
}

#[inline]
pub fn decay(x: f64) -> f64 {
    if x <= 0.0 {
        return 1.0;
    }
    if x > DECAY_UNDERFLOW_X {
        return 0.0;
    }
    let y = x / DECAY_SERIES_SCALE;
    let mut value = 1.0 - y + (y * y) / 2.0 - (y * y * y) / 6.0;
    for _ in 0..DECAY_SQUARINGS {
        value *= value;
    }
    value
}

#[inline]
pub fn slower_than(outcome: &Outcome, ms: f64) -> f64 {
    let base = |at: f64| -> f64 {
        let left = at - outcome.fixed_ms;
        if left < 0.0 {
            return 1.0;
        }
        if outcome.variable_ms > 0.0 {
            decay(left / outcome.variable_ms)
        } else {
            0.0
        }
    };
    if outcome.tail_p <= 0.0 || outcome.tail_ms <= 0.0 {
        return base(ms);
    }
    let plain = base(ms);
    let with_tail = base(ms - outcome.tail_ms);
    plain.max(if outcome.tail_p < with_tail {
        outcome.tail_p
    } else {
        with_tail
    })
}

#[inline]
pub fn mean_of(outcome: &Outcome) -> f64 {
    outcome.fixed_ms + outcome.variable_ms + outcome.tail_p * outcome.tail_ms
}

#[inline]
pub fn timed_out(outcome: Outcome, ms: f64) -> Outcome {
    let late_share = slower_than(&outcome, ms);
    if late_share <= NEGLIGIBLE_SHARE || outcome.success <= 0.0 {
        return outcome;
    }
    let room = ms - outcome.fixed_ms;
    let v = outcome.variable_ms;
    let cut = if room > 0.0 && v > 0.0 {
        decay(room / v)
    } else {
        1.0
    };
    let variable_ms = if room > 0.0 && v > 0.0 && cut < 1.0 {
        (v - (room * cut) / (1.0 - cut)).max(0.0)
    } else {
        0.0
    };
    let tail_kept = outcome.fixed_ms + outcome.tail_ms < ms;
    let mut next = outcome;
    next.success = outcome.success * (1.0 - late_share);
    next.variable_ms = variable_ms;
    next.tail_p = if tail_kept { outcome.tail_p } else { 0.0 };
    next.tail_ms = if tail_kept { outcome.tail_ms } else { 0.0 };
    next.fail[TIMEOUT] = outcome.fail[TIMEOUT] + outcome.success * late_share;
    next
}

#[inline]
pub fn attempts_for(failure: f64) -> f64 {
    1.0 + failure + failure * failure + failure * failure * failure
}

pub fn task_attempts(failure: f64, n: f64) -> f64 {
    let mut total = 0.0;
    let mut term = 1.0;
    let mut attempt = 0.0;
    while attempt < n {
        total += term;
        term *= failure;
        attempt += 1.0;
    }
    total
}

pub fn task_lost(failure: f64, n: f64) -> f64 {
    let mut lost = 1.0;
    let mut attempt = 0.0;
    while attempt < n {
        lost *= failure;
        attempt += 1.0;
    }
    lost
}

#[inline]
pub fn retried(call: Outcome, ms: f64) -> Outcome {
    let failure = 1.0 - call.success;
    if failure <= NEGLIGIBLE_SHARE {
        return call;
    }
    let failing_after_retries = failure * failure * failure * failure;
    let wasted_ms =
        (call.fail[TIMEOUT] * ms + (failure - call.fail[TIMEOUT]) * call.fixed_ms) / failure;
    let mut next = call.scaled_failures(failing_after_retries / failure);
    next.success = 1.0 - failing_after_retries;
    next.fixed_ms = call.fixed_ms + (attempts_for(failure) - 1.0) * wasted_ms;
    next
}

pub const RETRY_BUDGET: f64 = 0.1;

pub const BACKOFF_MS: f64 = 200.0;

#[inline]
pub fn backed_off(call: Outcome, ms: f64, budget: f64) -> Outcome {
    let failure = 1.0 - call.success;
    if failure <= NEGLIGIBLE_SHARE {
        return call;
    }
    let extra_calls = attempts_for(failure) - 1.0;
    let allowed_share = (budget / extra_calls).min(1.0);
    let failing_after_retries =
        failure * (1.0 - allowed_share * (1.0 - failure * failure * failure));
    let wasted_ms =
        (call.fail[TIMEOUT] * ms + (failure - call.fail[TIMEOUT]) * call.fixed_ms) / failure;
    let mut next = call.scaled_failures(failing_after_retries / failure);
    next.success = 1.0 - failing_after_retries;
    next.fixed_ms = call.fixed_ms + allowed_share * extra_calls * (wasted_ms + BACKOFF_MS);
    next
}

#[inline]
pub fn held_for(outcome: &Outcome, ms: f64) -> f64 {
    let room = ms - outcome.fixed_ms;
    if room <= 0.0 {
        return ms;
    }
    let v = outcome.variable_ms;
    let part = if v > 0.0 {
        v * (1.0 - decay(room / v))
    } else {
        0.0
    };
    outcome.fixed_ms + part + outcome.tail_p * outcome.tail_ms.min((room - part).max(0.0))
}

#[inline]
pub fn apdex_of(outcome: &Outcome, target: f64) -> f64 {
    let slow_share = slower_than(outcome, target);
    let frustrated_share = slower_than(outcome, target * APDEX_FRUSTRATED_MULTIPLE);
    1.0 - slow_share + (slow_share - frustrated_share) / 2.0
}

#[inline]
pub fn percentile(outcome: &Outcome, q: f64) -> f64 {
    let mut low = outcome.fixed_ms;
    let mut high =
        outcome.fixed_ms + outcome.tail_ms + outcome.variable_ms * PERCENTILE_VARIABLE_SPAN + 1.0;
    for _ in 0..PERCENTILE_BISECTIONS {
        let middle = (low + high) / 2.0;
        if slower_than(outcome, middle) > 1.0 - q {
            low = middle;
        } else {
            high = middle;
        }
    }
    high
}

pub fn kth_fastest(k: f64, n: f64) -> f64 {
    let mut sum = 0.0;
    let mut i = (n - k + 1.0).max(1.0);
    while i <= n {
        sum += 1.0 / i;
        i += 1.0;
    }
    sum
}

pub fn hedged(call: Outcome) -> Outcome {
    let mut next = call;
    next.variable_ms = call.variable_ms * kth_fastest(1.0, HEDGED_COPIES);
    next.tail_p = call.tail_p * call.tail_p;
    next.tail_ms = call.tail_ms / HEDGED_COPIES;
    next
}

#[cfg(test)]
mod tests {
    use super::*;

    fn close(a: f64, b: f64) -> bool {
        (a - b).abs() <= 1e-9 * a.abs().max(b.abs()).max(1.0)
    }

    #[test]
    fn a_single_entry_blend_is_that_entry() {
        let entry = through_one(hop(3.0, 7.0), answered(2.0, 4.0), false);
        let mixed = blend(&[(entry, 5.0)]).expect("one entry blends");
        assert!(close(mixed.success, entry.success));
        assert!(close(mixed.fixed_ms, entry.fixed_ms));
        assert!(close(mixed.variable_ms, entry.variable_ms));
        assert!(close(mixed.tail_p, entry.tail_p));
        for cause in 0..CAUSE_COUNT {
            assert!(close(mixed.fail[cause], entry.fail[cause]), "cause {cause}");
        }
    }

    #[test]
    fn no_entries_has_nothing_to_blend() {
        assert!(blend(&[]).is_none());
        assert!(blend(&[(answered(1.0, 1.0), 0.0)]).is_none());
    }

    #[test]
    fn going_through_never_keeps_more_than_its_own_share() {
        let failing = failed(DROPPED);
        let ok = answered(1.0, 1.0);
        for share in [0.0, 0.25, 1.0] {
            let own = Hop {
                share,
                ..hop(0.0, 0.0)
            };
            let out = through(own, &[(failing, 1.0), (ok, 2.0)], false);
            assert!(out.success <= share + 1e-12, "share {share} gave {}", out.success);
            assert!(out.success >= 0.0);
        }
    }

    #[test]
    fn a_share_of_zero_reaches_nothing() {
        let own = Hop {
            share: 0.0,
            ..hop(1.0, 1.0)
        };
        let out = through_one(own, answered(1.0, 1.0), false);
        assert_eq!(out.success, 0.0);
    }

    #[test]
    fn every_failure_leaves_one_cause() {
        let out = through_one(hop(0.0, 0.0), failed(TIMEOUT), false);
        let total: f64 = out.fail.iter().sum();
        assert!(close(total, 1.0));
        assert!(close(out.fail[TIMEOUT], 1.0));
    }

    #[test]
    fn decay_falls_from_one_to_zero() {
        assert_eq!(decay(0.0), 1.0);
        assert_eq!(decay(-5.0), 1.0);
        assert_eq!(decay(DECAY_UNDERFLOW_X + 1.0), 0.0);
        let mut last = 1.0;
        for x in [0.5, 1.0, 5.0, 20.0] {
            let value = decay(x);
            assert!(value < last, "decay({x}) = {value} did not fall below {last}");
            assert!(value >= 0.0);
            last = value;
        }
    }

    #[test]
    fn percentile_moves_up_with_q() {
        let out = answered(10.0, 5.0);
        let p50 = percentile(&out, 0.5);
        let p99 = percentile(&out, 0.99);
        assert!(p50 < p99, "p50 {p50} should sit below p99 {p99}");
        assert!(p50 >= out.fixed_ms);
    }

    #[test]
    fn a_timed_out_call_keeps_its_success_and_failure() {
        let out = timed_out(answered(10.0, 5.0), 1.0);
        assert!(out.success < 1.0);
        assert!(out.fail[TIMEOUT] > 0.0);
    }

    #[test]
    fn one_retry_leaves_a_fourth_power_of_failure() {
        let half = Outcome {
            success: 0.5,
            ..answered(1.0, 0.0)
        };
        let once = retried(half, 1.0);
        assert!(close(once.success, 1.0 - 0.5f64.powi(4)));
    }

    #[test]
    fn attempts_grow_with_failure() {
        assert_eq!(attempts_for(0.0), 1.0);
        assert_eq!(task_attempts(0.0, 3.0), 1.0);
        assert_eq!(task_attempts(0.5, 3.0), 1.75);
        assert_eq!(task_lost(0.5, 3.0), 0.125);
        let mut last = 0.0;
        for failure in [0.1, 0.5, 0.9] {
            let attempts = attempts_for(failure);
            assert!(attempts > last);
            last = attempts;
        }
    }

    #[test]
    fn a_hedged_call_is_faster_but_less_sure_of_its_tail() {
        let call = Outcome {
            tail_p: 0.5,
            tail_ms: 100.0,
            ..answered(10.0, 5.0)
        };
        let next = hedged(call);
        assert!(next.variable_ms < call.variable_ms);
        assert!(next.tail_p < call.tail_p);
    }
}
