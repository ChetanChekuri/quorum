//! Macros: `defmacro` with quasiquote templates.
//!
//! ```lisp
//! (defmacro framework (id name &key (cost 20) (era 0) (requires ()))
//!   `(research ,(sym "fw-" id) :name ,name :track frameworks
//!      :cost ,cost :era ,era :requires ,requires :unlocks (framework ,id)))
//! ```
//!
//! A template only substitutes: `,x` puts an argument in, `,@x` splices a list argument, and
//! `,(sym …)` and `,(str …)` join symbols and strings. Templates run no code, and a macro whose
//! template reaches itself through other macros is refused where it is defined. So expansion
//! always ends, and its output depends only on the text, never on evaluation order.
//!
//! A macro call is a top-level form, so a list in a data position, such as `:unlocks (framework x)`,
//! is never mistaken for a call. `(begin a b …)` splices its forms into the top level, so one call
//! can define several entries.

use crate::diag::{Diagnostic, Sink};
use crate::reader::{Kind, Sexp};
use crate::source::Span;
use std::collections::{BTreeMap, BTreeSet};

#[derive(Debug)]
pub struct Macro {
    pub name: String,
    pub span: Span,
    positional: Vec<String>,
    rest: Option<String>,
    /// Keys in declared order, each with its default when it has one.
    keys: Vec<(String, Option<Sexp>)>,
    template: Sexp,
}

#[derive(Default, Debug)]
pub struct Macros {
    pub by_name: BTreeMap<String, Macro>,
    /// Macros refused where they were defined. Calls to them drop out without a second error.
    broken: BTreeSet<String>,
}

/// Forms the compiler defines. A macro may not take one of these names.
pub const BUILTIN_FORMS: &[&str] = &[
    "defmacro",
    "begin",
    "quote",
    "ref",
    "import",
    "tracks",
    "study-shapes",
    "research",
    "mix",
    "era",
    "fallacies",
    "const",
    "incident",
    "kinds",
    "build-groups",
    "dock-groups",
    "component",
    "def",
    "types",
    "gate",
];

const MAX_DEPTH: usize = 64;

/// How many nodes one top-level form may expand to. Templates may use an argument many times and
/// call each other in a chain, so without a budget a few lines could expand to billions of nodes.
const MAX_NODES: usize = 100_000;

/// Collects every `defmacro` from every file. Runs once, between parsing and expansion, because
/// a macro defined in one file may be used in another.
pub fn collect(files: &[Vec<Sexp>], sink: &mut Sink) -> Macros {
    let mut macros = Macros::default();
    for form in files.iter().flatten() {
        if form.head() != Some("defmacro") {
            continue;
        }
        let Some(m) = parse_defmacro(form, sink) else {
            continue;
        };
        if BUILTIN_FORMS.contains(&m.name.as_str()) {
            sink.push(
                Diagnostic::error(
                    "macro-name",
                    m.span,
                    format!("`{}` is a built-in form", m.name),
                )
                .label("a macro cannot take this name"),
            );
            continue;
        }
        if let Some(first) = macros.by_name.get(&m.name) {
            sink.push(
                Diagnostic::error(
                    "duplicate-macro",
                    m.span,
                    format!("the macro `{}` is defined twice", m.name),
                )
                .label("second definition")
                .note(first.span, "first defined here"),
            );
            continue;
        }
        macros.by_name.insert(m.name.clone(), m);
    }
    refuse_recursion(&mut macros, sink);
    macros
}

fn parse_defmacro(form: &Sexp, sink: &mut Sink) -> Option<Macro> {
    let items = form.list().unwrap_or_default();
    let shape = "(defmacro name (params …) `template)";
    let (Some(name), Some(params), Some(template), 4) = (
        items.get(1).and_then(Sexp::symbol),
        items.get(2).and_then(Sexp::list),
        items.get(3),
        items.len(),
    ) else {
        sink.push(
            Diagnostic::error("bad-form", form.span, "malformed defmacro")
                .help(format!("write {shape}")),
        );
        return None;
    };
    let Some(template) = template
        .list()
        .and_then(|l| (l.len() == 2 && l[0].symbol() == Some("quasiquote")).then(|| l[1].clone()))
    else {
        sink.push(
            Diagnostic::error(
                "bad-form",
                template.span,
                "a macro body is one quasiquoted template",
            )
            .help("start the body with a backquote: `(research …)"),
        );
        return None;
    };
    let mut m = Macro {
        name: name.to_string(),
        span: items[1].span,
        positional: Vec::new(),
        rest: None,
        keys: Vec::new(),
        template,
    };
    #[derive(PartialEq)]
    enum Mode {
        Positional,
        Rest,
        Key,
    }
    let mut mode = Mode::Positional;
    let mut seen = BTreeSet::new();
    for param in params {
        let (pname, default) = match (&param.kind, param.symbol()) {
            (_, Some("&rest")) => {
                mode = Mode::Rest;
                continue;
            }
            (_, Some("&key")) => {
                mode = Mode::Key;
                continue;
            }
            (_, Some(s)) => (s.to_string(), None),
            (Kind::List(l), _) if mode == Mode::Key && l.len() == 2 && l[0].symbol().is_some() => {
                (l[0].symbol().unwrap().to_string(), Some(l[1].clone()))
            }
            _ => {
                sink.push(Diagnostic::error(
                    "bad-form",
                    param.span,
                    "a parameter is a symbol, or `(name default)` after &key",
                ));
                return None;
            }
        };
        if !seen.insert(pname.clone()) {
            sink.push(Diagnostic::error(
                "bad-form",
                param.span,
                format!("the parameter `{pname}` appears twice"),
            ));
            return None;
        }
        match mode {
            Mode::Positional => m.positional.push(pname),
            Mode::Rest if m.rest.is_none() => m.rest = Some(pname),
            Mode::Rest => {
                sink.push(Diagnostic::error(
                    "bad-form",
                    param.span,
                    "&rest takes one parameter",
                ));
                return None;
            }
            Mode::Key => m.keys.push((pname, default)),
        }
    }
    Some(m)
}

/// Every top-level head a template can produce: its own head, and the heads inside `begin`. A
/// head built by `,(sym …)` is not known, so `sym` may not build a macro name; `eval` checks that.
fn heads(sexp: &Sexp, out: &mut BTreeSet<String>) {
    match sexp.head() {
        Some("begin") => sexp.list().unwrap()[1..]
            .iter()
            .for_each(|item| heads(item, out)),
        Some(head) => {
            out.insert(head.to_string());
        }
        None => {}
    }
}

fn refuse_recursion(macros: &mut Macros, sink: &mut Sink) {
    let graph: BTreeMap<String, Vec<String>> = macros
        .by_name
        .iter()
        .map(|(name, m)| {
            let mut found = BTreeSet::new();
            heads(&m.template, &mut found);
            (
                name.clone(),
                found
                    .into_iter()
                    .filter(|h| macros.by_name.contains_key(h))
                    .collect(),
            )
        })
        .collect();
    let mut bad = BTreeSet::new();
    for cycle in crate::graph::cycles(&graph) {
        let first = &cycle[0];
        let path = cycle
            .iter()
            .chain(std::iter::once(first))
            .cloned()
            .collect::<Vec<_>>()
            .join(" → ");
        let mut d = Diagnostic::error(
            "macro-recursion",
            macros.by_name[first].span,
            format!("the macro `{first}` expands into itself"),
        )
        .label("defined here")
        .help(format!(
            "macros may not recurse, so expansion always ends: {path}"
        ));
        for other in &cycle[1..] {
            d = d.note(
                macros.by_name[other].span,
                format!("`{other}` is part of the loop"),
            );
        }
        sink.push(d);
        bad.extend(cycle);
    }
    for name in bad {
        macros.by_name.remove(&name);
        macros.broken.insert(name);
    }
}

type Bindings = BTreeMap<String, Binding>;

#[derive(Clone)]
enum Binding {
    One(Sexp),
    Many(Vec<Sexp>, Span),
}

impl Macros {
    /// Expands one file's forms. Macro definitions drop out, `begin` splices, and every
    /// top-level call is replaced by its expansion.
    pub fn expand_file(&self, forms: &[Sexp]) -> (Vec<Sexp>, Sink) {
        let mut sink = Sink::default();
        let mut out = Vec::new();
        for form in forms {
            if form.head() != Some("defmacro") {
                let mut budget = MAX_NODES;
                self.expand(form.clone(), 0, &mut budget, &mut out, &mut sink);
            }
        }
        (out, sink)
    }

    fn expand(
        &self,
        form: Sexp,
        depth: usize,
        budget: &mut usize,
        out: &mut Vec<Sexp>,
        sink: &mut Sink,
    ) {
        let head = form.head().map(str::to_string);
        if head.as_deref() == Some("begin") {
            let Kind::List(items) = form.kind else {
                unreachable!()
            };
            for item in items.into_iter().skip(1) {
                self.expand(item, depth, budget, out, sink);
            }
            return;
        }
        if head.as_ref().is_some_and(|h| self.broken.contains(h)) {
            return;
        }
        let Some(m) = head.and_then(|h| self.by_name.get(&h)) else {
            out.push(form);
            return;
        };
        if *budget == 0 {
            // The error was reported where the budget ran out.
            return;
        }
        if depth >= MAX_DEPTH {
            sink.push(Diagnostic::error(
                "macro-depth",
                form.span,
                "macro expansion is too deep",
            ));
            return;
        }
        let Some(expanded) = self.call(m, &form, budget, sink) else {
            return;
        };
        if nesting(&expanded) > crate::reader::MAX_NESTING {
            sink.push(Diagnostic::error(
                "too-deep",
                form.span,
                format!(
                    "this call expands to forms that nest more than {} deep",
                    crate::reader::MAX_NESTING
                ),
            ));
            return;
        }
        self.expand(expanded, depth + 1, budget, out, sink);
    }

    fn call(&self, m: &Macro, form: &Sexp, budget: &mut usize, sink: &mut Sink) -> Option<Sexp> {
        let args = &form.list().unwrap()[1..];
        let mut bindings = Bindings::new();
        let mut i = 0;
        for name in &m.positional {
            let Some(arg) = args.get(i).filter(|a| a.keyword().is_none()) else {
                sink.push(
                    Diagnostic::error(
                        "macro-args",
                        form.span,
                        format!("`{}` needs the argument `{name}`", m.name),
                    )
                    .note(m.span, "macro defined here"),
                );
                return None;
            };
            bindings.insert(name.clone(), Binding::One(arg.clone()));
            i += 1;
        }
        let mut rest = Vec::new();
        let mut given = BTreeMap::new();
        while let Some(arg) = args.get(i) {
            if let (Some(key), false) = (arg.keyword(), m.keys.is_empty()) {
                if !m.keys.iter().any(|(k, _)| k == key) {
                    let known = m
                        .keys
                        .iter()
                        .map(|(k, _)| format!(":{k}"))
                        .collect::<Vec<_>>()
                        .join(", ");
                    sink.push(
                        Diagnostic::error(
                            "macro-args",
                            arg.span,
                            format!("`{}` takes no key `:{key}`", m.name),
                        )
                        .help(format!("its keys are {known}")),
                    );
                    return None;
                }
                let Some(value) = args.get(i + 1) else {
                    sink.push(Diagnostic::error(
                        "macro-args",
                        arg.span,
                        format!("`:{key}` needs a value"),
                    ));
                    return None;
                };
                if given.insert(key.to_string(), value.clone()).is_some() {
                    sink.push(Diagnostic::error(
                        "macro-args",
                        arg.span,
                        format!("`:{key}` is given twice"),
                    ));
                    return None;
                }
                i += 2;
            } else if m.rest.is_some() {
                rest.push(arg.clone());
                i += 1;
            } else {
                sink.push(
                    Diagnostic::error(
                        "macro-args",
                        arg.span,
                        format!("`{}` takes no more arguments", m.name),
                    )
                    .note(m.span, "macro defined here"),
                );
                return None;
            }
        }
        if let Some(name) = &m.rest {
            bindings.insert(name.clone(), Binding::Many(rest, form.span));
        }
        for (key, default) in &m.keys {
            let value = match (given.remove(key), default) {
                (Some(v), _) => v,
                (None, Some(d)) => relocate(d, form.span),
                (None, None) => {
                    sink.push(
                        Diagnostic::error(
                            "macro-args",
                            form.span,
                            format!("`{}` needs `:{key}`", m.name),
                        )
                        .note(m.span, "macro defined here"),
                    );
                    return None;
                }
            };
            bindings.insert(key.clone(), Binding::One(value));
        }
        let Some(out) = fill(
            &m.template,
            &bindings,
            form.span,
            &self.by_name,
            budget,
            sink,
        ) else {
            if *budget == 0 {
                sink.push(
                    Diagnostic::error(
                        "macro-size",
                        form.span,
                        format!("this call expands to more than {MAX_NODES} nodes"),
                    )
                    .note(m.span, "macro defined here"),
                );
            }
            return None;
        };
        out.into_iter().next()
    }
}

/// Gives template text the span of the call, so an error in it points where the macro was used.
fn relocate(sexp: &Sexp, span: Span) -> Sexp {
    let kind = match &sexp.kind {
        Kind::List(items) => Kind::List(items.iter().map(|i| relocate(i, span)).collect()),
        Kind::Row(items) => Kind::Row(items.iter().map(|i| relocate(i, span)).collect()),
        other => other.clone(),
    };
    Sexp::new(kind, span)
}

/// Fills a template. Returns a list because `,@x` turns into several forms.
fn fill(
    t: &Sexp,
    b: &Bindings,
    call: Span,
    macros: &BTreeMap<String, Macro>,
    budget: &mut usize,
    sink: &mut Sink,
) -> Option<Vec<Sexp>> {
    spend(budget, 1)?;
    let items = match &t.kind {
        Kind::List(items) | Kind::Row(items) => items,
        _ => return Some(vec![relocate(t, call)]),
    };
    match t.head() {
        Some("unquote") if items.len() == 2 => {
            let value = eval(&items[1], b, call, macros, sink)?;
            spend(budget, nodes(&value))?;
            return Some(vec![value]);
        }
        Some("unquote-splicing") if items.len() == 2 => {
            let value = eval(&items[1], b, call, macros, sink)?;
            spend(budget, nodes(&value))?;
            return match value {
                Sexp {
                    kind: Kind::List(inner) | Kind::Row(inner),
                    ..
                } => Some(inner),
                other => {
                    sink.push(
                        Diagnostic::error(
                            "macro-splice",
                            other.span,
                            format!("`,@` needs a list, found {}", other.describe()),
                        )
                        .note(items[1].span, "spliced here"),
                    );
                    None
                }
            };
        }
        Some("quasiquote") => {
            sink.push(Diagnostic::error(
                "macro-nested",
                t.span,
                "a template may not hold another quasiquote",
            ));
            return None;
        }
        _ => {}
    }
    let mut out = Vec::with_capacity(items.len());
    for item in items {
        out.extend(fill(item, b, call, macros, budget, sink)?);
    }
    let kind = if matches!(t.kind, Kind::List(_)) {
        Kind::List(out)
    } else {
        Kind::Row(out)
    };
    Some(vec![Sexp::new(kind, call)])
}

/// Takes `n` nodes from the budget. Using it up fails and leaves it at 0, which is how `call`
/// knows to report it and later calls know to stop without another error.
fn spend(budget: &mut usize, n: usize) -> Option<()> {
    if n < *budget {
        *budget -= n;
        Some(())
    } else {
        *budget = 0;
        None
    }
}

fn nodes(sexp: &Sexp) -> usize {
    match &sexp.kind {
        Kind::List(items) | Kind::Row(items) => 1 + items.iter().map(nodes).sum::<usize>(),
        _ => 1,
    }
}

fn nesting(sexp: &Sexp) -> usize {
    match &sexp.kind {
        Kind::List(items) | Kind::Row(items) => 1 + items.iter().map(nesting).max().unwrap_or(0),
        _ => 0,
    }
}

/// The expressions allowed after `,`: a parameter, `(sym …)`, or `(str …)`.
fn eval(
    e: &Sexp,
    b: &Bindings,
    call: Span,
    macros: &BTreeMap<String, Macro>,
    sink: &mut Sink,
) -> Option<Sexp> {
    if let Some(name) = e.symbol() {
        return match b.get(name) {
            Some(Binding::One(v)) => Some(v.clone()),
            Some(Binding::Many(items, span)) => Some(Sexp::new(Kind::List(items.clone()), *span)),
            None => {
                sink.push(Diagnostic::error(
                    "macro-unbound",
                    e.span,
                    format!("`{name}` is not a parameter of this macro"),
                ));
                None
            }
        };
    }
    let head = e.head();
    if let (Some(op @ ("sym" | "str")), Some(parts)) = (head, e.list()) {
        let mut joined = String::new();
        for part in &parts[1..] {
            let value = eval_part(part, b, call, macros, sink)?;
            match &value.kind {
                Kind::Symbol(s) | Kind::Str(s) | Kind::Keyword(s) => joined.push_str(s),
                Kind::Num(n) => joined.push_str(&n.to_string()),
                _ => {
                    sink.push(Diagnostic::error(
                        "macro-join",
                        value.span,
                        format!("`{op}` cannot join {}", value.describe()),
                    ));
                    return None;
                }
            }
        }
        let bad = match joined.as_bytes().first() {
            None => Some("is empty".to_string()),
            Some(b) if b.is_ascii_digit() => Some("starts with a digit".to_string()),
            Some(_) => crate::reader::bad_name_char(&joined).map(|c| format!("holds `{c}`")),
        };
        if let (Some(why), "sym") = (bad, op) {
            sink.push(
                Diagnostic::error(
                    "bad-name",
                    e.span,
                    format!("`sym` builds `{joined}`, which {why}"),
                )
                .help(format!(
                    "a name uses ASCII letters, digits, and {}",
                    crate::reader::NAME_PUNCTUATION
                )),
            );
            return None;
        }
        if op == "sym" && macros.contains_key(&joined) {
            sink.push(Diagnostic::error(
                "macro-recursion",
                e.span,
                format!("`sym` may not build the macro name `{joined}`"),
            ));
            return None;
        }
        let kind = if op == "sym" {
            Kind::Symbol(joined)
        } else {
            Kind::Str(joined)
        };
        return Some(Sexp::new(kind, call));
    }
    sink.push(
        Diagnostic::error(
            "macro-unquote",
            e.span,
            "only a parameter, `(sym …)`, or `(str …)` can follow `,`",
        )
        .help("templates substitute; they do not run code"),
    );
    None
}

fn eval_part(
    part: &Sexp,
    b: &Bindings,
    call: Span,
    macros: &BTreeMap<String, Macro>,
    sink: &mut Sink,
) -> Option<Sexp> {
    match &part.kind {
        Kind::Str(_) | Kind::Num(_) => Some(part.clone()),
        _ => eval(part, b, call, macros, sink),
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::reader::read;
    use crate::source::FileId;

    fn run(text: &str) -> (Vec<String>, Vec<&'static str>) {
        let (forms, read_sink) = read(FileId(0), text);
        assert!(read_sink.items.is_empty());
        let mut sink = Sink::default();
        let macros = collect(std::slice::from_ref(&forms), &mut sink);
        let (out, expand_sink) = macros.expand_file(&forms);
        sink.extend(expand_sink);
        (
            out.iter().map(ToString::to_string).collect(),
            sink.items.iter().map(|d| d.code).collect(),
        )
    }

    #[test]
    fn substitutes_keys_defaults_rest_and_sym() {
        let (out, errors) = run(
            "(defmacro fw (id &key (cost 20) era &rest tags) `(research ,(sym \"fw-\" id) :cost ,cost :era ,era :tags (a ,@tags)))
             (fw laravel :era 3 x y)",
        );
        assert_eq!(errors, Vec::<&str>::new());
        assert_eq!(out, ["(research fw-laravel :cost 20 :era 3 :tags (a x y))"]);
    }

    #[test]
    fn sym_builds_only_names_the_reader_would_accept() {
        // This name used to reach the generated TypeScript as code.
        let (out, errors) = run(
            "(defmacro mk (id) `(def ,(sym \"x = 1; globalThis.pwned = 1; const y\" id) 1))
             (mk z)",
        );
        assert_eq!((out, errors), (vec![], vec!["bad-name"]));
        let (_, errors) = run("(defmacro mk (id) `(def ,(sym id) 1)) (mk \"9lives\")");
        assert_eq!(errors, ["bad-name"]);
    }

    #[test]
    fn a_call_that_grows_without_bound_stops_at_the_budget() {
        // Each macro doubles its argument, so 40 levels would be 2^40 nodes.
        let mut deep = String::from("(defmacro m0 (x) `(leaf ,x))");
        let mut wide = String::from("(defmacro w0 () `(leaf))");
        let mut nested = String::from("(defmacro n0 (x) `(leaf ,x))");
        for i in 1..40 {
            deep += &format!("(defmacro m{i} (x) `(m{} (,x ,x)))", i - 1);
            wide += &format!("(defmacro w{i} () `(begin (w{0}) (w{0})))", i - 1);
            nested += &format!("(defmacro n{i} (x) `(n{} ((((((((,x))))))))))", i - 1);
        }
        assert_eq!(run(&(deep + "(m39 1)")).1, ["macro-size"]);
        assert_eq!(run(&(wide + "(w39)")).1, ["macro-size"]);
        assert_eq!(run(&(nested + "(n39 1)")).1, ["too-deep"]);
    }

    #[test]
    fn begin_splices_and_macros_call_macros() {
        let (out, errors) = run("(defmacro one (x) `(item ,x))
             (defmacro two (a b) `(begin (one ,a) (one ,b)))
             (two p q)");
        assert_eq!(errors, Vec::<&str>::new());
        assert_eq!(out, ["(item p)", "(item q)"]);
    }

    #[test]
    fn refuses_mutual_recursion_at_the_definition() {
        let (_, errors) = run("(defmacro a (x) `(b ,x)) (defmacro b (x) `(a ,x)) (a 1)");
        assert_eq!(errors, ["macro-recursion"]);
    }

    #[test]
    fn reports_bad_calls() {
        let (_, errors) =
            run("(defmacro m (x &key k) `(r ,x ,k)) (m) (m 1) (m 1 :z 2) (m 1 :k 2 3)");
        assert_eq!(
            errors,
            ["macro-args", "macro-args", "macro-args", "macro-args"]
        );
    }

    #[test]
    fn a_list_in_a_data_position_is_not_a_call() {
        let (out, errors) =
            run("(defmacro fw (id) `(research ,id :unlocks (fw ,id))) (fw x) (other (fw y))");
        assert_eq!(errors, Vec::<&str>::new());
        assert_eq!(out, ["(research x :unlocks (fw x))", "(other (fw y))"]);
    }

    #[test]
    fn calls_to_a_refused_macro_report_nothing_more() {
        let (_, errors) = run("(defmacro a (x) `(begin (a ,x))) (a 1) (a 2)");
        assert_eq!(errors, ["macro-recursion"]);
    }

    #[test]
    fn unquote_runs_no_code() {
        let (_, errors) = run("(defmacro m (x) `(r ,(+ x 1))) (m 1)");
        assert_eq!(errors, ["macro-unquote"]);
    }

    #[test]
    fn substituted_arguments_keep_their_own_span() {
        let text = "(defmacro m (x) `(r ,x)) (m hello)";
        let (forms, _) = read(FileId(0), text);
        let mut sink = Sink::default();
        let macros = collect(std::slice::from_ref(&forms), &mut sink);
        let (out, _) = macros.expand_file(&forms);
        let hello = &out[0].list().unwrap()[1];
        assert_eq!(
            &text[hello.span.start as usize..hello.span.end as usize],
            "hello"
        );
    }
}
