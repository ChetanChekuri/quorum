//! Sandboxes: a Board, its objectives, and the Incident each one teaches.
//!
//! A Sandbox is content, not a hand-written function. `(sandbox …)` declares the Board, the
//! starting research and users, and one `(objective …)` per step. `(sandbox-themes …)` orders the
//! themes the title screen groups them by, and `(sandbox-research …)` names a list of Research a
//! Sandbox can require.
//!
//! A `:link` is a path: `(users -> lb -> server1 server2 -> database)` draws an edge across every
//! arrow, from each Node on one side to each Node on the other.
//!
//! qmc checks the references that a plain TypeScript array could not: a Node names a Component, a
//! Link joins Nodes on the Board, an Incident exists, a mix names real kinds, and a condition reads
//! only the arguments its kind takes. The generated data is declarative: the Simulation builds the
//! Game and the condition functions from it.

use crate::diag::{suggest, Diagnostic, Sink};
use crate::lower::{camel, Catalog, Mix, MixRef, Name, Spanned};
use crate::num::{Number, Ratio, Unit};
use crate::reader::{Kind, Sexp};
use crate::source::Span;
use std::collections::{BTreeMap, BTreeSet};

#[derive(Debug)]
pub struct Sandbox {
    pub id: Name,
    pub name: String,
    pub theme: Name,
    pub era: Name,
    pub users: Number,
    pub research: Vec<Name>,
    pub nodes: Vec<Node>,
    pub links: Vec<Link>,
    pub mix: Option<MixRef>,
    pub cash: Option<Number>,
    pub objectives: Vec<Objective>,
    pub span: Span,
}

#[derive(Debug)]
pub struct Node {
    pub id: String,
    pub component: Name,
    pub x: Number,
    pub y: Number,
    pub fields: Vec<Field>,
    pub span: Span,
}

#[derive(Debug)]
pub struct Link {
    pub from: String,
    pub to: String,
    pub fields: Vec<Field>,
    pub span: Span,
}

#[derive(Clone, Debug)]
pub struct Field {
    /// The Node or Link key, in camel case: `:upgraded-at` is `upgradedAt`.
    pub key: String,
    pub value: FieldValue,
    pub span: Span,
}

#[derive(Debug, Clone)]
pub enum FieldValue {
    Num(Number),
    Text(String),
    Flag(bool),
    List(Vec<Name>),
}

#[derive(Debug)]
pub struct SandboxResearch {
    pub name: Name,
    pub members: Vec<Name>,
    pub span: Span,
}

#[derive(Debug)]
pub struct Objective {
    pub goal: String,
    pub hold: Number,
    pub users: Option<Number>,
    pub incident: Option<Incident>,
    pub condition: Condition,
    pub span: Span,
}

#[derive(Debug)]
pub struct Incident {
    pub kind: Name,
    pub only: Option<Name>,
    pub survive: bool,
    pub magnitude: Option<Number>,
    pub span: Span,
}

#[derive(Debug)]
pub struct Condition {
    /// The kind's name, from [`CONDITIONS`].
    pub kind: &'static str,
    /// Named arguments in the kind's order. An omitted optional argument is absent.
    pub args: Vec<(&'static str, FieldValue, Span)>,
    pub span: Span,
}

#[derive(Clone, Copy)]
enum ArgType {
    /// A share from 0 to 1, written as `90%` or `0.9`.
    Share,
    /// A plain number that is not negative.
    Number,
    /// An Incident id.
    Incident,
    /// The named game state an `answering` objective also accepts.
    Unless,
}

struct ConditionKind {
    name: &'static str,
    /// `(DSL key, generated field, type)`, in the order the generated data writes them.
    args: &'static [(&'static str, &'static str, ArgType)],
    /// How many trailing arguments may be left out.
    optional: usize,
}

const CONDITIONS: &[ConditionKind] = &[
    ConditionKind {
        name: "apdex",
        args: &[("target", "apdex", ArgType::Share)],
        optional: 0,
    },
    ConditionKind {
        name: "serve",
        args: &[("apdex", "apdex", ArgType::Share)],
        optional: 0,
    },
    ConditionKind {
        name: "within",
        args: &[
            ("apdex", "apdex", ArgType::Share),
            ("burn", "burn", ArgType::Number),
        ],
        optional: 0,
    },
    ConditionKind {
        name: "draining",
        args: &[
            ("apdex", "apdex", ArgType::Share),
            ("depth", "depth", ArgType::Number),
        ],
        optional: 0,
    },
    ConditionKind {
        name: "fast",
        args: &[("p99", "p99", ArgType::Number)],
        optional: 0,
    },
    ConditionKind {
        name: "checkout",
        args: &[("apdex", "apdex", ArgType::Share)],
        optional: 0,
    },
    ConditionKind {
        name: "steady-reads",
        args: &[
            ("p99", "p99", ArgType::Number),
            ("burn", "burn", ArgType::Number),
        ],
        optional: 1,
    },
    ConditionKind {
        name: "fresh",
        args: &[],
        optional: 0,
    },
    ConditionKind {
        name: "nearby",
        args: &[
            ("apdex", "apdex", ArgType::Share),
            ("mean", "mean", ArgType::Number),
        ],
        optional: 0,
    },
    ConditionKind {
        name: "keeps-customers",
        args: &[
            ("apdex", "apdex", ArgType::Share),
            ("min-users", "minUsers", ArgType::Number),
        ],
        optional: 0,
    },
    ConditionKind {
        name: "delivering",
        args: &[],
        optional: 0,
    },
    ConditionKind {
        name: "answering",
        args: &[
            ("apdex", "apdex", ArgType::Share),
            ("unless", "unless", ArgType::Unless),
            ("tolerance", "tolerance", ArgType::Number),
        ],
        optional: 0,
    },
    ConditionKind {
        name: "uncompromised",
        args: &[("apdex", "apdex", ArgType::Share)],
        optional: 0,
    },
    ConditionKind {
        name: "back-within",
        args: &[("seconds", "seconds", ArgType::Number)],
        optional: 0,
    },
    ConditionKind {
        name: "drilled",
        args: &[],
        optional: 0,
    },
    ConditionKind {
        name: "drilled-and-quiet",
        args: &[],
        optional: 0,
    },
    ConditionKind {
        name: "shielded",
        args: &[("apdex", "apdex", ArgType::Share)],
        optional: 0,
    },
    ConditionKind {
        name: "shut-out",
        args: &[
            ("incident", "incident", ArgType::Incident),
            ("min-users", "minUsers", ArgType::Number),
        ],
        optional: 0,
    },
    ConditionKind {
        name: "no-personal-page",
        args: &[],
        optional: 0,
    },
    ConditionKind {
        name: "connected",
        args: &[("apdex", "apdex", ArgType::Share)],
        optional: 0,
    },
    ConditionKind {
        name: "kept-most",
        args: &[("apdex", "apdex", ArgType::Share)],
        optional: 0,
    },
];

const UNLESS: &[&str] = &["rolling-back", "config-answered"];

fn fail(code: &'static str, span: Span, message: impl Into<String>) -> Diagnostic {
    Diagnostic::error(code, span, message.into())
}

fn error(span: Span, message: impl Into<String>) -> Diagnostic {
    fail("sandbox", span, message)
}

fn name_of(sexp: &Sexp) -> Option<Name> {
    sexp.symbol().map(|s| Name {
        text: s.to_string(),
        span: sexp.span,
    })
}

fn name(sexp: &Sexp, what: &str, sink: &mut Sink) -> Option<Name> {
    name_of(sexp).or_else(|| {
        sink.push(
            fail(
                "expected-name",
                sexp.span,
                format!("{what} is a name, found {}", sexp.describe()),
            )
            .label("expected a name"),
        );
        None
    })
}

fn string(sexp: &Sexp, what: &str, sink: &mut Sink) -> Option<String> {
    match &sexp.kind {
        Kind::Str(s) => Some(s.clone()),
        _ => {
            sink.push(
                fail(
                    "expected-text",
                    sexp.span,
                    format!("{what} is a string, found {}", sexp.describe()),
                )
                .label("expected a string"),
            );
            None
        }
    }
}

fn flag(sexp: &Sexp, what: &str, sink: &mut Sink) -> Option<bool> {
    match sexp.symbol() {
        Some("true") => Some(true),
        Some("false") => Some(false),
        _ => {
            sink.push(
                fail(
                    "expected-flag",
                    sexp.span,
                    format!("{what} is true or false, found {}", sexp.describe()),
                )
                .label("expected true or false"),
            );
            None
        }
    }
}

fn number(sexp: &Sexp, what: &str, sink: &mut Sink) -> Option<Number> {
    let Kind::Num(n) = sexp.kind else {
        sink.push(fail(
            "expected-number",
            sexp.span,
            format!("{what} is a number, found {}", sexp.describe()),
        ));
        return None;
    };
    if n.unit != Unit::None {
        sink.push(fail(
            "unit",
            sexp.span,
            format!("{what} is a plain number, found {n}"),
        ));
        return None;
    }
    Some(n)
}

fn count(sexp: &Sexp, what: &str, min: i128, sink: &mut Sink) -> Option<Number> {
    let n = number(sexp, what, sink)?;
    if !n.value.is_int() || n.value.num < min {
        sink.push(fail(
            "range",
            sexp.span,
            format!("{what} is a whole number of at least {min}, found {n}"),
        ));
        return None;
    }
    Some(n)
}

fn share(sexp: &Sexp, what: &str, sink: &mut Sink) -> Option<Number> {
    let Kind::Num(n) = sexp.kind else {
        sink.push(fail(
            "expected-share",
            sexp.span,
            format!("{what} is a share, found {}", sexp.describe()),
        ));
        return None;
    };
    if n.unit != Unit::None && n.unit != Unit::Percent {
        sink.push(fail(
            "unit",
            sexp.span,
            format!("{what} is a share, found {n}"),
        ));
        return None;
    }
    let value = n.base();
    if value < Ratio::int(0) || value > Ratio::int(1) {
        sink.push(fail(
            "range",
            sexp.span,
            format!("{what} is between 0 and 1, found {n}"),
        ));
        return None;
    }
    Some(n)
}

/// The keyword pairs of a form, starting at `start`. A repeated key is an error unless it is in
/// `repeatable`, which the Sandbox form uses for its Node, Link, and Objective lists.
fn pairs<'a>(
    items: &'a [Sexp],
    start: usize,
    allowed: &[&str],
    repeatable: &[&str],
    what: &str,
    sink: &mut Sink,
) -> Option<Vec<(&'a str, &'a Sexp)>> {
    let mut seen: BTreeMap<&str, Span> = BTreeMap::new();
    let mut out = Vec::new();
    let mut ok = true;
    let mut at = start;
    while at < items.len() {
        let Some(key) = items[at].keyword() else {
            sink.push(fail(
                "expected-key",
                items[at].span,
                format!("expected a :key in {what}, found {}", items[at].describe()),
            ));
            ok = false;
            at += 1;
            continue;
        };
        if !allowed.is_empty() && !allowed.contains(&key) {
            let mut d = fail(
                "unknown-key",
                items[at].span,
                format!("{what} takes no `:{key}`"),
            );
            if let Some(s) = suggest(key, allowed.iter().copied()) {
                d = d.help(format!("did you mean `:{s}`?"));
            }
            sink.push(d);
            ok = false;
        }
        let Some(value) = items.get(at + 1) else {
            sink.push(fail(
                "missing-value",
                items[at].span,
                format!("`:{key}` needs a value"),
            ));
            return None;
        };
        if !repeatable.contains(&key) {
            if let Some(first) = seen.insert(key, items[at].span) {
                sink.push(
                    fail(
                        "duplicate-key",
                        items[at].span,
                        format!("`:{key}` is given twice"),
                    )
                    .note(first, "first given here"),
                );
                ok = false;
            }
        }
        out.push((key, value));
        at += 2;
    }
    ok.then_some(out)
}

fn required<'a>(
    fields: &[(&str, &'a Sexp)],
    key: &str,
    what: &str,
    span: Span,
    sink: &mut Sink,
) -> Option<&'a Sexp> {
    one(fields, key).or_else(|| {
        sink.push(
            fail("missing-key", span, format!("{what} needs `:{key}`")).label(format!("no :{key}")),
        );
        None
    })
}

fn one<'a>(fields: &[(&str, &'a Sexp)], key: &str) -> Option<&'a Sexp> {
    fields
        .iter()
        .find(|(k, _)| *k == key)
        .map(|(_, value)| *value)
}

fn many<'a>(fields: &[(&str, &'a Sexp)], key: &str) -> Vec<&'a Sexp> {
    fields
        .iter()
        .filter(|(k, _)| *k == key)
        .map(|(_, value)| *value)
        .collect()
}

pub fn lower_sandbox(form: &Sexp, sink: &mut Sink) -> Option<Sandbox> {
    const KEYS: &[&str] = &[
        "name",
        "theme",
        "era",
        "users",
        "research",
        "mix",
        "cash",
        "node",
        "link",
        "objective",
    ];
    const REPEAT: &[&str] = &["node", "link", "objective"];
    let items = form.list()?;
    let Some(id) = items.get(1).and_then(|s| name(s, "a Sandbox id", sink)) else {
        sink.push(fail(
            "bad-form",
            form.span,
            "write (sandbox ID :name … :theme … :era … :users …)",
        ));
        return None;
    };
    let fields = pairs(items, 2, KEYS, REPEAT, "a Sandbox", sink)?;
    let title = required(&fields, "name", "a Sandbox", form.span, sink)
        .and_then(|v| string(v, "a Sandbox name", sink))?;
    let theme = required(&fields, "theme", "a Sandbox", form.span, sink)
        .and_then(|v| name(v, "a Sandbox theme", sink))?;
    let era = required(&fields, "era", "a Sandbox", form.span, sink)
        .and_then(|v| name(v, "a Sandbox Era", sink))?;
    let users = required(&fields, "users", "a Sandbox", form.span, sink)
        .and_then(|v| count(v, "Sandbox users", 1, sink))?;
    let research = one(&fields, "research")
        .map(|v| names(v, "Sandbox research", sink))
        .unwrap_or_default();
    let mix = one(&fields, "mix").and_then(|v| mix_of(v, sink));
    let cash = one(&fields, "cash").and_then(|v| number(v, "Sandbox cash", sink));
    let mut nodes = Vec::new();
    for node in many(&fields, "node") {
        if let Some(node) = node_of(node, sink) {
            nodes.push(node);
        }
    }
    let mut links = Vec::new();
    for link in many(&fields, "link") {
        links.extend(links_of(link, sink));
    }
    let mut objectives = Vec::new();
    for objective in many(&fields, "objective") {
        if let Some(objective) = objective_of(objective, sink) {
            objectives.push(objective);
        }
    }
    Some(Sandbox {
        id,
        name: title,
        theme,
        era,
        users,
        research,
        nodes,
        links,
        mix,
        cash,
        objectives,
        span: form.span,
    })
}

pub fn lower_themes(form: &Sexp, sink: &mut Sink) -> Vec<Name> {
    let items = form.list().unwrap_or_default();
    let mut out = Vec::new();
    for item in &items[1..] {
        if let Some(item) = name(item, "a Sandbox theme", sink) {
            out.push(item);
        }
    }
    out
}

pub fn lower_research(form: &Sexp, sink: &mut Sink) -> Option<SandboxResearch> {
    let items = form.list()?;
    let Some(set_name) = items.get(1).and_then(name_of) else {
        sink.push(fail(
            "bad-form",
            form.span,
            "write (sandbox-research NAME research…)",
        ));
        return None;
    };
    let members = items[2..]
        .iter()
        .filter_map(|item| name(item, "a Research or research-set name", sink))
        .collect();
    Some(SandboxResearch {
        name: set_name,
        members,
        span: form.span,
    })
}

fn names(sexp: &Sexp, what: &str, sink: &mut Sink) -> Vec<Name> {
    let Some(items) = sexp.list() else {
        sink.push(fail(
            "expected-list",
            sexp.span,
            format!("{what} is a list of names, found {}", sexp.describe()),
        ));
        return Vec::new();
    };
    items
        .iter()
        .filter_map(|item| name(item, what, sink))
        .collect()
}

fn mix_of(sexp: &Sexp, sink: &mut Sink) -> Option<MixRef> {
    match &sexp.kind {
        Kind::Symbol(s) => Some(MixRef::Named(Name {
            text: s.clone(),
            span: sexp.span,
        })),
        Kind::List(items) => {
            let start = usize::from(items.first().and_then(|i| i.symbol()) == Some("mix"));
            mix_from(&items[start..], sexp.span, sink).map(MixRef::Inline)
        }
        _ => {
            sink.push(fail(
                "bad-value",
                sexp.span,
                "a Sandbox mix is a mix name or (:kind share …)",
            ));
            None
        }
    }
}

fn mix_from(items: &[Sexp], span: Span, sink: &mut Sink) -> Option<Mix> {
    let mut shares = Vec::new();
    let mut ok = true;
    for pair in items.chunks(2) {
        match pair {
            [key, value] if key.keyword().is_some() => {
                let kind = Name {
                    text: key.keyword().unwrap().to_string(),
                    span: key.span,
                };
                match share(value, "a mix share", sink) {
                    Some(share) => shares.push((
                        kind,
                        Spanned {
                            value: share,
                            span: value.span,
                        },
                    )),
                    None => ok = false,
                }
            }
            _ => {
                sink.push(fail(
                    "expected-key",
                    pair[0].span,
                    "a mix is :kind share pairs, like :page 60%",
                ));
                ok = false;
            }
        }
    }
    ok.then_some(Mix {
        name: None,
        shares,
        span,
    })
}

fn node_of(sexp: &Sexp, sink: &mut Sink) -> Option<Node> {
    let Some(items) = sexp.list() else {
        sink.push(fail(
            "bad-form",
            sexp.span,
            "write :node (:id ID :component COMPONENT :x X :y Y :field value…)",
        ));
        return None;
    };
    let fields = pairs(items, 0, &[], &[], "a Node", sink)?;
    let id = required(&fields, "id", "a Node", sexp.span, sink)
        .and_then(|v| name(v, "a Node id", sink))?;
    let component = required(&fields, "component", "a Node", sexp.span, sink)
        .and_then(|v| name(v, "a Node Component", sink))?;
    let x = required(&fields, "x", "a Node", sexp.span, sink)
        .and_then(|v| number(v, "a Node x", sink))?;
    let y = required(&fields, "y", "a Node", sexp.span, sink)
        .and_then(|v| number(v, "a Node y", sink))?;
    let settings = fields
        .into_iter()
        .filter(|(key, _)| !matches!(*key, "id" | "component" | "x" | "y"))
        .collect();
    Some(Node {
        id: id.text,
        component,
        x,
        y,
        fields: field_list(settings, sink),
        span: sexp.span,
    })
}

/// `:link (users -> lb -> server1 server2 -> database :timeout 1)` draws every Link along the
/// path: every Node on the left of an arrow reaches every Node on its right. Fields apply to every
/// Link the path draws.
fn links_of(sexp: &Sexp, sink: &mut Sink) -> Vec<Link> {
    let Some(items) = sexp.list() else {
        sink.push(fail("bad-form", sexp.span, "write :link (FROM -> TO)"));
        return Vec::new();
    };
    let fields_at = items
        .iter()
        .position(|item| item.keyword().is_some())
        .unwrap_or(items.len());
    let Some(fields) = pairs(items, fields_at, &[], &[], "a Link", sink) else {
        return Vec::new();
    };
    let fields = field_list(fields, sink);
    let mut segments: Vec<Vec<Name>> = vec![Vec::new()];
    for item in &items[..fields_at] {
        if item.symbol() == Some("->") {
            segments.push(Vec::new());
        } else if let Some(node) = name_of(item) {
            segments.last_mut().unwrap().push(node);
        } else {
            sink.push(
                fail(
                    "expected-name",
                    item.span,
                    format!(
                        "a Link path is Node names joined with ->, found {}",
                        item.describe()
                    ),
                )
                .label("expected a Node name or ->"),
            );
        }
    }
    if segments.len() < 2 {
        sink.push(
            fail("bad-form", sexp.span, "write :link (FROM -> TO)").label("no -> in the path"),
        );
        return Vec::new();
    }
    if segments.iter().any(|segment| segment.is_empty()) {
        sink.push(
            fail("bad-form", sexp.span, "every -> needs a Node on each side")
                .label("empty part of the path"),
        );
        return Vec::new();
    }
    let mut links = Vec::new();
    for pair in segments.windows(2) {
        for from in &pair[0] {
            for to in &pair[1] {
                links.push(Link {
                    from: from.text.clone(),
                    to: to.text.clone(),
                    fields: fields.clone(),
                    span: sexp.span,
                });
            }
        }
    }
    links
}

fn field_list(fields: Vec<(&str, &Sexp)>, sink: &mut Sink) -> Vec<Field> {
    fields
        .into_iter()
        .filter_map(|(key, sexp)| {
            Some(Field {
                key: camel(key),
                value: field_value(sexp, sink)?,
                span: sexp.span,
            })
        })
        .collect()
}

fn field_value(sexp: &Sexp, sink: &mut Sink) -> Option<FieldValue> {
    match &sexp.kind {
        Kind::Num(n) => Some(FieldValue::Num(*n)),
        Kind::Str(s) => Some(FieldValue::Text(s.clone())),
        Kind::Symbol(s) if s == "true" => Some(FieldValue::Flag(true)),
        Kind::Symbol(s) if s == "false" => Some(FieldValue::Flag(false)),
        Kind::Symbol(s) => Some(FieldValue::Text(s.clone())),
        Kind::List(items) => Some(FieldValue::List(
            items
                .iter()
                .filter_map(|item| name(item, "a list item", sink))
                .collect(),
        )),
        _ => {
            sink.push(error(
                sexp.span,
                format!("expected a value, found {}", sexp.describe()),
            ));
            None
        }
    }
}

fn objective_of(sexp: &Sexp, sink: &mut Sink) -> Option<Objective> {
    let items = sexp.list()?;
    if items.first().and_then(|i| i.symbol()) != Some("objective") {
        sink.push(fail(
            "bad-form",
            sexp.span,
            "write (objective :goal … :hold … :condition …)",
        ));
        return None;
    }
    let fields = pairs(
        items,
        1,
        &["goal", "hold", "users", "incident", "condition"],
        &[],
        "an objective",
        sink,
    )?;
    let goal = required(&fields, "goal", "an objective", sexp.span, sink)
        .and_then(|v| string(v, "an objective goal", sink))?;
    let hold = required(&fields, "hold", "an objective", sexp.span, sink)
        .and_then(|v| count(v, "an objective hold", 1, sink))?;
    let users = one(&fields, "users").and_then(|v| count(v, "objective users", 1, sink));
    let incident = one(&fields, "incident").and_then(|v| incident_of(v, sink));
    let condition = required(&fields, "condition", "an objective", sexp.span, sink)
        .and_then(|v| condition_of(v, sink))?;
    Some(Objective {
        goal,
        hold,
        users,
        incident,
        condition,
        span: sexp.span,
    })
}

fn incident_of(sexp: &Sexp, sink: &mut Sink) -> Option<Incident> {
    let Some(items) = sexp.list() else {
        sink.push(fail(
            "bad-form",
            sexp.span,
            "write :incident (:kind KIND :only COMPONENT :survive false :magnitude 4)",
        ));
        return None;
    };
    let fields = pairs(
        items,
        0,
        &["kind", "only", "survive", "magnitude"],
        &[],
        "an objective Incident",
        sink,
    )?;
    let kind = required(&fields, "kind", "an Incident", sexp.span, sink)
        .and_then(|v| name(v, "an Incident kind", sink))?;
    let only = one(&fields, "only").and_then(|v| name(v, "an Incident Component", sink));
    let survive = one(&fields, "survive")
        .map(|v| flag(v, "Incident survive", sink))
        .unwrap_or(Some(true))?;
    let magnitude =
        one(&fields, "magnitude").and_then(|v| number(v, "an Incident magnitude", sink));
    Some(Incident {
        kind,
        only,
        survive,
        magnitude,
        span: sexp.span,
    })
}

fn condition_of(sexp: &Sexp, sink: &mut Sink) -> Option<Condition> {
    let items = sexp.list()?;
    let Some(kind) = items.first().and_then(|i| i.symbol()) else {
        sink.push(fail(
            "bad-form",
            sexp.span,
            "a condition starts with its name, like (serve :apdex 90%)",
        ));
        return None;
    };
    let Some(spec) = CONDITIONS.iter().find(|c| c.name == kind) else {
        let mut d = fail(
            "unknown-condition",
            sexp.span,
            format!("there is no condition `{kind}`"),
        );
        if let Some(s) = suggest(kind, CONDITIONS.iter().map(|c| c.name)) {
            d = d.help(format!("did you mean `{s}`?"));
        }
        sink.push(d);
        return None;
    };
    if spec.args.is_empty() && items.len() > 1 {
        sink.push(
            fail(
                "bad-args",
                sexp.span,
                format!("`{}` takes no arguments", spec.name),
            )
            .label("remove the values"),
        );
        return None;
    }
    let allowed: Vec<&str> = spec.args.iter().map(|(key, _, _)| *key).collect();
    let fields = pairs(items, 1, &allowed, &[], "a condition", sink)?;
    let required_count = spec.args.len() - spec.optional;
    let mut out = Vec::new();
    for (at, (key, field, ty)) in spec.args.iter().enumerate() {
        let arg = if at < required_count {
            required(&fields, key, "a condition", sexp.span, sink)
        } else {
            one(&fields, key)
        };
        let Some(arg) = arg else {
            continue;
        };
        let value = match ty {
            ArgType::Share => share(arg, "a condition apdex", sink).map(FieldValue::Num),
            ArgType::Number => number(arg, "a condition argument", sink).map(FieldValue::Num),
            ArgType::Incident => {
                name(arg, "a condition Incident", sink).map(|name| FieldValue::Text(name.text))
            }
            ArgType::Unless => match arg.symbol() {
                Some(word) if UNLESS.contains(&word) => Some(FieldValue::Text(word.to_string())),
                _ => {
                    sink.push(
                        fail(
                            "unknown-value",
                            arg.span,
                            format!(
                                "an answering condition unless is one of {}",
                                UNLESS.join(", ")
                            ),
                        )
                        .label("unknown state"),
                    );
                    None
                }
            },
        };
        if let Some(value) = value {
            out.push((*field, value, arg.span));
        }
    }
    Some(Condition {
        kind: spec.name,
        args: out,
        span: sexp.span,
    })
}

fn unknown<'a>(
    code: &'static str,
    name: &Name,
    what: &str,
    choices: impl IntoIterator<Item = &'a str>,
) -> Diagnostic {
    let mut d = Diagnostic::error(
        code,
        name.span,
        format!("there is no {what} `{}`", name.text),
    )
    .label("not defined");
    if let Some(s) = suggest(&name.text, choices) {
        d = d.help(format!("did you mean `{s}`?"));
    }
    d
}

/// A list of Research names, with each research set expanded and each id kept once. A name that
/// names an unknown Research or set is dropped; the check reports it.
fn research_names<'a>(names: &'a [Name], catalog: &'a Catalog) -> Vec<&'a str> {
    let research: BTreeSet<&str> = catalog
        .research
        .iter()
        .map(|r| r.id.text.as_str())
        .collect();
    let groups: BTreeMap<&str, &SandboxResearch> = catalog
        .sandbox_research
        .iter()
        .map(|group| (group.name.text.as_str(), group))
        .collect();
    let mut out: Vec<&str> = Vec::new();
    let mut active: BTreeSet<&str> = BTreeSet::new();
    fn expand<'a>(
        name: &'a Name,
        research: &BTreeSet<&str>,
        groups: &BTreeMap<&str, &'a SandboxResearch>,
        out: &mut Vec<&'a str>,
        active: &mut BTreeSet<&'a str>,
    ) {
        if research.contains(name.text.as_str()) {
            if !out.contains(&name.text.as_str()) {
                out.push(&name.text);
            }
            return;
        }
        let Some(group) = groups.get(name.text.as_str()) else {
            return;
        };
        if !active.insert(group.name.text.as_str()) {
            return;
        }
        for member in &group.members {
            expand(member, research, groups, out, active);
        }
        active.remove(group.name.text.as_str());
    }
    for name in names {
        expand(name, &research, &groups, &mut out, &mut active);
    }
    out
}

fn research_ids<'a>(sandbox: &'a Sandbox, catalog: &'a Catalog) -> Vec<&'a str> {
    research_names(&sandbox.research, catalog)
}

fn mix_shares<'a>(mix: &'a MixRef, catalog: &'a Catalog) -> Option<&'a Mix> {
    match mix {
        MixRef::Inline(mix) => Some(mix),
        MixRef::Named(name) => catalog
            .mixes
            .iter()
            .find(|m| m.name.as_ref().is_some_and(|n| n.text == name.text)),
    }
}

pub fn check(catalog: &Catalog) -> Sink {
    let mut sink = Sink::default();
    let components: BTreeSet<&str> = catalog
        .components
        .iter()
        .map(|c| c.id.text.as_str())
        .collect();
    let research: BTreeSet<&str> = catalog
        .research
        .iter()
        .map(|r| r.id.text.as_str())
        .collect();
    let incidents: BTreeSet<&str> = catalog
        .incidents
        .iter()
        .map(|i| i.id.text.as_str())
        .collect();
    let research_groups: BTreeSet<&str> = catalog
        .sandbox_research
        .iter()
        .map(|g| g.name.text.as_str())
        .collect();
    let themes: BTreeSet<&str> = catalog
        .sandbox_themes
        .iter()
        .map(|t| t.text.as_str())
        .collect();
    let request_kinds: BTreeSet<&str> = catalog
        .request_kinds
        .iter()
        .map(|k| k.text.as_str())
        .collect();

    let mut theme_seen: BTreeMap<&str, Span> = BTreeMap::new();
    for theme in &catalog.sandbox_themes {
        if let Some(first) = theme_seen.insert(&theme.text, theme.span) {
            sink.push(
                fail(
                    "duplicate",
                    theme.span,
                    format!("the Sandbox theme `{}` is declared twice", theme.text),
                )
                .note(first, "first declared here"),
            );
        }
    }
    if !catalog.sandboxes.is_empty() && catalog.sandbox_themes.is_empty() {
        sink.push(
            fail(
                "no-themes",
                catalog.sandboxes[0].span,
                "Sandboxes need (sandbox-themes …) to order their themes",
            )
            .label("no themes declared"),
        );
    }

    let mut group_seen: BTreeMap<&str, Span> = BTreeMap::new();
    for group in &catalog.sandbox_research {
        if let Some(first) = group_seen.insert(&group.name.text, group.name.span) {
            sink.push(
                fail(
                    "duplicate",
                    group.name.span,
                    format!("the research set `{}` is declared twice", group.name.text),
                )
                .note(first, "first declared here"),
            );
        }
        if research.contains(group.name.text.as_str()) {
            sink.push(
                fail(
                    "duplicate",
                    group.name.span,
                    format!(
                        "the research set `{}` shares its name with Research",
                        group.name.text
                    ),
                )
                .label("a set and a Research cannot share a name"),
            );
        }
        for member in &group.members {
            if !research.contains(member.text.as_str())
                && !research_groups.contains(member.text.as_str())
            {
                sink.push(unknown(
                    "unknown-research",
                    member,
                    "Research or research set",
                    research
                        .iter()
                        .copied()
                        .chain(research_groups.iter().copied()),
                ));
            }
        }
    }
    let mut graph: BTreeMap<String, Vec<String>> = BTreeMap::new();
    for group in &catalog.sandbox_research {
        graph.insert(
            group.name.text.clone(),
            group
                .members
                .iter()
                .filter(|member| research_groups.contains(member.text.as_str()))
                .map(|member| member.text.clone())
                .collect(),
        );
    }
    for cycle in crate::graph::cycles(&graph) {
        let Some(first) = catalog
            .sandbox_research
            .iter()
            .find(|group| group.name.text == cycle[0])
        else {
            continue;
        };
        let path = cycle
            .iter()
            .chain(std::iter::once(&cycle[0]))
            .cloned()
            .collect::<Vec<_>>()
            .join(" → ");
        sink.push(
            fail(
                "research-cycle",
                first.name.span,
                format!("the research set `{}` includes itself", first.name.text),
            )
            .label("part of a cycle")
            .help(path),
        );
    }

    let mut seen: BTreeMap<&str, Span> = BTreeMap::new();
    for sandbox in &catalog.sandboxes {
        if let Some(first) = seen.insert(&sandbox.id.text, sandbox.id.span) {
            sink.push(
                fail(
                    "duplicate",
                    sandbox.id.span,
                    format!("the Sandbox `{}` is declared twice", sandbox.id.text),
                )
                .note(first, "first declared here"),
            );
        }
        if !themes.contains(sandbox.theme.text.as_str()) {
            sink.push(unknown(
                "unknown-theme",
                &sandbox.theme,
                "Sandbox theme",
                themes.iter().copied(),
            ));
        }
        if catalog.era_index(&sandbox.era.text).is_none() {
            sink.push(unknown(
                "unknown-era",
                &sandbox.era,
                "Era",
                catalog.eras.iter().map(|e| e.id.text.as_str()),
            ));
        }
        for research_name in &sandbox.research {
            if !research.contains(research_name.text.as_str())
                && !research_groups.contains(research_name.text.as_str())
            {
                sink.push(unknown(
                    "unknown-research",
                    research_name,
                    "Research or research set",
                    research
                        .iter()
                        .copied()
                        .chain(research_groups.iter().copied()),
                ));
            }
        }
        let mut node_seen: BTreeMap<&str, Span> = BTreeMap::new();
        for node in &sandbox.nodes {
            if let Some(first) = node_seen.insert(&node.id, node.span) {
                sink.push(
                    fail(
                        "duplicate",
                        node.span,
                        format!("the Node `{}` is placed twice on this Board", node.id),
                    )
                    .note(first, "first placed here"),
                );
            }
            if node.id == "users" {
                sink.push(fail(
                    "reserved-node",
                    node.span,
                    "`users` is the Sandbox's built-in Users Node",
                ));
            }
            if !components.contains(node.component.text.as_str()) {
                sink.push(unknown(
                    "unknown-component",
                    &node.component,
                    "Component",
                    components.iter().copied(),
                ));
            }
            for field in &node.fields {
                check_field(field, &request_kinds, &mut sink);
            }
        }
        let mut link_seen: BTreeMap<(&str, &str), Span> = BTreeMap::new();
        for link in &sandbox.links {
            for end in [&link.from, &link.to] {
                if end != "users" && !node_seen.contains_key(end.as_str()) {
                    sink.push(fail(
                        "unknown-endpoint",
                        link.span,
                        format!("the Link endpoint `{end}` is not a Node on this Board"),
                    ));
                }
            }
            if let Some(first) = link_seen.insert((&link.from, &link.to), link.span) {
                sink.push(
                    fail(
                        "duplicate",
                        link.span,
                        format!("the Link {} → {} is drawn twice", link.from, link.to),
                    )
                    .note(first, "first drawn here"),
                );
            }
            for field in &link.fields {
                check_field(field, &request_kinds, &mut sink);
            }
        }
        if let Some(mix) = &sandbox.mix {
            match mix {
                MixRef::Named(name) => {
                    if !catalog
                        .mixes
                        .iter()
                        .any(|m| m.name.as_ref().is_some_and(|n| n.text == name.text))
                    {
                        sink.push(unknown(
                            "unknown-mix",
                            name,
                            "mix",
                            catalog
                                .mixes
                                .iter()
                                .filter_map(|m| m.name.as_ref().map(|n| n.text.as_str())),
                        ));
                    }
                }
                MixRef::Inline(mix) => check_mix(mix, &request_kinds, &mut sink),
            }
        }
        if sandbox.objectives.is_empty() {
            sink.push(fail(
                "no-objectives",
                sandbox.span,
                "a Sandbox needs at least one objective",
            ));
        }
        for objective in &sandbox.objectives {
            if objective.goal.trim().is_empty() {
                sink.push(fail(
                    "empty-goal",
                    objective.span,
                    "an objective goal is empty",
                ));
            }
            if let Some(incident) = &objective.incident {
                if !incidents.contains(incident.kind.text.as_str()) {
                    sink.push(unknown(
                        "unknown-incident",
                        &incident.kind,
                        "Incident",
                        incidents.iter().copied(),
                    ));
                }
                if let Some(only) = &incident.only {
                    if !components.contains(only.text.as_str()) {
                        sink.push(unknown(
                            "unknown-component",
                            only,
                            "Component",
                            components.iter().copied(),
                        ));
                    }
                }
            }
            for (_, value, span) in &objective.condition.args {
                if let FieldValue::Text(word) = value {
                    if objective.condition.kind == "shut-out" && !incidents.contains(word.as_str())
                    {
                        sink.push(unknown(
                            "unknown-incident",
                            &Name {
                                text: word.clone(),
                                span: *span,
                            },
                            "Incident",
                            incidents.iter().copied(),
                        ));
                    }
                }
            }
        }
    }
    sink
}

fn check_field(field: &Field, request_kinds: &BTreeSet<&str>, sink: &mut Sink) {
    if field.key == "kinds" {
        if let FieldValue::List(items) = &field.value {
            for item in items {
                if !request_kinds.contains(item.text.as_str()) {
                    sink.push(unknown(
                        "unknown-kind",
                        item,
                        "request kind",
                        request_kinds.iter().copied(),
                    ));
                }
            }
        }
    }
}

fn check_mix(mix: &Mix, request_kinds: &BTreeSet<&str>, sink: &mut Sink) {
    let mut seen: BTreeMap<&str, Span> = BTreeMap::new();
    let mut total = Ratio::int(0);
    for (kind, share) in &mix.shares {
        if let Some(first) = seen.insert(&kind.text, kind.span) {
            sink.push(
                fail(
                    "duplicate",
                    kind.span,
                    format!("`{}` has two shares in one mix", kind.text),
                )
                .note(first, "first share here"),
            );
        }
        if !request_kinds.contains(kind.text.as_str()) {
            sink.push(unknown(
                "unknown-kind",
                kind,
                "request kind",
                request_kinds.iter().copied(),
            ));
        }
        let Some(sum) = total.checked_add(share.value.base()) else {
            sink.push(fail(
                "number-range",
                share.span,
                "this share is too precise to add to the others exactly".to_string(),
            ));
            return;
        };
        total = sum;
    }
    if total > Ratio::int(1) {
        sink.push(fail(
            "mix-total",
            mix.span,
            format!(
                "the mix shares sum to {}%, over 100%",
                total * Ratio::int(100)
            ),
        ));
    }
}

// Emit

fn key(text: &str) -> String {
    if text
        .chars()
        .next()
        .is_some_and(|c| c.is_ascii_alphabetic() || c == '_' || c == '$')
        && text
            .chars()
            .all(|c| c.is_ascii_alphanumeric() || c == '_' || c == '$')
    {
        text.to_string()
    } else {
        crate::data::string(text)
    }
}

fn num(n: Number) -> String {
    n.base().decimal().unwrap_or_else(|| n.base().to_string())
}

fn field_value_ts(value: &FieldValue) -> String {
    match value {
        FieldValue::Num(n) => num(*n),
        FieldValue::Text(text) => crate::data::string(text),
        FieldValue::Flag(flag) => flag.to_string(),
        FieldValue::List(items) => format!(
            "[{}]",
            items
                .iter()
                .map(|i| crate::data::string(&i.text))
                .collect::<Vec<_>>()
                .join(", ")
        ),
    }
}

fn field_value_map(fields: &[Field]) -> String {
    format!(
        "{{ {} }}",
        fields
            .iter()
            .map(|f| format!("{}: {}", key(&f.key), field_value_ts(&f.value)))
            .collect::<Vec<_>>()
            .join(", ")
    )
}

pub fn emit(catalog: &Catalog) -> String {
    let mut out = String::from(super::emit_ts::HEADER);
    out.push_str("import type { SandboxDef } from '../sandbox-kit.ts'\n\n");
    if !catalog.sandbox_research.is_empty() {
        out.push_str("export const SANDBOX_RESEARCH = {\n");
        for group in &catalog.sandbox_research {
            out.push_str(&format!(
                "  {}: [{}],\n",
                crate::data::string(&group.name.text),
                research_names(&group.members, catalog)
                    .iter()
                    .map(|id| crate::data::string(id))
                    .collect::<Vec<_>>()
                    .join(", ")
            ));
        }
        out.push_str("} as const\n\n");
    }
    out.push_str("export const SANDBOXES = [\n");
    for sandbox in &catalog.sandboxes {
        out.push_str("  {\n");
        out.push_str(&format!(
            "    id: {},\n",
            crate::data::string(&sandbox.id.text)
        ));
        out.push_str(&format!(
            "    name: {},\n",
            crate::data::string(&sandbox.name)
        ));
        out.push_str(&format!(
            "    theme: {},\n",
            crate::data::string(&sandbox.theme.text)
        ));
        out.push_str(&format!(
            "    era: {},\n",
            catalog.era_index(&sandbox.era.text).unwrap_or(0)
        ));
        out.push_str(&format!("    users: {},\n", num(sandbox.users)));
        out.push_str("    research: [");
        out.push_str(
            &research_ids(sandbox, catalog)
                .iter()
                .map(|id| crate::data::string(id))
                .collect::<Vec<_>>()
                .join(", "),
        );
        out.push_str("],\n");
        out.push_str("    nodes: [\n");
        for node in &sandbox.nodes {
            out.push_str(&format!(
                "      {{ id: {}, type: {}, x: {}, y: {}",
                crate::data::string(&node.id),
                crate::data::string(&node.component.text),
                num(node.x),
                num(node.y)
            ));
            if !node.fields.is_empty() {
                out.push_str(&format!(", fields: {}", field_value_map(&node.fields)));
            }
            out.push_str(" },\n");
        }
        out.push_str("    ],\n");
        out.push_str("    links: [\n");
        for link in &sandbox.links {
            out.push_str(&format!(
                "      {{ from: {}, to: {}",
                crate::data::string(&link.from),
                crate::data::string(&link.to)
            ));
            if !link.fields.is_empty() {
                out.push_str(&format!(", fields: {}", field_value_map(&link.fields)));
            }
            out.push_str(" },\n");
        }
        out.push_str("    ],\n");
        if let Some(cash) = sandbox.cash {
            out.push_str(&format!("    cash: {},\n", num(cash)));
        }
        if let Some(mix) = &sandbox.mix {
            if let Some(mix) = mix_shares(mix, catalog) {
                out.push_str("    mix: { ");
                out.push_str(
                    &mix.shares
                        .iter()
                        .map(|(kind, share)| format!("{}: {}", key(&kind.text), num(share.value)))
                        .collect::<Vec<_>>()
                        .join(", "),
                );
                out.push_str(" },\n");
            }
        }
        out.push_str("    objectives: [\n");
        for objective in &sandbox.objectives {
            out.push_str("      {\n");
            out.push_str(&format!(
                "        goal: {},\n",
                crate::data::string(&objective.goal)
            ));
            out.push_str(&format!("        hold: {},\n", num(objective.hold)));
            if let Some(users) = objective.users {
                out.push_str(&format!("        users: {},\n", num(users)));
            }
            if let Some(incident) = &objective.incident {
                out.push_str("        incident: { ");
                out.push_str(&format!(
                    "kind: {}",
                    crate::data::string(&incident.kind.text)
                ));
                if let Some(only) = &incident.only {
                    out.push_str(&format!(", only: {}", crate::data::string(&only.text)));
                }
                out.push_str(&format!(", survive: {}", incident.survive));
                if let Some(magnitude) = incident.magnitude {
                    out.push_str(&format!(", magnitude: {}", num(magnitude)));
                }
                out.push_str(" },\n");
            }
            out.push_str("        condition: { ");
            out.push_str(&format!(
                "kind: {}",
                crate::data::string(objective.condition.kind)
            ));
            for (key, value, _) in &objective.condition.args {
                out.push_str(&format!(", {}: {}", key, field_value_ts(value)));
            }
            out.push_str(" },\n");
            out.push_str("      },\n");
        }
        out.push_str("    ],\n");
        out.push_str("  },\n");
    }
    out.push_str("] as const satisfies ReadonlyArray<SandboxDef>\n");
    out
}

pub fn emit_ids(catalog: &Catalog) -> String {
    let mut out = String::from(super::emit_ts::HEADER);
    out.push_str("export const SANDBOX_IDS = [");
    let ids: Vec<&str> = catalog
        .sandbox_themes
        .iter()
        .flat_map(|theme| {
            catalog
                .sandboxes
                .iter()
                .filter(move |sandbox| sandbox.theme.text == theme.text)
                .map(|sandbox| sandbox.id.text.as_str())
        })
        .collect();
    out.push_str(
        &ids.iter()
            .map(|id| crate::data::string(id))
            .collect::<Vec<_>>()
            .join(", "),
    );
    out.push_str("] as const\n");
    out.push_str("export type SandboxId = (typeof SANDBOX_IDS)[number]\n\n");
    out.push_str("export const SANDBOX_THEMES = [\n");
    for theme in &catalog.sandbox_themes {
        let sandboxes: Vec<&str> = catalog
            .sandboxes
            .iter()
            .filter(|sandbox| sandbox.theme.text == theme.text)
            .map(|sandbox| sandbox.id.text.as_str())
            .collect();
        out.push_str(&format!(
            "  {{ key: {}, sandboxes: [{}] }},\n",
            crate::data::string(&theme.text),
            sandboxes
                .iter()
                .map(|id| crate::data::string(id))
                .collect::<Vec<_>>()
                .join(", ")
        ));
    }
    out.push_str("] as const satisfies ReadonlyArray<{\n  key: string\n  sandboxes: ReadonlyArray<SandboxId>\n}>\n");
    out
}

#[cfg(test)]
mod tests {
    use crate::diag::Severity;

    const PRELUDE: &str = "(kinds :request (page read write) :backend (q-read)) \
        (build-groups (data \"Data\")) \
        (dock-groups (data \"Data\" :family data)) \
        (tracks (data \"Data\")) \
        (component users :code users :name \"Users\" :product \"p\" :group data \
            :dock data :cost 1 :latency 2ms :sends (requests) :outbound (server) :blurb \"b\") \
        (component server :code server :name \"Server\" :product \"p\" :group data \
            :dock data :cost 1 :latency 2ms :accepts (requests) :sends (q-read) \
            :inbound (users) :outbound (database) :blurb \"b\") \
        (component database :code database :name \"Database\" :product \"p\" :group data \
            :dock data :cost 1 :latency 2ms :accepts (q-read) :inbound (server) :blurb \"b\") \
        (research balancing :name \"Balancing\" :track data :cost 1 :era garage :blurb \"b\") \
        (era garage :name \"Garage\" :slo 99% :incident-every 60s \
            :market 100 :raise-at 50 :grant 10 :dilution 10% :growth 1% \
            :apdex-target 90% :cost-index 1 :salary-index 1 :max-severity 3 :mix (:page 100%) \
            :question \"q\" :arrivals \"a\") \
        (incident instance :name \"Instance\" :era garage :severity 3 :duration 60s \
            :cause \"c\" :prevention \"p\") \
        (sandbox-themes basics) \
        (sandbox-research early balancing)\n";

    fn compile(body: &str) -> crate::Compiled {
        crate::compile(vec![("t.qm".into(), format!("{PRELUDE}{body}"))])
    }

    fn codes(body: &str) -> Vec<&'static str> {
        let mut out: Vec<_> = compile(body)
            .diagnostics
            .iter()
            .filter(|d| d.severity == Severity::Error)
            .map(|d| d.code)
            .collect();
        out.sort();
        out
    }

    const BOARD: &str = "(sandbox second-server :name \"Second Server\" :theme basics :era garage \
        :users 100 :research (early) \
        :node (:id server :component server :x 440 :y 280) \
        :node (:id database :component database :x 760 :y 280 :size 2) \
        :link (users -> server) \
        :link (server -> database) \
        :objective (objective :goal \"Serve it\" :hold 90 :condition (serve :apdex 90%)))\n";

    #[test]
    fn a_sandbox_compiles_into_ids_and_data() {
        let compiled = compile(BOARD);
        assert!(
            compiled.diagnostics.is_empty(),
            "{:?}",
            compiled.diagnostics
        );
        let ids = compiled
            .outputs
            .iter()
            .find(|(name, _)| name == "sandbox-ids.ts")
            .map(|(_, text)| text)
            .unwrap();
        assert!(ids.contains("'second-server'"), "{ids}");
        let data = compiled
            .outputs
            .iter()
            .find(|(name, _)| name == "sandboxes.ts")
            .map(|(_, text)| text)
            .unwrap();
        assert!(data.contains("research: ['balancing']"), "{data}");
        assert!(data.contains("'early': ['balancing']"), "{data}");
        assert!(
            data.contains("condition: { kind: 'serve', apdex: 0.9 }"),
            "{data}"
        );
    }

    #[test]
    fn a_node_names_a_real_component_and_a_link_joins_board_nodes() {
        assert!(codes("(sandbox s :name \"S\" :theme basics :era garage :users 1 :node (:id n :component nope :x 0 :y 0) :link (users -> n) :objective (objective :goal \"g\" :hold 1 :condition (fresh)))\n").contains(&"unknown-component"));
        assert_eq!(
            codes("(sandbox s :name \"S\" :theme basics :era garage :users 1 :node (:id server :component server :x 0 :y 0) :link (users -> nothing) :objective (objective :goal \"g\" :hold 1 :condition (fresh)))\n"),
            ["unknown-endpoint"]
        );
    }

    #[test]
    fn a_link_path_expands_to_every_pair() {
        let compiled = compile("(sandbox s :name \"S\" :theme basics :era garage :users 1 :node (:id server :component server :x 0 :y 0) :node (:id database :component database :x 1 :y 0) :link (users -> server -> database) :objective (objective :goal \"g\" :hold 1 :condition (fresh)))\n");
        let links: Vec<_> = compiled.catalog.sandboxes[0]
            .links
            .iter()
            .map(|link| (link.from.as_str(), link.to.as_str()))
            .collect();
        assert_eq!(links, [("users", "server"), ("server", "database")]);
    }

    #[test]
    fn a_link_path_fans_out_and_keeps_its_fields() {
        let compiled = compile("(sandbox s :name \"S\" :theme basics :era garage :users 1 :node (:id server :component server :x 0 :y 0) :node (:id database :component database :x 1 :y 0) :link (users -> server database :timeout 1 :retries naive) :objective (objective :goal \"g\" :hold 1 :condition (fresh)))\n");
        let links = &compiled.catalog.sandboxes[0].links;
        assert_eq!(links.len(), 2);
        for link in links {
            assert!(link.fields.iter().any(|field| field.key == "timeout"));
            assert!(link.fields.iter().any(|field| field.key == "retries"));
        }
    }

    #[test]
    fn a_link_path_needs_nodes_on_both_sides_of_every_arrow() {
        assert!(codes("(sandbox s :name \"S\" :theme basics :era garage :users 1 :node (:id server :component server :x 0 :y 0) :link (users ->) :objective (objective :goal \"g\" :hold 1 :condition (fresh)))\n").contains(&"bad-form"));
        assert!(codes("(sandbox s :name \"S\" :theme basics :era garage :users 1 :node (:id server :component server :x 0 :y 0) :link (users server) :objective (objective :goal \"g\" :hold 1 :condition (fresh)))\n").contains(&"bad-form"));
    }

    #[test]
    fn a_condition_checks_its_arity_and_its_incident() {
        assert!(codes("(sandbox s :name \"S\" :theme basics :era garage :users 1 :node (:id server :component server :x 0 :y 0) :link (users -> server) :objective (objective :goal \"g\" :hold 1 :condition (serve)))\n").contains(&"missing-key"));
        assert!(codes("(sandbox s :name \"S\" :theme basics :era garage :users 1 :node (:id server :component server :x 0 :y 0) :link (users -> server) :objective (objective :goal \"g\" :hold 1 :condition (shut-out :incident nope :min-users 1)))\n").contains(&"unknown-incident"));
    }

    #[test]
    fn a_condition_labels_its_arguments_in_any_order() {
        let compiled = compile("(sandbox s :name \"S\" :theme basics :era garage :users 1 :node (:id server :component server :x 0 :y 0) :link (users -> server) :objective (objective :goal \"g\" :hold 1 :condition (within :burn 12 :apdex 90%)))\n");
        let args: Vec<_> = compiled.catalog.sandboxes[0].objectives[0]
            .condition
            .args
            .iter()
            .map(|(key, _, _)| *key)
            .collect();
        assert_eq!(args, ["apdex", "burn"]);
    }

    #[test]
    fn an_incident_labels_its_kind() {
        let compiled = compile("(sandbox s :name \"S\" :theme basics :era garage :users 1 :node (:id server :component server :x 0 :y 0) :link (users -> server) :objective (objective :goal \"g\" :hold 1 :incident (:kind instance :only server) :condition (fresh)))\n");
        let incident = compiled.catalog.sandboxes[0].objectives[0]
            .incident
            .as_ref()
            .unwrap();
        assert_eq!(incident.kind.text, "instance");
        assert_eq!(incident.only.as_ref().unwrap().text, "server");
    }

    #[test]
    fn a_mix_cannot_exceed_one() {
        assert_eq!(
            codes("(sandbox s :name \"S\" :theme basics :era garage :users 1 :mix (:page 60% :read 60%) :node (:id server :component server :x 0 :y 0) :link (users -> server) :objective (objective :goal \"g\" :hold 1 :condition (fresh)))\n"),
            ["mix-total"]
        );
    }

    #[test]
    fn a_research_set_cannot_include_itself() {
        assert!(
            codes("(sandbox-research a b)\n(sandbox-research b a)\n").contains(&"research-cycle")
        );
    }

    #[test]
    fn a_sandbox_must_name_a_declared_theme() {
        assert_eq!(
            codes("(sandbox s :name \"S\" :theme nothing :era garage :users 1 :node (:id server :component server :x 0 :y 0) :link (users -> server) :objective (objective :goal \"g\" :hold 1 :condition (fresh)))\n"),
            ["unknown-theme"]
        );
    }
}
