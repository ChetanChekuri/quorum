//! Mutation fuzzing for the whole compiler.
//!
//! Each case takes the real content, breaks one file with a few random edits, and compiles all of
//! it. Any input must end in diagnostics or output, never a panic, a stack overflow, or a hang.
//! A failing case prints its seed; rerun it alone with `QMC_FUZZ_SEED=<seed> cargo test --test fuzz`.
//! `QMC_FUZZ_CASES=<n>` runs more cases than the default.

use std::panic::{catch_unwind, AssertUnwindSafe};
use std::path::Path;

/// Tokens that have broken qmc before, or sit on a boundary in the reader, the macro expander, or
/// the exact numbers.
const TOKENS: &[&str] = &[
    "(",
    ")",
    "[",
    "]",
    "\"",
    "'",
    "`",
    ",",
    ",@",
    "#;",
    ";",
    ":",
    "\\",
    "\u{c}",
    "\0",
    "\r",
    "\u{2028}",
    "é",
    "-",
    "->",
    "...",
    "&key",
    "&rest",
    "{",
    "}",
    "0",
    "-0",
    "1.",
    "1e9",
    "99999999999999999999999999999%",
    "0.00000000000000000000000000001%",
    "170141183460469231731687303715884105727",
    "(begin)",
    "(sym \"a b\" x)",
    "(str \"'\" x)",
    "(defmacro m (x) `(m ,x))",
    "(defmacro d (x) `(begin (d2 ,x) (d2 ,x)))",
    "(defmacro d2 (x) `(def ,(sym \"z-\" x) (,x ,x)))",
    "(d q)",
    "(def a.b 1)",
    "(type x? number)",
    "(mix probe :page 0.00000000000000000000000000001% :read 0.00000000000000000000000000003%)",
];

struct Rng(u64);

impl Rng {
    fn next(&mut self) -> u64 {
        // xorshift64*
        self.0 ^= self.0 >> 12;
        self.0 ^= self.0 << 25;
        self.0 ^= self.0 >> 27;
        self.0.wrapping_mul(0x2545_f491_4f6c_dd1d)
    }

    fn below(&mut self, n: usize) -> usize {
        (self.next() % n.max(1) as u64) as usize
    }
}

fn boundary(text: &str, mut at: usize) -> usize {
    while !text.is_char_boundary(at) {
        at -= 1;
    }
    at
}

fn mutate(text: &str, rng: &mut Rng) -> String {
    let mut text = text.to_string();
    for _ in 0..1 + rng.below(3) {
        let at = boundary(&text, rng.below(text.len() + 1));
        match rng.below(4) {
            0 => {
                let end = boundary(&text, (at + 1 + rng.below(40)).min(text.len()));
                text.replace_range(at..end, "");
            }
            1 => {
                let end = boundary(&text, (at + rng.below(200)).min(text.len()));
                let copy = text[at..end].to_string();
                text.insert_str(end, &copy);
            }
            _ => {
                let token = TOKENS[rng.below(TOKENS.len())];
                let repeat = if rng.below(8) == 0 { 300 } else { 1 };
                text.insert_str(at, &token.repeat(repeat));
            }
        }
    }
    text
}

fn content() -> Vec<(String, String)> {
    let dir = Path::new(env!("CARGO_MANIFEST_DIR")).join("../simulation/content");
    qmc::qm_files(&dir)
        .expect("the content directory")
        .into_iter()
        .map(|path| {
            let text = std::fs::read_to_string(&path).unwrap();
            (path.display().to_string(), text)
        })
        .collect()
}

#[test]
fn broken_content_never_crashes_the_compiler() {
    let files = content();
    let env = |name: &str| std::env::var(name).ok().and_then(|v| v.parse::<u64>().ok());
    let seeds: Vec<u64> = match env("QMC_FUZZ_SEED") {
        Some(seed) => vec![seed],
        None => (1..=env("QMC_FUZZ_CASES").unwrap_or(40)).collect(),
    };
    // A panic inside the compiler is the failure; keep its message out of the way of the seed.
    std::panic::set_hook(Box::new(|_| {}));
    let mut failures = Vec::new();
    for seed in seeds {
        let mut rng = Rng(seed.wrapping_mul(0x9e37_79b9_7f4a_7c15) | 1);
        let mut inputs = files.clone();
        let victim = rng.below(inputs.len());
        inputs[victim].1 = mutate(&inputs[victim].1, &mut rng);
        let result = catch_unwind(AssertUnwindSafe(|| qmc::compile(inputs)));
        if let Err(panic) = result {
            let why = panic
                .downcast_ref::<String>()
                .cloned()
                .or_else(|| panic.downcast_ref::<&str>().map(ToString::to_string))
                .unwrap_or_default();
            failures.push(format!("seed {seed} ({}): {why}", files[victim].0));
        }
    }
    let _ = std::panic::take_hook();
    assert!(failures.is_empty(), "{}", failures.join("\n"));
}
