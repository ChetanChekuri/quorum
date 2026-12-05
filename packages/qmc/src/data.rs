//! Plain data: `(def NAME value)` for tables and numbers that need no form of their own.
//!
//! A value is a number, a string, `true`, `false`, `null`, `undefined`, `Infinity`, a name of
//! another value, a row `[a b c]` (an array), or a list:
//!
//! - `(:key value …)` or `(record "key" value …)`: a record
//! - `(... NAME)` inside a row or a record: spread another value
//! - `(ref NAME key 0)`: a property of another value
//! - `(+ a b)`, `(- a b)`, `(* a b)`, `(/ a b)`, `(- a)`: arithmetic, emitted as written so the
//!   generated code computes the same floating-point value the hand-written code did
//! - `(as "Type" value)`: a TypeScript type assertion
//!
//! `(def NAME :type "T" value)` annotates the declaration, `:type const` writes `as const`,
//! `:satisfies "T"` writes `satisfies T`, and `:doc "…"` writes a doc comment. A def lands in the
//! generated file named after its content file: `content/team.qm` writes `generated/team.ts`.
//! Types are declared in content with `(type NAME expression)`; qmc does not import TypeScript
//! types from the catalog.

use crate::diag::{Diagnostic, Sink};
use crate::lower::Name;
use crate::num::{Dimension, Ratio};
use crate::reader::{Kind, Sexp};
use crate::source::Span;
use std::collections::{BTreeMap, BTreeSet};
use std::fmt::Write;

#[derive(Debug)]
pub struct TypeDef {
    pub name: Name,
    pub ty: String,
    pub span: Span,
}

#[derive(Debug)]
pub struct Def {
    pub name: Name,
    /// The SCREAM_CASE name the generated module exports.
    pub export: String,
    /// The content file's stem, which names the generated file.
    pub module: String,
    pub ty: Option<String>,
    pub as_const: bool,
    pub satisfies: Option<String>,
    pub doc: Option<String>,
    /// `:ids NAME`: the array of keys a keyed table or record also exports.
    pub ids: Option<String>,
    /// `:id-type NAME`: the Effect Schema a keyed table or record generates from `:ids`.
    pub id_type: Option<String>,
    /// `:key COLUMN`: the column that names a row, when this def is a keyed table or record.
    pub key: Option<String>,
    /// `:export-rust`: the Solver catalog exports this record's columns.
    pub solver: bool,
    /// `:refs (:column table …)`: each row's `column` names a key of `table`, or lists keys.
    pub refs: Vec<(Name, Name)>,
    pub value: Datum,
    pub span: Span,
}

#[derive(Clone, Debug)]
pub struct Datum {
    pub kind: D,
    pub span: Span,
}

#[derive(Clone, Debug)]
pub enum D {
    Num(Ratio),
    Str(String),
    Bool(bool),
    Null,
    Undefined,
    Inf,
    Ref(Name),
    /// `(ref NAME key 0)`.
    Member(Name, Vec<Key>),
    /// `(era NAME)`: an Era id, resolved to its index after every Era is known.
    Era(Name),
    /// Items, each with whether it is spread.
    Array(Vec<(bool, Datum)>),
    Record(Vec<Entry>),
    Neg(Box<Datum>),
    /// `+ - * /` over two or more operands, folded from the left.
    Op(char, Vec<Datum>),
    As(String, Box<Datum>),
    /// `(mix :kind share …)`: a record of request kind shares that the mix check sums to 100%.
    Mix(Box<Datum>),
    /// `(text "… {path} …")`: prose whose holes read catalog values. `render_texts` replaces it
    /// with the finished string before any output is written.
    Text(Vec<Piece>),
}

/// Literal text, then the hole that follows it, if any.
#[derive(Clone, Debug)]
pub struct Piece {
    pub text: String,
    pub hole: Option<Hole>,
}

/// `{eras.garage.apdexTarget %}`: a value read as `(ref …)` reads it, and how to print it.
#[derive(Clone, Debug)]
pub struct Hole {
    pub value: Datum,
    pub format: Format,
    /// The hole as written, without the braces.
    pub source: String,
}

#[derive(Clone, Copy, Debug, PartialEq)]
pub enum Format {
    /// A number with thousands separators, such as `1,500` or `0.85`.
    Number,
    /// A share as a percentage: `0.85` prints `85%`.
    Percent,
    /// A factor: `2.5` prints `2.5×`.
    Times,
}

#[derive(Clone, Debug, PartialEq)]
pub enum Key {
    Name(String),
    Index(usize),
}

#[derive(Clone, Debug)]
pub enum Entry {
    Pair(Name, Datum),
    Spread(Datum),
}

/// The names each typed emitter exports, by generated file. A test compares this table with the
/// real output.
pub const TYPED_EXPORTS: &[(&str, &[&str])] = &[
    (
        "components",
        &[
            "COMPONENT_IDS",
            "ComponentId",
            "BuildGroup",
            "BUILD_GROUPS",
            "DockGroup",
            "DOCK_GROUPS",
            "DOCK_OF",
            "ComponentDef",
            "COMPONENTS",
            "TLS_TERMINATORS",
            "GLOBAL_COMPONENTS",
            "ZONE_SPANNING_COMPONENTS",
            "STANDBY_TYPES",
            "FLAT_CAPACITY",
            "COMPONENT_GLOSSARY",
            "GateValue",
            "GateDef",
            "GATES",
            "GateKey",
        ],
    ),
    (
        "eras",
        &[
            "EraDef",
            "SERIES_B_MIX",
            "SERIES_C_MIX",
            "TUNED_PRE_SEED_MIX",
            "TUNED_SEED_MIX",
            "TUNED_SERIES_A_MIX",
            "ERAS",
        ],
    ),
    (
        "incidents",
        &[
            "INCIDENT_IDS",
            "IncidentId",
            "FALLACY_IDS",
            "FallacyId",
            "FALLACY_INCIDENTS",
            "IncidentDef",
            "KIND_SURGE",
            "RUNTIME_INCIDENT_FAILURES",
            "CASCADES",
            "INCIDENTS",
        ],
    ),
    (
        "kinds",
        &[
            "REQUEST_KINDS",
            "RequestKind",
            "BACKEND_KINDS",
            "BackendKind",
            "DATA_KINDS",
            "DataKind",
        ],
    ),
    (
        "research",
        &[
            "RESEARCH_IDS",
            "ResearchId",
            "ResearchTrack",
            "RESEARCH_TRACKS",
            "ResearchDef",
            "RESEARCH_LIST",
            "RESEARCH_INSIGHT",
            "StudyShape",
            "STUDY_SHAPE_KINDS",
            "StudyShapeKind",
            "SHAPE",
            "BREADTH",
            "REGION_BREADTH",
            "FRAMEWORK_UNLOCKS",
        ],
    ),
];

/// TypeScript's own type names and keywords, which an annotation uses without an import.
const TS_TYPES: &[&str] = &[
    "Array",
    "Exclude",
    "Extract",
    "NonNullable",
    "Omit",
    "Partial",
    "Pick",
    "Readonly",
    "ReadonlyArray",
    "Record",
    "Required",
    "ReturnType",
    "any",
    "as",
    "bigint",
    "boolean",
    "const",
    "extends",
    "false",
    "in",
    "infer",
    "keyof",
    "never",
    "null",
    "number",
    "object",
    "readonly",
    "string",
    "symbol",
    "true",
    "typeof",
    "undefined",
    "unique",
    "unknown",
    "void",
];

fn err(sink: &mut Sink, span: Span, msg: impl Into<String>) {
    sink.push(Diagnostic::error("bad-value", span, msg.into()));
}

fn name_of(sexp: &Sexp) -> Option<Name> {
    sexp.symbol().map(|s| Name {
        text: s.to_string(),
        span: sexp.span,
    })
}

/// Refuses a name qmc writes into TypeScript as an identifier, such as a def or a type, when it
/// cannot be one. The reader already keeps quotes and braces out of names, but `a.b` or `x?` are
/// valid symbols and would still break the generated module.
pub(crate) fn check_export(name: &Name, sink: &mut Sink) {
    let mut chars = name.text.chars();
    let ok = chars
        .next()
        .is_some_and(|c| c.is_ascii_alphabetic() || c == '_' || c == '$')
        && chars.all(|c| c.is_ascii_alphanumeric() || matches!(c, '_' | '$' | '-'));
    if !ok {
        sink.push(
            Diagnostic::error(
                "bad-name",
                name.span,
                format!("`{}` cannot be a TypeScript name", name.text),
            )
            .help("start with a letter, and use only letters, digits, -, _, and $"),
        );
    }
}

fn export_of(sexp: &Sexp, sink: &mut Sink) -> Option<Name> {
    let name = name_of(sexp)?;
    check_export(&name, sink);
    Some(name)
}

/// Lowers `(def NAME [:type T] [:satisfies T] [:doc "…"] value)`.
pub fn lower_def(form: &Sexp, module: &str, sink: &mut Sink) -> Option<Def> {
    let items = &form.list().unwrap()[1..];
    let Some(name) = items.first().and_then(name_of) else {
        err(sink, form.span, "write (def NAME value)");
        return None;
    };
    check_export(&name, sink);
    let export = crate::lower::constant(&name.text);
    let mut def = Def {
        name,
        export,
        module: module.to_string(),
        ty: None,
        as_const: false,
        satisfies: None,
        doc: None,
        ids: None,
        id_type: None,
        key: None,
        solver: false,
        refs: Vec::new(),
        value: Datum {
            kind: D::Null,
            span: form.span,
        },
        span: form.span,
    };
    let mut rest = &items[1..];
    while let [key, tail @ ..] = rest {
        let Some(k) = key.keyword() else { break };
        if k == "export-rust" {
            def.solver = true;
            rest = tail;
            continue;
        }
        let Some((value, tail)) = tail.split_first() else {
            err(sink, key.span, format!("`:{k}` needs a value"));
            return None;
        };
        match k {
            "type" if value.symbol() == Some("const") => def.as_const = true,
            "type" => def.ty = type_expr(value, sink),
            "satisfies" => def.satisfies = type_expr(value, sink),
            "doc" => match &value.kind {
                Kind::Str(t) => def.doc = Some(t.clone()),
                _ => {
                    err(sink, value.span, ":doc takes a string");
                }
            },
            _ => sink.push(
                Diagnostic::error("unknown-key", key.span, format!("a def has no `:{k}`"))
                    .help("a def takes :type, :satisfies, :doc, and :export-rust"),
            ),
        }
        rest = tail;
    }
    match rest {
        [value] => def.value = datum(value, sink)?,
        [] => {
            err(sink, form.span, format!("`{}` has no value", def.name.text));
            return None;
        }
        [_, extra, ..] => {
            err(
                sink,
                extra.span,
                "a def has one value; put the keys before it",
            );
            return None;
        }
    }
    if def.solver {
        let table = match &def.value.kind {
            D::Record(_) => true,
            D::Array(items) => {
                !items.is_empty()
                    && items
                        .iter()
                        .all(|(_, value)| matches!(value.kind, D::Record(_)))
            }
            _ => false,
        };
        if !table {
            err(
                sink,
                def.span,
                "`:export-rust` needs a record or an array of records",
            );
            return None;
        }
    }
    Some(def)
}

/// Lowers `(table NAME [:key COLUMN] [header…] [row…] …)` to a def. Without `:key` the value is
/// an array of records; with it, a record keyed by that column.
pub fn lower_table(form: &Sexp, module: &str, sink: &mut Sink) -> Option<Def> {
    let items = &form.list().unwrap()[1..];
    let Some(name) = items.first().and_then(name_of) else {
        err(sink, form.span, "write (table NAME [header…] [row…] …)");
        return None;
    };
    let export = crate::lower::constant(&name.text);
    let mut ty = None;
    let mut satisfies = None;
    let mut doc = None;
    let mut key: Option<Name> = None;
    let mut keep_key = false;
    let mut ids: Option<String> = None;
    let mut id_type: Option<String> = None;
    let mut solver = false;
    let mut refs: Vec<(Name, Name)> = Vec::new();
    let mut rows: Vec<&Sexp> = Vec::new();
    let mut i = 1;
    while i < items.len() {
        let item = &items[i];
        if let Some(k) = item.keyword() {
            if k == "keep-key" {
                keep_key = true;
                i += 1;
                continue;
            }
            if k == "export-rust" {
                solver = true;
                i += 1;
                continue;
            }
            let Some(value) = items.get(i + 1) else {
                err(sink, item.span, format!("`:{k}` needs a value"));
                return None;
            };
            match k {
                "type" if value.symbol() == Some("const") => {}
                "type" => ty = type_expr(value, sink),
                "satisfies" => satisfies = type_expr(value, sink),
                "doc" => match &value.kind {
                    Kind::Str(t) => doc = Some(t.clone()),
                    _ => {
                        err(sink, value.span, ":doc takes a string");
                    }
                },
                "key" => key = name_of(value),
                "ids" => {
                    ids = export_of(value, sink).map(|n| crate::lower::constant(&n.text));
                }
                "id-type" => {
                    id_type = export_of(value, sink).map(|n| n.text);
                }
                "refs" => refs = lower_refs(value, sink)?,
                _ => err(
                    sink,
                    item.span,
                    format!(
                        "a table has no `:{k}`; write :key, :ids, :id-type, :refs, :type, :satisfies, or :doc"
                    ),
                ),
            }
            i += 2;
            continue;
        }
        if matches!(item.kind, Kind::Row(_)) {
            rows.push(item);
            i += 1;
            continue;
        }
        err(
            sink,
            item.span,
            format!("a table row is [value …], found {}", item.describe()),
        );
        return None;
    }
    let Some(header) = rows.first().and_then(|row| match &row.kind {
        Kind::Row(cells) => Some(cells.as_slice()),
        _ => None,
    }) else {
        err(sink, form.span, "a table needs a header row like [id name]");
        return None;
    };
    let mut columns: Vec<Name> = Vec::new();
    for cell in header {
        let Some(text) = cell.symbol().or(match &cell.kind {
            Kind::Str(s) => Some(s.as_str()),
            _ => None,
        }) else {
            err(sink, cell.span, "a column is a name or a string");
            return None;
        };
        let text = crate::lower::camel(text);
        if columns.iter().any(|column| column.text == text) {
            err(
                sink,
                cell.span,
                format!("the column `{text}` appears twice"),
            );
            return None;
        }
        columns.push(Name {
            text,
            span: cell.span,
        });
    }
    if columns.is_empty() {
        err(sink, form.span, "a table names at least one column");
        return None;
    }
    let key_at = key.as_ref().and_then(|key| {
        columns
            .iter()
            .position(|column| column.text == crate::lower::camel(&key.text))
    });
    if let Some(key) = key.as_ref() {
        if key_at.is_none() {
            err(
                sink,
                key.span,
                format!("`:key {}` is not a column of the table", key.text),
            );
            return None;
        }
    }
    let mut records: Vec<(String, Datum)> = Vec::new();
    let mut by_key: Vec<(String, Span)> = Vec::new();
    for row in &rows[1..] {
        let Kind::Row(cells) = &row.kind else {
            continue;
        };
        if cells.len() != columns.len() {
            err(
                sink,
                row.span,
                format!(
                    "the row has {} values but the header has {} columns",
                    cells.len(),
                    columns.len()
                ),
            );
            continue;
        }
        let mut entries = Vec::with_capacity(columns.len());
        for (index, (column, cell)) in columns.iter().zip(cells.iter()).enumerate() {
            if key_at == Some(index) && !keep_key {
                continue;
            }
            if cell.symbol() == Some("-") {
                continue;
            }
            let value = if key_at == Some(index) || refs.iter().any(|(c, _)| c.text == column.text)
            {
                id_datum(cell, sink)?
            } else {
                datum(cell, sink)?
            };
            entries.push(Entry::Pair(column.clone(), value));
        }
        let record = Datum {
            kind: D::Record(entries),
            span: row.span,
        };
        if let Some(at) = key_at {
            let key_text = match &cells[at].kind {
                Kind::Str(s) | Kind::Symbol(s) if s != "-" => s.clone(),
                _ => {
                    err(sink, cells[at].span, "a `:key` value is a name or string");
                    continue;
                }
            };
            if let Some(first) = by_key.iter().find(|(k, _)| k == &key_text) {
                sink.push(
                    Diagnostic::error(
                        "bad-value",
                        cells[at].span,
                        format!("the key `{key_text}` appears twice"),
                    )
                    .note(first.1, "first here"),
                );
                continue;
            }
            by_key.push((key_text.clone(), cells[at].span));
            records.push((key_text, record));
        } else {
            records.push((String::new(), record));
        }
    }
    let value = if key_at.is_some() {
        D::Record(
            records
                .into_iter()
                .map(|(key, row)| {
                    Entry::Pair(
                        Name {
                            text: key,
                            span: row.span,
                        },
                        row,
                    )
                })
                .collect(),
        )
    } else {
        D::Array(records.into_iter().map(|(_, row)| (false, row)).collect())
    };
    if ids.is_some() && key_at.is_none() {
        err(sink, form.span, "`:ids` needs `:key`");
        return None;
    }
    if id_type.is_some() && ids.is_none() {
        err(sink, form.span, "`:id-type` needs `:ids`");
        return None;
    }
    let as_const = ty.is_none();
    Some(Def {
        name,
        export,
        module: module.to_string(),
        ty,
        as_const,
        satisfies,
        doc,
        ids: ids.clone(),
        id_type,
        key: key.as_ref().map(|k| crate::lower::camel(&k.text)),
        solver,
        refs,
        value: Datum {
            kind: value,
            span: form.span,
        },
        span: form.span,
    })
}

/// A key or a `:refs` cell: a bare name is the id itself, not a reference to a value, so
/// `:language php` and `[process-per-request shared-nothing]` read like the keys they name.
fn id_datum(sexp: &Sexp, sink: &mut Sink) -> Option<Datum> {
    let kind = match &sexp.kind {
        Kind::Symbol(s) if s != "null" => D::Str(s.clone()),
        Kind::Row(items) => D::Array(
            items
                .iter()
                .map(|item| id_datum(item, sink).map(|d| (false, d)))
                .collect::<Option<Vec<_>>>()?,
        ),
        _ => return datum(sexp, sink),
    };
    Some(Datum {
        kind,
        span: sexp.span,
    })
}

/// `(:column table …)`: the columns whose values are keys of another table.
fn lower_refs(value: &Sexp, sink: &mut Sink) -> Option<Vec<(Name, Name)>> {
    let items = value.list().filter(|items| items.len().is_multiple_of(2));
    let Some(items) = items else {
        err(sink, value.span, "write :refs (:column table …)");
        return None;
    };
    let mut refs = Vec::new();
    for pair in items.chunks(2) {
        let (Some(column), Some(table)) = (pair[0].keyword(), name_of(&pair[1])) else {
            err(sink, pair[0].span, "write :refs (:column table …)");
            return None;
        };
        refs.push((
            Name {
                text: crate::lower::camel(column),
                span: pair[0].span,
            },
            table,
        ));
    }
    Some(refs)
}

/// Lowers `(records NAME :key id (entry [:field value] …) …)` to a keyed record whose entries
/// read vertically. The key column is copied into each entry, so a record keeps its own id. A
/// `:defaults NAME` spreads a shared record into every entry.
pub fn lower_records(form: &Sexp, module: &str, sink: &mut Sink) -> Option<Def> {
    let items = &form.list().unwrap()[1..];
    let Some(name) = items.first().and_then(name_of) else {
        err(
            sink,
            form.span,
            "write (records NAME :key id (entry :field value …) …)",
        );
        return None;
    };
    let export = crate::lower::constant(&name.text);
    let mut ty = None;
    let mut satisfies = None;
    let mut doc = None;
    let mut key: Option<Name> = None;
    let mut defaults: Option<Name> = None;
    let mut ids: Option<String> = None;
    let mut id_type: Option<String> = None;
    let mut array = false;
    let mut solver = false;
    let mut refs: Vec<(Name, Name)> = Vec::new();
    let mut entries: Vec<&Sexp> = Vec::new();
    let mut i = 1;
    while i < items.len() {
        let item = &items[i];
        if item.keyword() == Some("array") {
            array = true;
            i += 1;
            continue;
        }
        if item.keyword() == Some("export-rust") {
            solver = true;
            i += 1;
            continue;
        }
        if let Some(k) = item.keyword() {
            let Some(value) = items.get(i + 1) else {
                err(sink, item.span, format!("`:{k}` needs a value"));
                return None;
            };
            match k {
                "type" if value.symbol() == Some("const") => {}
                "type" => ty = type_expr(value, sink),
                "satisfies" => satisfies = type_expr(value, sink),
                "doc" => match &value.kind {
                    Kind::Str(t) => doc = Some(t.clone()),
                    _ => {
                        err(sink, value.span, ":doc takes a string");
                    }
                },
                "key" => key = name_of(value),
                "defaults" => defaults = name_of(value),
                "ids" => ids = export_of(value, sink).map(|n| crate::lower::constant(&n.text)),
                "id-type" => id_type = export_of(value, sink).map(|n| n.text),
                "refs" => refs = lower_refs(value, sink)?,
                _ => err(
                    sink,
                    item.span,
                    format!(
                        "records has no `:{k}`; write :key, :defaults, :ids, :id-type, :refs, :type, :satisfies, or :doc"
                    ),
                ),
            }
            i += 2;
            continue;
        }
        if item.list().is_some() {
            entries.push(item);
            i += 1;
            continue;
        }
        err(
            sink,
            item.span,
            format!(
                "a records entry is (key :field value …), found {}",
                item.describe()
            ),
        );
        return None;
    }
    let Some(key) = key else {
        err(sink, form.span, "records needs `:key id`");
        return None;
    };
    if entries.is_empty() {
        err(sink, form.span, format!("`{}` has no entries", name.text));
        return None;
    }
    if id_type.is_some() && ids.is_none() {
        err(sink, form.span, "`:id-type` needs `:ids`");
        return None;
    }
    let key_field = Name {
        text: crate::lower::camel(&key.text),
        span: key.span,
    };
    let mut records: Vec<(String, Datum)> = Vec::new();
    let mut seen: Vec<(String, Span)> = Vec::new();
    for entry in entries {
        let parts = entry.list().unwrap();
        let Some(head) = parts.first() else {
            err(sink, entry.span, "a records entry needs a key");
            return None;
        };
        let key_value = match &head.kind {
            Kind::Symbol(s) | Kind::Str(s) if s != "-" => s.clone(),
            _ => {
                err(sink, head.span, "a records key is a name or a string");
                return None;
            }
        };
        if let Some((_, first)) = seen.iter().find(|(k, _)| k == &key_value) {
            sink.push(
                Diagnostic::error(
                    "bad-value",
                    head.span,
                    format!("the key `{key_value}` appears twice"),
                )
                .note(*first, "first here"),
            );
            continue;
        }
        seen.push((key_value.clone(), head.span));
        let mut fields: Vec<Entry> = vec![Entry::Pair(
            key_field.clone(),
            Datum {
                kind: D::Str(key_value.clone()),
                span: head.span,
            },
        )];
        if let Some(defaults) = &defaults {
            fields.push(Entry::Spread(Datum {
                kind: D::Ref(defaults.clone()),
                span: defaults.span,
            }));
        }
        let rest = &parts[1..];
        if !rest.len().is_multiple_of(2) {
            err(sink, entry.span, "a records entry has :field value pairs");
            continue;
        }
        let mut ok = true;
        for pair in rest.chunks(2) {
            let field = &pair[0];
            let Some(field_name) = field.keyword() else {
                err(sink, field.span, "a records entry has :field value pairs");
                ok = false;
                break;
            };
            let value = &pair[1];
            let is_ref = refs
                .iter()
                .any(|(c, _)| c.text == crate::lower::camel(field_name));
            let value = if is_ref {
                id_datum(value, sink)
            } else {
                datum(value, sink)
            };
            match value {
                Some(value) => fields.push(Entry::Pair(
                    Name {
                        text: crate::lower::camel(field_name),
                        span: field.span,
                    },
                    value,
                )),
                None => ok = false,
            }
        }
        if !ok {
            continue;
        }
        records.push((
            key_value,
            Datum {
                kind: D::Record(fields),
                span: entry.span,
            },
        ));
    }
    if records.is_empty() {
        return None;
    }
    let value = if array {
        D::Array(records.into_iter().map(|(_, row)| (false, row)).collect())
    } else {
        D::Record(
            records
                .into_iter()
                .map(|(key, row)| {
                    Entry::Pair(
                        Name {
                            text: key,
                            span: row.span,
                        },
                        row,
                    )
                })
                .collect(),
        )
    };
    let as_const = ty.is_none();
    Some(Def {
        name,
        export,
        module: module.to_string(),
        ty,
        as_const,
        satisfies,
        doc,
        ids,
        id_type,
        key: Some(crate::lower::camel(&key.text)),
        solver,
        refs,
        value: Datum {
            kind: value,
            span: form.span,
        },
        span: form.span,
    })
}

pub fn lower_constants(form: &Sexp, module: &str, sink: &mut Sink) -> Vec<Def> {
    let items = &form.list().unwrap()[1..];
    let Some(prefix) = items.first().and_then(name_of) else {
        err(sink, form.span, "write (constants PREFIX (name value) …)");
        return Vec::new();
    };
    let mut defaults: Vec<(String, Sexp)> = Vec::new();
    let mut at = 1;
    while let [key, value, ..] = &items[at..] {
        let Some(k) = key.keyword() else { break };
        if !matches!(k, "type" | "satisfies") {
            err(sink, key.span, format!("a constants group has no `:{k}`"));
            return Vec::new();
        }
        defaults.push((k.to_string(), value.clone()));
        at += 2;
    }
    if at == items.len() {
        err(
            sink,
            form.span,
            format!("`{}` has no constants", prefix.text),
        );
        return Vec::new();
    }
    let mut defs = Vec::new();
    for entry in &items[at..] {
        let Some(parts) = entry.list() else {
            err(sink, entry.span, "write (name value) for each constant");
            continue;
        };
        let Some(suffix) = parts.first().and_then(name_of) else {
            err(sink, entry.span, "write (name value) for each constant");
            continue;
        };
        let full = if suffix.text == prefix.text {
            prefix.text.clone()
        } else {
            format!("{}-{}", prefix.text, suffix.text)
        };
        let name = Sexp::new(Kind::Symbol(full), suffix.span);
        let mut form_items = vec![Sexp::new(Kind::Symbol("def".to_string()), entry.span), name];
        for (k, value) in &defaults {
            let written = parts
                .iter()
                .skip(1)
                .any(|p| p.keyword() == Some(k.as_str()));
            if !written {
                form_items.push(Sexp::new(Kind::Keyword(k.clone()), entry.span));
                form_items.push(value.clone());
            }
        }
        for part in &parts[1..] {
            if part.keyword() == Some("module") {
                err(
                    sink,
                    part.span,
                    "a constants group is local to its file; move the entry to the file that owns it",
                );
                continue;
            }
            form_items.push(part.clone());
        }
        let def_form = Sexp::new(Kind::List(form_items), entry.span);
        if let Some(mut def) = lower_def(&def_form, module, sink) {
            // A group always exports a SCREAM_CASE constant, even when the prefix is uppercase.
            def.export = crate::lower::scream(&def.name.text);
            defs.push(def);
        }
    }
    defs
}

/// `(object (field type) …)` to a TypeScript object type. A field name ending in `?` is optional.
fn object_type(items: &[Sexp], sink: &mut Sink) -> Option<String> {
    let mut fields = Vec::new();
    for item in items {
        let Some(parts) = item.list() else {
            err(sink, item.span, "write (field type) in an object type");
            return None;
        };
        let Some(name) = parts.first().and_then(|part| match &part.kind {
            Kind::Symbol(text) | Kind::Str(text) => Some(text.clone()),
            _ => None,
        }) else {
            err(sink, item.span, "an object field needs a name and a type");
            return None;
        };
        if parts.len() != 2 {
            err(sink, item.span, "an object field has one type");
            return None;
        }
        let optional = name.ends_with('?');
        let name = name.trim_end_matches('?');
        if name.is_empty() {
            err(sink, item.span, "an object field needs a name");
            return None;
        }
        let ty = type_expr(&parts[1], sink)?;
        fields.push(format!(
            "{}{}: {}",
            key(name),
            if optional { "?" } else { "" },
            ty
        ));
    }
    if fields.is_empty() {
        Some("{}".into())
    } else {
        Some(format!("{{ {} }}", fields.join("; ")))
    }
}

/// `(literal "value")` to a TypeScript literal type.
fn literal_type(items: &[Sexp], span: Span, sink: &mut Sink) -> Option<String> {
    if items.is_empty() {
        err(sink, span, "(literal …) takes at least one value");
        return None;
    }
    let mut out = Vec::with_capacity(items.len());
    for item in items {
        match &item.kind {
            Kind::Str(text) => out.push(string(text)),
            Kind::Num(n) => out.push(n.to_string()),
            Kind::Symbol(text) if matches!(text.as_str(), "true" | "false" | "null") => {
                out.push(text.clone())
            }
            _ => {
                err(
                    sink,
                    item.span,
                    "a literal is a string, a number, true, false, or null",
                );
                return None;
            }
        }
    }
    Some(out.join(" | "))
}

/// A TypeScript type expression. A string is raw TypeScript; a name is a type; a list is a generic
/// application. The lowercase forms are the content spelling of the common generic types.
pub fn type_expr(sexp: &Sexp, sink: &mut Sink) -> Option<String> {
    match &sexp.kind {
        Kind::Str(text) | Kind::Symbol(text) => Some(text.clone()),
        Kind::Num(n) => Some(n.to_string()),
        Kind::List(items) => {
            let Some(head) = items.first().and_then(Sexp::symbol) else {
                err(sink, sexp.span, "a type is a name, a string, or a list");
                return None;
            };
            if head == "object" {
                return object_type(&items[1..], sink);
            }
            if head == "literal" {
                return literal_type(&items[1..], sexp.span, sink);
            }
            if head == "keys-of" || head == "item-of" {
                let [value] = &items[1..] else {
                    err(sink, sexp.span, format!("write ({head} VALUE)"));
                    return None;
                };
                let Some(name) = value.symbol() else {
                    err(sink, value.span, format!("({head} …) names a value"));
                    return None;
                };
                let export = crate::lower::constant(name);
                return Some(if head == "keys-of" {
                    format!("keyof typeof {export}")
                } else {
                    format!("(typeof {export})[number]")
                });
            }
            let args: Option<Vec<String>> = items[1..]
                .iter()
                .map(|item| type_expr(item, sink))
                .collect();
            let args = args?;
            match (head, args.as_slice()) {
                ("array", [item]) => Some(format!("ReadonlyArray<{item}>")),
                ("record", [key, value]) => Some(format!("Record<{key}, {value}>")),
                ("partial", [item]) => Some(format!("Partial<{item}>")),
                ("readonly", [item]) => Some(format!("Readonly<{item}>")),
                ("keyof", [item]) => Some(format!("keyof {item}")),
                ("exclude", [item, excluded]) => Some(format!("Exclude<{item}, {excluded}>")),
                ("union", []) => {
                    err(sink, sexp.span, "a union names at least one type");
                    None
                }
                ("union", items) => Some(items.join(" | ")),
                ("intersection", []) => {
                    err(sink, sexp.span, "an intersection names at least one type");
                    None
                }
                ("intersection", items) => Some(items.join(" & ")),
                (_, []) => {
                    err(
                        sink,
                        sexp.span,
                        "a generic type needs at least one argument",
                    );
                    None
                }
                (_, items) => Some(format!("{head}<{}>", items.join(", "))),
            }
        }
        Kind::Keyword(_) => {
            err(sink, sexp.span, "a type is a name, a string, or a list");
            None
        }
        Kind::Row(_) => {
            err(sink, sexp.span, "a type is a name, a string, or a list");
            None
        }
    }
}

/// Lowers `(type NAME expression)`: a content type name that qmc writes to `generated/types.ts`
/// and imports wherever a `:type` or `:satisfies` names it.
pub fn lower_type(form: &Sexp, sink: &mut Sink) -> Option<TypeDef> {
    let items = &form.list().unwrap()[1..];
    let Some(name) = items.first().and_then(name_of) else {
        err(sink, form.span, "write (type NAME expression)");
        return None;
    };
    check_export(&name, sink);
    let Some(value) = items.get(1) else {
        err(sink, form.span, format!("`{}` has no type", name.text));
        return None;
    };
    if items.len() != 2 {
        err(sink, form.span, "a type has one expression");
        return None;
    }
    let ty = type_expr(value, sink)?;
    Some(TypeDef {
        name,
        ty,
        span: form.span,
    })
}

/// A keyed table and its keys, each with its span.
type KeyedTable<'a> = (&'a Def, Vec<(String, Span)>);

/// Resolves every `(key-of table)` state type to the table's keyed record keys. It runs after
/// lowering so a state field can name a table in another file, and before checks so a default is
/// validated against the real keys.
pub fn resolve_key_of(catalog: &mut crate::lower::Catalog) -> Sink {
    let mut sink = Sink::default();
    let tables: BTreeMap<(&str, &str), KeyedTable> = catalog
        .defs
        .iter()
        .filter_map(|def| {
            def.key.as_ref()?;
            let D::Record(entries) = &def.value.kind else {
                return None;
            };
            let keys = entries
                .iter()
                .filter_map(|entry| match entry {
                    Entry::Pair(name, _) => Some((name.text.clone(), name.span)),
                    Entry::Spread(_) => None,
                })
                .collect();
            Some(((def.name.text.as_str(), def.export.as_str()), (def, keys)))
        })
        .collect();
    let names: Vec<&str> = tables.keys().map(|(name, _)| *name).collect();
    for state in &mut catalog.states {
        for field in &mut state.fields {
            let Some(name) = (match &field.ty {
                crate::lower::StateType::KeyOf(name) => Some(name.clone()),
                _ => None,
            }) else {
                continue;
            };
            let found = tables
                .get(&(name.text.as_str(), name.text.as_str()))
                .or_else(|| {
                    let export = crate::lower::constant(&name.text);
                    tables
                        .iter()
                        .find(|((raw, out), _)| *raw == name.text || *out == export)
                        .map(|(_, value)| value)
                });
            let Some((_, keys)) = found else {
                sink.push(
                    Diagnostic::error(
                        "unknown-table",
                        name.span,
                        format!("there is no keyed table `{}`", name.text),
                    )
                    .help(format!("write one of: {}", names.join(", "))),
                );
                continue;
            };
            let default = match &field.default.kind {
                D::Str(value) => Some(value.as_str()),
                _ => None,
            };
            if !default.is_some_and(|value| keys.iter().any(|(key, _)| key == value)) {
                sink.push(Diagnostic::error(
                    "state-default",
                    field.default.span,
                    format!(
                        "`{}` is not a key of `{}`",
                        crate::data::ts(&field.default, 0, 0),
                        name.text
                    ),
                ));
            }
            field.ty = crate::lower::StateType::Enum(
                keys.iter()
                    .map(|(key, span)| crate::lower::Spanned {
                        value: key.clone(),
                        span: *span,
                    })
                    .collect(),
            );
        }
    }
    sink
}

/// Resolves `(era NAME)` values to their index. The check pass reports an unknown Era before this
/// runs.
pub fn resolve_eras(catalog: &mut crate::lower::Catalog) {
    let eras: BTreeMap<String, usize> = catalog
        .eras
        .iter()
        .enumerate()
        .map(|(index, era)| (era.id.text.clone(), index))
        .collect();
    for def in &mut catalog.defs {
        resolve_datum_eras(&mut def.value, &eras);
    }
    for state in &mut catalog.states {
        for field in &mut state.fields {
            resolve_datum_eras(&mut field.default, &eras);
        }
    }
}

fn resolve_datum_eras(d: &mut Datum, eras: &BTreeMap<String, usize>) {
    match &mut d.kind {
        D::Era(name) => {
            if let Some(index) = eras.get(&name.text) {
                d.kind = D::Num(Ratio::int(*index as i128));
            }
        }
        D::Array(items) => {
            for (_, item) in items {
                resolve_datum_eras(item, eras);
            }
        }
        D::Record(entries) => {
            for entry in entries {
                match entry {
                    Entry::Pair(_, value) | Entry::Spread(value) => resolve_datum_eras(value, eras),
                }
            }
        }
        D::Neg(value) => resolve_datum_eras(value, eras),
        D::As(_, value) | D::Mix(value) => resolve_datum_eras(value, eras),
        D::Op(_, values) => {
            for value in values {
                resolve_datum_eras(value, eras);
            }
        }
        _ => {}
    }
}

/// Reports every `(era NAME)` that names no declared Era.
pub fn check_eras(catalog: &crate::lower::Catalog) -> Sink {
    let mut sink = Sink::default();
    let known: Vec<&str> = catalog.eras.iter().map(|e| e.id.text.as_str()).collect();
    let check = |d: &Datum, sink: &mut Sink| {
        let mut refs = Vec::new();
        era_refs(d, &mut refs);
        for name in refs {
            if !known.contains(&name.text.as_str()) {
                let mut diagnostic = Diagnostic::error(
                    "unknown-era",
                    name.span,
                    format!("`{}` is not a declared Era", name.text),
                )
                .label("unknown Era");
                if !known.is_empty() {
                    diagnostic = diagnostic.help(format!("write one of: {}", known.join(", ")));
                }
                sink.push(diagnostic);
            }
        }
    };
    for def in &catalog.defs {
        check(&def.value, &mut sink);
    }
    for state in &catalog.states {
        for field in &state.fields {
            check(&field.default, &mut sink);
        }
    }
    sink
}

fn era_refs<'a>(d: &'a Datum, out: &mut Vec<&'a Name>) {
    match &d.kind {
        D::Era(name) => out.push(name),
        D::Array(items) => {
            for (_, item) in items {
                era_refs(item, out);
            }
        }
        D::Record(entries) => {
            for entry in entries {
                match entry {
                    Entry::Pair(_, value) | Entry::Spread(value) => era_refs(value, out),
                }
            }
        }
        D::Neg(value) | D::As(_, value) | D::Mix(value) => era_refs(value, out),
        D::Op(_, values) => {
            for value in values {
                era_refs(value, out);
            }
        }
        _ => {}
    }
}

pub fn datum(sexp: &Sexp, sink: &mut Sink) -> Option<Datum> {
    let kind = match &sexp.kind {
        Kind::Num(n) => {
            if n.unit.dimension() == Dimension::Time {
                err(
                    sink,
                    sexp.span,
                    "a def value has no time unit; name the unit in the def instead",
                );
                return None;
            }
            D::Num(n.base())
        }
        Kind::Str(s) => D::Str(s.clone()),
        Kind::Symbol(s) => match s.as_str() {
            "true" => D::Bool(true),
            "false" => D::Bool(false),
            "null" => D::Null,
            "undefined" => D::Undefined,
            "Infinity" => D::Inf,
            _ => D::Ref(name_of(sexp).unwrap()),
        },
        Kind::Keyword(k) => {
            err(
                sink,
                sexp.span,
                format!("`:{k}` is a record key; write (:{k} value …)"),
            );
            return None;
        }
        Kind::Row(items) => {
            let mut out = Vec::with_capacity(items.len());
            for item in items {
                if let Some(target) = spread(item, sink) {
                    out.push((true, target?));
                } else {
                    out.push((false, datum(item, sink)?));
                }
            }
            D::Array(out)
        }
        Kind::List(items) => list(sexp, items, sink)?,
    };
    Some(Datum {
        kind,
        span: sexp.span,
    })
}

/// `Some` when `sexp` is `(... value)`.
fn spread(sexp: &Sexp, sink: &mut Sink) -> Option<Option<Datum>> {
    let items = sexp.list()?;
    if items.first()?.symbol()? != "..." {
        return None;
    }
    match items {
        [_, value] => Some(datum(value, sink)),
        _ => {
            err(sink, sexp.span, "write (... NAME)");
            Some(None)
        }
    }
}

fn list(sexp: &Sexp, items: &[Sexp], sink: &mut Sink) -> Option<D> {
    let Some(first) = items.first() else {
        err(
            sink,
            sexp.span,
            "an empty list is no value; write [] or (record)",
        );
        return None;
    };
    if first.keyword().is_some() {
        return record(items, sink).map(D::Record);
    }
    let head = first.symbol().unwrap_or("");
    let args = &items[1..];
    match head {
        "record" => record(args, sink).map(D::Record),
        "era" => match args {
            [value] => name_of(value).map(D::Era),
            _ => {
                err(sink, sexp.span, "write (era NAME)");
                None
            }
        },
        "ref" => {
            let base = args.first().and_then(name_of);
            let Some(base) = base else {
                err(sink, sexp.span, "write (ref NAME key …)");
                return None;
            };
            let mut path = Vec::new();
            for part in &args[1..] {
                match &part.kind {
                    Kind::Symbol(s) | Kind::Str(s) => path.push(Key::Name(s.clone())),
                    Kind::Num(n) if n.value.is_int() && n.value.num >= 0 => {
                        path.push(Key::Index(n.value.num as usize))
                    }
                    _ => {
                        err(sink, part.span, "a path part is a name or an index");
                        return None;
                    }
                }
            }
            if path.is_empty() {
                err(sink, sexp.span, "(ref NAME) is just NAME");
                return None;
            }
            Some(D::Member(base, path))
        }
        "-" if args.len() == 1 => Some(D::Neg(Box::new(datum(&args[0], sink)?))),
        "+" | "-" | "*" | "/" => {
            if args.len() < 2 {
                err(
                    sink,
                    sexp.span,
                    format!("`{head}` takes two or more operands"),
                );
                return None;
            }
            let ops: Option<Vec<Datum>> = args.iter().map(|a| datum(a, sink)).collect();
            Some(D::Op(head.chars().next().unwrap(), ops?))
        }
        "mix" => mix(sexp, args, sink),
        "text" => match args {
            [Sexp {
                kind: Kind::Str(template),
                span,
            }] => text(template, *span, sink).map(D::Text),
            _ => {
                err(sink, sexp.span, "write (text \"prose with {holes}\")");
                None
            }
        },
        "as" => match args {
            [ty, value] => Some(D::As(type_expr(ty, sink)?, Box::new(datum(value, sink)?))),
            _ => {
                err(sink, sexp.span, "write (as Type value)");
                None
            }
        },
        _ => {
            err(sink, first.span, format!("`{head}` is not a value form"));
            None
        }
    }
}

/// The pieces of a `(text …)` template. A hole is `{PATH}` or `{PATH FORMAT}`: PATH is a value
/// name and then property names or indices joined with `.`, and FORMAT is `%` or `x`. `{{` and
/// `}}` write a literal brace.
fn text(template: &str, span: Span, sink: &mut Sink) -> Option<Vec<Piece>> {
    let mut pieces = Vec::new();
    let mut literal = String::new();
    let mut chars = template.chars().peekable();
    let mut ok = true;
    while let Some(c) = chars.next() {
        match c {
            '{' if chars.peek() == Some(&'{') => {
                chars.next();
                literal.push('{');
            }
            '}' if chars.peek() == Some(&'}') => {
                chars.next();
                literal.push('}');
            }
            '}' => {
                err(
                    sink,
                    span,
                    "a `}` with no `{`; write `}}` for a literal brace",
                );
                ok = false;
            }
            '{' => {
                let mut source = String::new();
                let mut closed = false;
                for c in chars.by_ref() {
                    if c == '}' {
                        closed = true;
                        break;
                    }
                    source.push(c);
                }
                if !closed {
                    err(sink, span, format!("the hole `{{{source}` has no `}}`"));
                    return None;
                }
                match hole(&source, span) {
                    Ok(hole) => pieces.push(Piece {
                        text: std::mem::take(&mut literal),
                        hole: Some(hole),
                    }),
                    Err(message) => {
                        err(sink, span, message);
                        ok = false;
                    }
                }
            }
            c => literal.push(c),
        }
    }
    if pieces.is_empty() && ok {
        err(sink, span, "a (text …) without a {hole} is a plain string");
        return None;
    }
    pieces.push(Piece {
        text: literal,
        hole: None,
    });
    ok.then_some(pieces)
}

fn hole(source: &str, span: Span) -> Result<Hole, String> {
    let mut words = source.split_whitespace();
    let path = words.next().ok_or("an empty hole; write {name.key}")?;
    let format = match words.next() {
        None => Format::Number,
        Some("%") => Format::Percent,
        Some("x") => Format::Times,
        Some(other) => return Err(format!("`{other}` is not a format; write `%` or `x`")),
    };
    if words.next().is_some() {
        return Err(format!("`{{{source}}}` is a path and at most one format"));
    }
    let mut parts = path.split('.');
    let base = Name {
        text: parts.next().unwrap_or_default().to_string(),
        span,
    };
    let keys: Vec<Key> = parts
        .map(|part| match part.parse::<usize>() {
            Ok(i) => Ok(Key::Index(i)),
            Err(_) if !part.is_empty() => Ok(Key::Name(part.to_string())),
            Err(_) => Err(format!("`{path}` has an empty part")),
        })
        .collect::<Result<_, _>>()?;
    if base.text.is_empty() {
        return Err(format!("`{path}` has an empty part"));
    }
    let kind = if keys.is_empty() {
        D::Ref(base)
    } else {
        D::Member(base, keys)
    };
    Ok(Hole {
        value: Datum { kind, span },
        format,
        source: source.to_string(),
    })
}

/// Replaces every `(text …)` with its finished string. A hole that reads nothing, or reads a value
/// that is not a number or a string, is an error.
pub fn render_texts(catalog: &mut crate::lower::Catalog) -> Sink {
    let mut sink = Sink::default();
    let mut rendered = Vec::new();
    {
        let values = crate::value::Values::new(catalog);
        let mut texts = Vec::new();
        for def in &catalog.defs {
            texts_in(&def.value, &mut texts);
        }
        for text in texts {
            match values.datum(&text.kind) {
                Ok(crate::value::V::Str(s)) => rendered.push(s),
                Ok(_) => unreachable!("a (text …) evaluates to a string"),
                Err(message) => {
                    sink.push(
                        Diagnostic::error("bad-hole", text.span, message).label("in this text"),
                    );
                    rendered.push(String::new());
                }
            }
        }
    }
    let mut rendered = rendered.into_iter();
    for def in &mut catalog.defs {
        replace_texts(&mut def.value, &mut rendered);
    }
    sink
}

fn texts_in<'a>(d: &'a Datum, out: &mut Vec<&'a Datum>) {
    match &d.kind {
        D::Text(_) => out.push(d),
        D::Array(items) => items.iter().for_each(|(_, v)| texts_in(v, out)),
        D::Record(entries) => entries.iter().for_each(|e| match e {
            Entry::Pair(_, v) | Entry::Spread(v) => texts_in(v, out),
        }),
        D::Neg(v) | D::As(_, v) | D::Mix(v) => texts_in(v, out),
        D::Op(_, vs) => vs.iter().for_each(|v| texts_in(v, out)),
        _ => {}
    }
}

fn replace_texts(d: &mut Datum, rendered: &mut impl Iterator<Item = String>) {
    match &mut d.kind {
        D::Text(_) => d.kind = D::Str(rendered.next().expect("one string per text")),
        D::Array(items) => items
            .iter_mut()
            .for_each(|(_, v)| replace_texts(v, rendered)),
        D::Record(entries) => entries.iter_mut().for_each(|e| match e {
            Entry::Pair(_, v) | Entry::Spread(v) => replace_texts(v, rendered),
        }),
        D::Neg(v) | D::As(_, v) | D::Mix(v) => replace_texts(v, rendered),
        D::Op(_, vs) => vs.iter_mut().for_each(|v| replace_texts(v, rendered)),
        _ => {}
    }
}

/// `(mix :kind share …)`. Each share is a percentage; the check pass sums them like an Era's mix.
fn mix(sexp: &Sexp, args: &[Sexp], sink: &mut Sink) -> Option<D> {
    let mut entries = Vec::new();
    for pair in args.chunks(2) {
        let [key, value] = pair else {
            err(
                sink,
                pair[0].span,
                "a mix is :kind share pairs, like :page 60%",
            );
            return None;
        };
        let Some(kind) = key.keyword() else {
            err(sink, key.span, "a mix is :kind share pairs, like :page 60%");
            return None;
        };
        let Kind::Num(n) = &value.kind else {
            err(sink, value.span, "a mix share is a percentage, like 8%");
            return None;
        };
        if n.unit.dimension() != Dimension::Share {
            err(
                sink,
                value.span,
                format!(
                    "a mix share is a percentage; write {}%",
                    n.value * Ratio::int(100)
                ),
            );
            return None;
        }
        let share = n.base();
        if share < Ratio::int(0) || share > Ratio::int(1) {
            err(sink, value.span, "a mix share is between 0% and 100%");
            return None;
        }
        entries.push(Entry::Pair(
            Name {
                text: kind.to_string(),
                span: key.span,
            },
            Datum {
                kind: D::Num(share),
                span: value.span,
            },
        ));
    }
    Some(D::Mix(Box::new(Datum {
        kind: D::Record(entries),
        span: sexp.span,
    })))
}

/// Every `(mix …)` in a def value, as a mix the Era mix check reads.
pub fn mixes(defs: &[Def]) -> Vec<crate::lower::Mix> {
    fn walk(d: &Datum, out: &mut Vec<crate::lower::Mix>) {
        match &d.kind {
            D::Mix(inner) => {
                if let D::Record(entries) = &inner.kind {
                    let shares = entries
                        .iter()
                        .filter_map(|entry| match entry {
                            Entry::Pair(
                                kind,
                                Datum {
                                    kind: D::Num(n),
                                    span,
                                },
                            ) => Some((
                                kind.clone(),
                                crate::lower::Spanned {
                                    value: crate::num::Number {
                                        value: *n,
                                        unit: crate::num::Unit::None,
                                    },
                                    span: *span,
                                },
                            )),
                            _ => None,
                        })
                        .collect();
                    out.push(crate::lower::Mix {
                        name: None,
                        shares,
                        span: inner.span,
                    });
                }
            }
            D::Array(items) => items.iter().for_each(|(_, item)| walk(item, out)),
            D::Record(entries) => entries.iter().for_each(|entry| match entry {
                Entry::Pair(_, value) | Entry::Spread(value) => walk(value, out),
            }),
            D::Neg(value) | D::As(_, value) => walk(value, out),
            D::Op(_, items) => items.iter().for_each(|item| walk(item, out)),
            _ => {}
        }
    }
    let mut out = Vec::new();
    for def in defs {
        walk(&def.value, &mut out);
    }
    out
}

fn record(items: &[Sexp], sink: &mut Sink) -> Option<Vec<Entry>> {
    let mut out = Vec::new();
    let mut i = 0;
    while i < items.len() {
        let item = &items[i];
        if let Some(target) = spread(item, sink) {
            out.push(Entry::Spread(target?));
            i += 1;
            continue;
        }
        let key = match &item.kind {
            Kind::Keyword(k) | Kind::Str(k) => Name {
                text: k.clone(),
                span: item.span,
            },
            _ => {
                err(
                    sink,
                    item.span,
                    format!(
                        "expected a record key like :name, found {}",
                        item.describe()
                    ),
                );
                return None;
            }
        };
        let Some(value) = items.get(i + 1) else {
            err(sink, item.span, format!("`{}` has no value", key.text));
            return None;
        };
        out.push(Entry::Pair(key, datum(value, sink)?));
        i += 2;
    }
    Some(out)
}

/// Every value name a datum reads, with its span.
pub fn refs<'a>(d: &'a Datum, out: &mut Vec<&'a Name>) {
    match &d.kind {
        D::Ref(n) | D::Member(n, _) => out.push(n),
        D::Array(items) => items.iter().for_each(|(_, v)| refs(v, out)),
        D::Record(entries) => entries.iter().for_each(|e| match e {
            Entry::Pair(_, v) | Entry::Spread(v) => refs(v, out),
        }),
        D::Neg(v) | D::As(_, v) | D::Mix(v) => refs(v, out),
        D::Op(_, vs) => vs.iter().for_each(|v| refs(v, out)),
        D::Text(pieces) => pieces
            .iter()
            .filter_map(|p| p.hole.as_ref())
            .for_each(|h| refs(&h.value, out)),
        _ => {}
    }
}

/// The identifiers a type annotation uses, with whether each follows `typeof` (a value).
pub fn type_names(ty: &str) -> Vec<(String, bool)> {
    let bytes = ty.as_bytes();
    let mut out = Vec::new();
    let mut i = 0;
    let mut after_typeof = false;
    while i < bytes.len() {
        let c = bytes[i];
        if c == b'\'' || c == b'"' || c == b'`' {
            i += 1;
            while i < bytes.len() && bytes[i] != c {
                i += 1;
            }
            i += 1;
            continue;
        }
        if c.is_ascii_alphabetic() || c == b'_' || c == b'$' {
            let start = i;
            while i < bytes.len()
                && (bytes[i].is_ascii_alphanumeric() || bytes[i] == b'_' || bytes[i] == b'$')
            {
                i += 1;
            }
            let word = &ty[start..i];
            let before = ty[..start].trim_end();
            let after = ty[i..].trim_start();
            let qualified = before.ends_with('.') && !before.ends_with("...");
            let property = after.starts_with(':') || after.starts_with("?:");
            if word == "typeof" {
                after_typeof = true;
                continue;
            }
            if !qualified && !property && !TS_TYPES.contains(&word) {
                out.push((word.to_string(), after_typeof));
            }
            after_typeof = false;
            continue;
        }
        i += 1;
    }
    out
}

/// Where a name a generated module uses comes from.
#[derive(Clone, Debug, PartialEq)]
pub enum Origin {
    /// Declared in the same generated module.
    Local,
    /// Another generated module, such as `./kinds.ts`.
    Generated(String),
    /// A TypeScript module outside the generated catalog, such as `effect`.
    Path(String),
}

/// The names generated modules can use: defs, constants, typed exports, imports, and types.
pub struct Scope<'a> {
    pub values: BTreeMap<&'a str, (&'a str, bool)>,
    pub types: BTreeMap<&'a str, (&'a str, bool)>,
}

impl<'a> Scope<'a> {
    /// `(name, (module or path, generated?))` for every value and type.
    pub fn new(catalog: &'a crate::lower::Catalog) -> Scope<'a> {
        let mut values = BTreeMap::new();
        let mut types = BTreeMap::new();
        for (module, names) in TYPED_EXPORTS {
            for name in names.iter() {
                // A typed module exports both a value (`COMPONENT_IDS`) and, often, the Schema
                // const and its type under one name (`ComponentId`). Insert it in both maps so
                // either position resolves to the same generated module.
                values.insert(*name, (*module, true));
                types.insert(*name, (*module, true));
            }
        }
        for def in &catalog.defs {
            values.insert(def.export.as_str(), (def.module.as_str(), true));
            if let Some(ids) = &def.ids {
                values.insert(ids.as_str(), (def.module.as_str(), true));
            }
            if let Some(id_type) = &def.id_type {
                values.insert(id_type.as_str(), (def.module.as_str(), true));
                types.insert(id_type.as_str(), (def.module.as_str(), true));
            }
        }
        for ty in &catalog.type_defs {
            types.insert(ty.name.text.as_str(), ("types", true));
        }
        for id in &catalog.ids {
            values.insert(id.name.text.as_str(), ("ids", true));
            // A generated module may already export the same id as a type, such as `ComponentId`.
            // Keep that local type so its own module does not import it from `ids.ts`.
            types.entry(id.name.text.as_str()).or_insert(("ids", true));
        }
        Scope { values, types }
    }

    fn origin(entry: (&str, bool), module: &str) -> Origin {
        match entry {
            (m, true) if m == module => Origin::Local,
            (m, true) => Origin::Generated(format!("./{m}.ts")),
            (path, false) => Origin::Path(path.to_string()),
        }
    }

    pub fn value(&self, name: &str, module: &str) -> Option<Origin> {
        self.values.get(name).map(|e| Self::origin(*e, module))
    }

    pub fn ty(&self, name: &str, module: &str) -> Option<Origin> {
        self.types.get(name).map(|e| Self::origin(*e, module))
    }
}

/// Rewrites every reference to a def or const into the SCREAM_CASE name the generated module
/// exports, so content can write `db-engines` and the TypeScript still reads `DB_ENGINES`.
pub fn rewrite(catalog: &mut crate::lower::Catalog) {
    let mut names: BTreeMap<String, String> = BTreeMap::new();
    // A typed export or an `:ids` array has no content name of its own; its kebab spelling is
    // that name, so `(ref incidents split-brain duration)` reads `INCIDENTS`.
    let screams = TYPED_EXPORTS
        .iter()
        .flat_map(|(_, n)| n.iter().map(|n| n.to_string()))
        .chain(catalog.defs.iter().filter_map(|d| d.ids.clone()));
    for export in screams {
        if export
            .bytes()
            .all(|b| b.is_ascii_uppercase() || b.is_ascii_digit() || b == b'_')
        {
            names.insert(export.to_ascii_lowercase().replace('_', "-"), export);
        }
    }
    for def in &catalog.defs {
        names.insert(def.name.text.clone(), def.export.clone());
    }
    for def in &mut catalog.defs {
        rewrite_datum(&mut def.value, &names);
    }
    for id in &mut catalog.ids {
        if let Some(export) = names.get(&id.values.text) {
            id.values.text = export.clone();
        }
    }
    for component in &mut catalog.components {
        rewrite_value(&mut component.name.value, &names);
        rewrite_value(&mut component.product.value, &names);
        rewrite_value(&mut component.blurb.value, &names);
        rewrite_value(&mut component.latency.value, &names);
    }
    for research in &mut catalog.research {
        rewrite_value(&mut research.name.value, &names);
        rewrite_value(&mut research.blurb.value, &names);
        if let Some(shape) = &mut research.shape {
            for (_, value) in &mut shape.fields {
                rewrite_value(&mut value.value, &names);
            }
        }
    }
    for era in &mut catalog.eras {
        rewrite_value(&mut era.name.value, &names);
        rewrite_value(&mut era.question.value, &names);
        rewrite_value(&mut era.arrivals.value, &names);
    }
    for incident in &mut catalog.incidents {
        rewrite_value(&mut incident.name.value, &names);
        rewrite_value(&mut incident.cause.value, &names);
        rewrite_value(&mut incident.prevention.value, &names);
        if let Some((_, value)) = &mut incident.surge {
            rewrite_value(&mut value.value, &names);
        }
    }
    for gate in &mut catalog.gates {
        if let crate::lower::GateLabel::Table(name) = &mut gate.what {
            name.text = crate::lower::constant(&name.text);
        }
        let values = match &mut gate.open {
            crate::lower::GateValues::Free(values) | crate::lower::GateValues::Locked(values) => {
                values
            }
        };
        for value in values {
            rewrite_datum(value, &names);
        }
    }
    for state in &mut catalog.states {
        for field in &mut state.fields {
            rewrite_datum(&mut field.default, &names);
            if let Some(name) = &mut field.values_name {
                name.text = crate::lower::constant(&name.text);
            }
            if let Some(crate::lower::GateLabel::Table(name)) = &mut field.label {
                name.text = crate::lower::constant(&name.text);
            }
        }
    }
}

fn rename(name: &mut crate::lower::Name, names: &BTreeMap<String, String>) {
    if let Some(export) = names.get(&name.text) {
        name.text = export.clone();
    }
}

fn rewrite_value(value: &mut crate::lower::Value, names: &BTreeMap<String, String>) {
    match value {
        crate::lower::Value::Const(name) => rename(name, names),
        crate::lower::Value::Ref(path) => {
            if let Some(first) = path.first_mut() {
                rename(first, names);
            }
        }
        _ => {}
    }
}

fn rewrite_datum(datum: &mut Datum, names: &BTreeMap<String, String>) {
    match &mut datum.kind {
        D::Ref(name) => rename(name, names),
        D::Member(base, _) => rename(base, names),
        D::Array(items) => {
            for (_, value) in items {
                rewrite_datum(value, names);
            }
        }
        D::Record(entries) => {
            for entry in entries {
                match entry {
                    Entry::Pair(_, value) | Entry::Spread(value) => rewrite_datum(value, names),
                }
            }
        }
        D::Neg(value) | D::As(_, value) | D::Mix(value) => rewrite_datum(value, names),
        D::Op(_, values) => {
            for value in values {
                rewrite_datum(value, names);
            }
        }
        D::Text(pieces) => {
            for hole in pieces.iter_mut().filter_map(|p| p.hole.as_mut()) {
                rewrite_datum(&mut hole.value, names);
            }
        }
        _ => {}
    }
}

/// Checks the defs: names are unique, references and types resolve, and record keys appear once.
pub fn check(catalog: &crate::lower::Catalog) -> Sink {
    let mut sink = Sink::default();
    let scope = Scope::new(catalog);
    let mut seen: BTreeMap<&str, &Name> = BTreeMap::new();
    let typed: BTreeSet<&str> = TYPED_EXPORTS
        .iter()
        .flat_map(|(_, n)| n.iter().copied())
        .collect();
    let known: Vec<&str> = scope.values.keys().copied().collect();
    let known_types: Vec<&str> = scope.types.keys().copied().collect();
    for ty in &catalog.type_defs {
        for (word, is_value) in type_names(&ty.ty) {
            let found = if is_value {
                scope.value(&word, "types").is_some() || scope.ty(&word, "types").is_some()
            } else {
                scope.ty(&word, "types").is_some()
            };
            if !found {
                let name = Name {
                    text: word,
                    span: ty.span,
                };
                let mut d = crate::check::unknown("unknown-type", &name, "type", &known_types);
                if d.help.is_none() {
                    d = d.help("declare it in content with (type NAME expression)");
                }
                sink.push(d);
            }
        }
    }
    for def in &catalog.defs {
        let n = def.export.as_str();
        if let Some(first) = seen.insert(n, &def.name) {
            sink.push(
                Diagnostic::error(
                    "duplicate",
                    def.name.span,
                    format!("the def `{n}` is defined twice"),
                )
                .label("second definition")
                .note(first.span, "first defined here"),
            );
        } else if typed.contains(n) {
            sink.push(Diagnostic::error(
                "duplicate",
                def.name.span,
                format!("`{n}` is already declared by another form"),
            ));
        }
        for extra in [&def.ids, &def.id_type].into_iter().flatten() {
            if let Some(first) = seen.insert(extra.as_str(), &def.name) {
                sink.push(
                    Diagnostic::error(
                        "duplicate",
                        def.span,
                        format!("`{extra}` is declared twice"),
                    )
                    .label("second declaration")
                    .note(first.span, "first declared here"),
                );
            } else if typed.contains(extra.as_str()) {
                sink.push(Diagnostic::error(
                    "duplicate",
                    def.span,
                    format!("`{extra}` is already declared by another form"),
                ));
            }
        }
        let mut used = Vec::new();
        refs(&def.value, &mut used);
        for r in used {
            if r.text == def.export {
                sink.push(Diagnostic::error(
                    "self-reference",
                    r.span,
                    format!("`{}` reads itself", r.text),
                ));
            } else if scope.value(&r.text, &def.module).is_none() {
                let mut d = crate::check::unknown("unknown-name", r, "value", &known);
                if d.help.is_none() {
                    d = d.help("define it with (def …), or name a generated value");
                }
                sink.push(d);
            }
        }
        for ty in [&def.ty, &def.satisfies].into_iter().flatten() {
            for (word, is_value) in type_names(ty) {
                let found = if is_value {
                    scope.value(&word, &def.module).is_some()
                        || scope.ty(&word, &def.module).is_some()
                } else {
                    scope.ty(&word, &def.module).is_some()
                };
                if !found {
                    let name = Name {
                        text: word,
                        span: def.span,
                    };
                    let mut d = crate::check::unknown("unknown-type", &name, "type", &known_types);
                    if d.help.is_none() {
                        d = d.help("declare it in content with (type NAME expression)");
                    }
                    sink.push(d);
                }
            }
        }
        duplicate_keys(&def.value, &mut sink);
    }
    sink
}

fn duplicate_keys(d: &Datum, sink: &mut Sink) {
    match &d.kind {
        D::Record(entries) => {
            let mut seen: BTreeMap<&str, Span> = BTreeMap::new();
            for e in entries {
                match e {
                    Entry::Pair(k, v) => {
                        if let Some(first) = seen.insert(&k.text, k.span) {
                            sink.push(
                                Diagnostic::error(
                                    "duplicate-key",
                                    k.span,
                                    format!("the key `{}` appears twice in one record", k.text),
                                )
                                .note(first, "first here"),
                            );
                        }
                        duplicate_keys(v, sink);
                    }
                    Entry::Spread(v) => duplicate_keys(v, sink),
                }
            }
        }
        D::Array(items) => items.iter().for_each(|(_, v)| duplicate_keys(v, sink)),
        D::Neg(v) | D::As(_, v) | D::Mix(v) => duplicate_keys(v, sink),
        D::Op(_, vs) => vs.iter().for_each(|v| duplicate_keys(v, sink)),
        _ => {}
    }
}

// ---------------------------------------------------------------------------------------------
// TypeScript

/// A single-quoted TypeScript string. Control characters other than a tab, and the two Unicode
/// line separators, are escaped, so no string can end the literal or the line early.
pub(crate) fn string(s: &str) -> String {
    let mut out = String::from("'");
    for c in s.chars() {
        match c {
            '\\' => out.push_str("\\\\"),
            '\'' => out.push_str("\\'"),
            '\n' => out.push_str("\\n"),
            c if (c.is_control() && c != '\t') || c == '\u{2028}' || c == '\u{2029}' => {
                let _ = write!(out, "\\u{{{:x}}}", c as u32);
            }
            c => out.push(c),
        }
    }
    out.push('\'');
    out
}

fn is_ident(s: &str) -> bool {
    let mut chars = s.chars();
    chars
        .next()
        .is_some_and(|c| c.is_ascii_alphabetic() || c == '_' || c == '$')
        && chars.all(|c| c.is_ascii_alphanumeric() || c == '_' || c == '$')
}

fn key(s: &str) -> String {
    if is_ident(s)
        || (!s.is_empty()
            && s.bytes().all(|b| b.is_ascii_digit())
            && (s == "0" || !s.starts_with('0')))
    {
        s.to_string()
    } else {
        string(s)
    }
}

fn prec(op: char) -> u8 {
    if op == '+' || op == '-' {
        1
    } else {
        2
    }
}

const WIDTH: usize = 100;

/// A datum as a TypeScript expression at nesting `depth`, starting at column `col`. A record or
/// array that does not fit in `WIDTH` columns puts one entry on each line.
pub fn ts(d: &Datum, depth: usize, col: usize) -> String {
    if let D::Mix(inner) = &d.kind {
        return ts(inner, depth, col);
    }
    let flat = flat(d);
    if col + flat.len() <= WIDTH || !matches!(d.kind, D::Array(_) | D::Record(_) | D::As(..)) {
        return flat;
    }
    let pad = "  ".repeat(depth + 1);
    let close = "  ".repeat(depth);
    let inner = pad.len();
    match &d.kind {
        D::Array(items) => {
            let mut o = String::from("[\n");
            for (spread, v) in items {
                let dots = if *spread { "..." } else { "" };
                let _ = writeln!(o, "{pad}{dots}{},", ts(v, depth + 1, inner + dots.len()));
            }
            let _ = write!(o, "{close}]");
            o
        }
        D::Record(entries) => {
            let mut o = String::from("{\n");
            for e in entries {
                match e {
                    Entry::Pair(k, v) => {
                        let k = key(&k.text);
                        let _ = writeln!(o, "{pad}{k}: {},", ts(v, depth + 1, inner + k.len() + 2));
                    }
                    Entry::Spread(v) => {
                        let _ = writeln!(o, "{pad}...{},", ts(v, depth + 1, inner + 3));
                    }
                }
            }
            let _ = write!(o, "{close}}}");
            o
        }
        D::As(ty, v) => format!("{} as {ty}", ts(v, depth, col)),
        _ => unreachable!(),
    }
}

fn flat(d: &Datum) -> String {
    match &d.kind {
        D::Num(r) => r.decimal().expect("a literal is a finite decimal"),
        D::Str(s) => string(s),
        D::Bool(b) => b.to_string(),
        D::Null => "null".into(),
        D::Undefined => "undefined".into(),
        D::Inf => "Infinity".into(),
        D::Ref(n) => n.text.clone(),
        D::Member(n, path) => {
            let mut o = n.text.clone();
            for k in path {
                match k {
                    Key::Name(s) if is_ident(s) => {
                        let _ = write!(o, ".{s}");
                    }
                    Key::Name(s) => {
                        let _ = write!(o, "[{}]", string(s));
                    }
                    Key::Index(i) => {
                        let _ = write!(o, "[{i}]");
                    }
                }
            }
            o
        }
        D::Array(items) => {
            let parts: Vec<String> = items
                .iter()
                .map(|(s, v)| format!("{}{}", if *s { "..." } else { "" }, flat(v)))
                .collect();
            format!("[{}]", parts.join(", "))
        }
        D::Record(entries) if entries.is_empty() => "{}".into(),
        D::Record(entries) => {
            let parts: Vec<String> = entries
                .iter()
                .map(|e| match e {
                    Entry::Pair(k, v) => format!("{}: {}", key(&k.text), flat(v)),
                    Entry::Spread(v) => format!("...{}", flat(v)),
                })
                .collect();
            format!("{{ {} }}", parts.join(", "))
        }
        D::Neg(v) => match v.kind {
            D::Op(..) | D::Neg(_) | D::As(..) => format!("-({})", flat(v)),
            _ => format!("-{}", flat(v)),
        },
        D::Op(op, vs) => {
            let mut o = String::new();
            for (i, v) in vs.iter().enumerate() {
                if i > 0 {
                    let _ = write!(o, " {op} ");
                }
                let wrap = match &v.kind {
                    D::Op(inner, _) => {
                        prec(*inner) < prec(*op) || (i > 0 && prec(*inner) == prec(*op))
                    }
                    D::As(..) => true,
                    D::Num(r) => i > 0 && r.num < 0,
                    _ => false,
                };
                if wrap {
                    let _ = write!(o, "({})", flat(v));
                } else {
                    o.push_str(&flat(v));
                }
            }
            o
        }
        D::As(ty, v) => format!("{} as {ty}", flat(v)),
        D::Mix(v) => flat(v),
        D::Era(name) => format!("(era {})", name.text),
        D::Text(pieces) => {
            let mut template = String::new();
            for piece in pieces {
                template.push_str(&piece.text.replace('{', "{{").replace('}', "}}"));
                if let Some(hole) = &piece.hole {
                    let _ = write!(template, "{{{}}}", hole.source);
                }
            }
            format!("(text {})", string(&template))
        }
    }
}

/// Defs in dependency order, with the catalog order as the tie-break. A group can move a def
/// into another module, so its position in the catalog no longer says which local values it may
/// read.
fn ordered(defs: Vec<&Def>) -> Vec<&Def> {
    let mut index = BTreeMap::new();
    for (at, def) in defs.iter().enumerate() {
        index.insert(def.export.as_str(), at);
    }
    let mut deps = vec![Vec::new(); defs.len()];
    let mut users = vec![Vec::new(); defs.len()];
    for (at, def) in defs.iter().enumerate() {
        let mut used = Vec::new();
        refs(&def.value, &mut used);
        let mut seen = BTreeSet::new();
        for name in used {
            if let Some(&dep) = index.get(name.text.as_str()) {
                if dep != at && seen.insert(dep) {
                    deps[at].push(dep);
                    users[dep].push(at);
                }
            }
        }
    }
    let mut left: Vec<usize> = deps.iter().map(Vec::len).collect();
    let mut ready: BTreeSet<usize> = left
        .iter()
        .enumerate()
        .filter(|(_, count)| **count == 0)
        .map(|(at, _)| at)
        .collect();
    let mut done = vec![false; defs.len()];
    let mut out = Vec::with_capacity(defs.len());
    while let Some(&at) = ready.iter().next() {
        ready.remove(&at);
        done[at] = true;
        out.push(defs[at]);
        for &user in &users[at] {
            left[user] -= 1;
            if left[user] == 0 {
                ready.insert(user);
            }
        }
    }
    // A cycle cannot be emitted in dependency order. Keep the rest in catalog order so the
    // diagnostic from the check pass, not a panic, decides what happens next.
    if out.len() != defs.len() {
        for (at, def) in defs.iter().enumerate() {
            if !done[at] {
                out.push(def);
            }
        }
    }
    out
}

/// One generated def, with its doc, annotation, value, and optional id array.
fn render_def(
    scope: &Scope<'_>,
    module: &str,
    def: &Def,
    needs: &mut Vec<(Origin, String, bool)>,
) -> String {
    let mut add = |origin: Option<Origin>, name: &str, ty: bool| {
        if let Some(origin) = origin {
            if origin != Origin::Local && !needs.iter().any(|(o, n, _)| o == &origin && n == name) {
                needs.push((origin, name.to_string(), ty));
            }
        }
    };
    let mut used = Vec::new();
    refs(&def.value, &mut used);
    for r in used {
        add(scope.value(&r.text, module), &r.text, false);
    }
    for ty in [&def.ty, &def.satisfies].into_iter().flatten() {
        for (word, is_value) in type_names(ty) {
            let origin = if is_value {
                scope
                    .value(&word, module)
                    .or_else(|| scope.ty(&word, module))
            } else {
                scope.ty(&word, module)
            };
            add(origin, &word, true);
        }
    }
    let mut body = String::new();
    if let Some(doc) = &def.doc {
        if doc.contains('\n') {
            let _ = writeln!(body, "/**");
            for line in doc.lines() {
                let _ = writeln!(body, "{}", format!(" * {line}").trim_end());
            }
            let _ = writeln!(body, " */");
        } else {
            let _ = writeln!(body, "/** {doc} */");
        }
    }
    let ann = def
        .ty
        .as_ref()
        .map(|t| format!(": {t}"))
        .unwrap_or_default();
    let head = format!("export const {}{ann} = ", def.export);
    let mut line = format!("{head}{}", ts(&def.value, 0, head.len()));
    if def.as_const {
        line.push_str(" as const");
    }
    if let Some(s) = &def.satisfies {
        let _ = write!(line, " satisfies {s}");
    }
    let _ = writeln!(body, "{line}");
    if let Some(ids) = &def.ids {
        let keys: Vec<String> = match &def.value.kind {
            D::Record(entries) => entries
                .iter()
                .filter_map(|entry| match entry {
                    Entry::Pair(key, _) => Some(string(&key.text)),
                    Entry::Spread(_) => None,
                })
                .collect(),
            _ => Vec::new(),
        };
        let _ = writeln!(body, "export const {ids} = [{}] as const", keys.join(", "));
        if let Some(id_type) = &def.id_type {
            let _ = writeln!(body, "export const {id_type} = Schema.Literals({ids})");
            let _ = writeln!(body, "export type {id_type} = typeof {id_type}.Type");
            add(Some(Origin::Path("effect".into())), "Schema", false);
        }
    }
    body
}

/// Every value name the typed forms read. Those defs must come before the typed body in their
/// generated module, while a def that reads a typed export must come after it.
fn typed_refs(catalog: &crate::lower::Catalog) -> BTreeSet<String> {
    let mut out = BTreeSet::new();
    let mut add = |name: &Name| {
        out.insert(name.text.clone());
    };
    let mut add_value = |value: &crate::lower::Value| match value {
        crate::lower::Value::Const(name) => add(name),
        crate::lower::Value::Ref(path) => {
            if let Some(name) = path.first() {
                add(name);
            }
        }
        _ => {}
    };
    for component in &catalog.components {
        for value in [
            &component.name,
            &component.product,
            &component.blurb,
            &component.latency,
        ] {
            add_value(&value.value);
        }
    }
    for research in &catalog.research {
        add_value(&research.name.value);
        add_value(&research.blurb.value);
        for (_, value) in research.shape.iter().flat_map(|s| &s.fields) {
            add_value(&value.value);
        }
    }
    for era in &catalog.eras {
        add_value(&era.name.value);
        add_value(&era.question.value);
        add_value(&era.arrivals.value);
    }
    for incident in &catalog.incidents {
        add_value(&incident.name.value);
        add_value(&incident.cause.value);
        add_value(&incident.prevention.value);
        if let Some((_, value)) = &incident.surge {
            add_value(&value.value);
        }
    }
    for gate in &catalog.gates {
        let values = match &gate.open {
            crate::lower::GateValues::Free(values) | crate::lower::GateValues::Locked(values) => {
                values
            }
        };
        for value in values {
            let mut used = Vec::new();
            refs(value, &mut used);
            for name in used {
                add(name);
            }
        }
    }
    for state in &catalog.states {
        for field in &state.fields {
            let mut used = Vec::new();
            refs(&field.default, &mut used);
            for name in used {
                add(name);
            }
        }
    }
    out
}

/// The defs of a generated module, split into the defs the typed body reads and the rest. A def
/// that reads a typed export in the same module must come after it; a def the typed body reads
/// must come before it. Keeping the two groups separate lets a typed module use a constant
/// without a hand-written import or a use-before-declaration.
pub fn module(
    catalog: &crate::lower::Catalog,
    module: &str,
) -> (Vec<(Origin, String, bool)>, String, String) {
    let scope = Scope::new(catalog);
    let mut needs: Vec<(Origin, String, bool)> = Vec::new();
    let defs = ordered(catalog.defs.iter().filter(|d| d.module == module).collect());
    let typed = typed_refs(catalog);
    let mut early: BTreeSet<&str> = defs
        .iter()
        .filter(|def| typed.contains(def.export.as_str()))
        .map(|def| def.export.as_str())
        .collect();
    // A def the typed body reads may itself read another local def, so include that closure.
    loop {
        let mut added = false;
        for def in &defs {
            if !early.contains(def.export.as_str()) {
                continue;
            }
            let mut used = Vec::new();
            refs(&def.value, &mut used);
            for name in used {
                if defs.iter().any(|d| d.export == name.text) && early.insert(name.text.as_str()) {
                    added = true;
                }
            }
        }
        if !added {
            break;
        }
    }
    let mut early_body = String::new();
    let mut late_body = String::new();
    for def in defs {
        let target = if early.contains(def.export.as_str()) {
            &mut early_body
        } else {
            &mut late_body
        };
        let block = render_def(&scope, module, def, &mut needs);
        let multiline = block.lines().count() > 1;
        if !target.is_empty() || multiline {
            target.push('\n');
        }
        target.push_str(&block);
    }
    // A name read as a value needs a value import even when a type also uses it.
    let values: BTreeSet<(Origin, String)> = needs
        .iter()
        .filter(|(_, _, ty)| !ty)
        .map(|(o, n, _)| (o.clone(), n.clone()))
        .collect();
    needs.retain(|(o, n, ty)| !ty || !values.contains(&(o.clone(), n.clone())));
    (needs, early_body, late_body)
}

impl PartialOrd for Origin {
    fn partial_cmp(&self, other: &Self) -> Option<std::cmp::Ordering> {
        Some(self.cmp(other))
    }
}
impl Eq for Origin {}
impl Ord for Origin {
    fn cmp(&self, other: &Self) -> std::cmp::Ordering {
        self.path().cmp(other.path())
    }
}

impl Origin {
    pub fn path(&self) -> &str {
        match self {
            Origin::Local => "",
            Origin::Generated(p) | Origin::Path(p) => p,
        }
    }
}

/// Merges the `import` lines at the top of a generated file with the imports `extra` needs, so a
/// name is imported once. Lines keep their first-seen order; names keep theirs.
pub fn merge_imports(text: &str, extra: &[(Origin, String, bool)]) -> String {
    type Modules = Vec<(String, Vec<(String, bool)>)>;
    let mut modules: Modules = Vec::new();
    fn add(modules: &mut Modules, from: &str, name: &str, ty: bool) {
        let i = match modules.iter().position(|(m, _)| m == from) {
            Some(i) => i,
            None => {
                modules.push((from.to_string(), Vec::new()));
                modules.len() - 1
            }
        };
        let names = &mut modules[i].1;
        match names.iter_mut().find(|(n, _)| n == name) {
            Some(entry) => entry.1 &= ty,
            None => names.push((name.to_string(), ty)),
        }
    }
    let mut header = String::new();
    let mut rest = String::new();
    let mut in_header = true;
    for line in text.lines() {
        if in_header && line.starts_with("//") {
            let _ = writeln!(header, "{line}");
            continue;
        }
        if let Some(spec) = line.strip_prefix("import ") {
            let (all_types, spec) = match spec.strip_prefix("type ") {
                Some(s) => (true, s),
                None => (false, spec),
            };
            let (names, from) = spec.split_once(" from ").expect("one-line import");
            let from = from.trim_matches('\'');
            for n in names
                .trim_matches(|c| c == '{' || c == '}' || c == ' ')
                .split(',')
            {
                let n = n.trim();
                let (ty, n) = match n.strip_prefix("type ") {
                    Some(n) => (true, n),
                    None => (all_types, n),
                };
                add(&mut modules, from, n, ty);
            }
            continue;
        }
        in_header = false;
        let _ = writeln!(rest, "{line}");
    }
    for (origin, name, ty) in extra {
        // A name the file already imports from another module, such as a type the catalog
        // re-exports, keeps that import.
        let elsewhere = modules.iter().any(|(m, names)| {
            m != origin.path() && names.iter().any(|(n, t)| n == name && (*t || !ty))
        });
        if !elsewhere {
            add(&mut modules, origin.path(), name, *ty);
        }
    }
    let mut o = header;
    for (from, names) in &modules {
        if names.iter().all(|(_, t)| *t) {
            let list: Vec<&str> = names.iter().map(|(n, _)| n.as_str()).collect();
            let _ = writeln!(o, "import type {{ {} }} from '{from}'", list.join(", "));
        } else {
            let list: Vec<String> = names
                .iter()
                .map(|(n, t)| if *t { format!("type {n}") } else { n.clone() })
                .collect();
            let _ = writeln!(o, "import {{ {} }} from '{from}'", list.join(", "));
        }
    }
    o.push_str(&rest);
    o
}

#[cfg(test)]
mod tests {
    use crate::diag::Severity;

    fn compile(files: &[(&str, &str)]) -> crate::Compiled {
        crate::compile(
            files
                .iter()
                .map(|(n, t)| (n.to_string(), t.to_string()))
                .collect(),
        )
    }

    fn output<'a>(c: &'a crate::Compiled, name: &str) -> &'a str {
        let found = c.outputs.iter().find(|(n, _)| n == name);
        &found
            .unwrap_or_else(|| panic!("no {name}: {:?}", c.diagnostics))
            .1
    }

    fn errors(c: &crate::Compiled) -> Vec<&'static str> {
        c.diagnostics
            .iter()
            .filter(|d| d.severity == Severity::Error)
            .map(|d| d.code)
            .collect()
    }

    #[test]
    fn a_name_or_string_cannot_break_the_generated_module() {
        let c = compile(&[(
            "content/t.qm",
            "(def a.b 1)\n(type x? number)\n(id Bad! IDS)",
        )]);
        let names = errors(&c)
            .into_iter()
            .filter(|&code| code == "bad-name")
            .count();
        assert_eq!(names, 3, "{:?}", c.diagnostics);
        let c = compile(&[("content/t.qm", "(def note \"a\u{2028}bc'\\\\d\")")]);
        assert_eq!(errors(&c), Vec::<&str>::new());
        assert!(
            output(&c, "t.ts").contains("export const NOTE = 'a\\u{2028}bc\\'\\\\d'\n"),
            "{}",
            output(&c, "t.ts")
        );
    }

    #[test]
    fn a_mix_of_long_decimals_sums_exactly() {
        // Adding over the product of the denominators overflowed i128 here and reported a gap.
        let c = compile(&[(
            "content/t.qm",
            "(kinds :request (page read))\n\
             (mix m :page 99.9999999999999999999999999997% :read 0.0000000000000000000000000003%)",
        )]);
        assert!(!errors(&c).contains(&"mix-total"), "{:?}", c.diagnostics);
    }

    #[test]
    fn defs_emit_typescript_that_computes_what_was_written() {
        let c = compile(&[(
            "content/team.qm",
            r#"(type Role "string")
               (def BASE 0.1)
               (def ZONES :type const ["a" "b"])
               (def ROLES :type "Record<string, Role>" :doc "Who works here."
                 (:sre (:salary (* (+ BASE 2) 3) :gap (- 10 (- 4 1)) :tag "it's")
                  "on-call" (:salary -5 :zones [(... ZONES) "c"])))"#,
        )]);
        assert_eq!(errors(&c), Vec::<&str>::new());
        let ts = output(&c, "team.ts");
        assert!(
            ts.contains("import type { Role } from './types.ts'\n"),
            "{ts}"
        );
        assert!(
            ts.contains("export const ZONES = ['a', 'b'] as const\n"),
            "{ts}"
        );
        assert!(
            ts.contains("/** Who works here. */\nexport const ROLES: Record<string, Role> = {"),
            "{ts}"
        );
        assert!(ts.contains("salary: (BASE + 2) * 3"), "{ts}");
        assert!(ts.contains("gap: 10 - (4 - 1)"), "{ts}");
        assert!(ts.contains(r"tag: 'it\'s'"), "{ts}");
        assert!(
            ts.contains("'on-call': { salary: -5, zones: [...ZONES, 'c'] }"),
            "{ts}"
        );
    }

    #[test]
    fn a_def_in_a_typed_file_shares_its_imports() {
        let c = compile(&[
            ("content/kinds.qm", "(kinds :request (web) :backend (sql))"),
            (
                "content/eras.qm",
                r#"(def WEIGHTS :type "Record<RequestKind, number>" (:web 1))
                   (def FIRST (ref REQUEST_KINDS 0))"#,
            ),
        ]);
        assert_eq!(errors(&c), Vec::<&str>::new());
        let ts = output(&c, "eras.ts");
        assert!(
            ts.contains("type RequestKind") && ts.contains("from './kinds.ts'"),
            "{ts}"
        );
        assert!(ts.contains("REQUEST_KINDS"), "{ts}");
        assert!(
            ts.contains("export const FIRST = REQUEST_KINDS[0]\n"),
            "{ts}"
        );
    }

    #[test]
    fn contradictions_in_data_are_errors() {
        let c = compile(&[
            ("content/a.qm", "(def X 1) (def R (:a 1 :b 2 :a 3))"),
            (
                "content/b.qm",
                "(def X 2) (def Y (+ XX 1)) (def Z :type \"Hire\" 1) (def T 2ms)",
            ),
        ]);
        let mut codes = errors(&c);
        codes.sort();
        assert_eq!(
            codes,
            [
                "bad-value",
                "duplicate",
                "duplicate-key",
                "unknown-name",
                "unknown-type"
            ]
        );
        let unknown = c
            .diagnostics
            .iter()
            .find(|d| d.code == "unknown-name")
            .unwrap();
        assert_eq!(unknown.help.as_deref(), Some("did you mean `X`?"));
        assert!(c.outputs.is_empty());
    }

    #[test]
    fn a_table_turns_rows_into_a_keyed_record() {
        let c = compile(&[(
            "content/t.qm",
            "(table engines :key id\n  [id name]\n  [postgres \"PostgreSQL\"]\n  [mysql \"MySQL\"])\n",
        )]);
        assert_eq!(errors(&c), Vec::<&str>::new());
        let ts = output(&c, "t.ts");
        assert!(ts.contains("export const ENGINES = {"));
        assert!(ts.contains("postgres: {"));
        assert!(ts.contains("'PostgreSQL'"));
    }

    #[test]
    fn a_records_form_copies_keys_and_defaults_and_ids() {
        let c = compile(&[(
            "content/t.qm",
            r#"(def DEFAULTS (:v 0 :w false))
               (records things
                 :key id
                 :ids THING_IDS
                 :id-type ThingId
                 :defaults DEFAULTS
                 (alpha :name "Alpha" :v 1)
                 (beta :name "Beta"))
            "#,
        )]);
        assert_eq!(errors(&c), Vec::<&str>::new());
        let ts = output(&c, "t.ts");
        assert!(
            ts.contains("export const THING_IDS = ['alpha', 'beta'] as const"),
            "{ts}"
        );
        assert!(
            ts.contains("export const ThingId = Schema.Literals(THING_IDS)"),
            "{ts}"
        );
        assert!(
            ts.contains("alpha: { id: 'alpha', ...DEFAULTS, name: 'Alpha', v: 1 }"),
            "{ts}"
        );
        assert!(
            ts.contains("beta: { id: 'beta', ...DEFAULTS, name: 'Beta' }"),
            "{ts}"
        );
    }

    #[test]
    fn a_table_can_own_its_id_array_and_schema() {
        let c = compile(&[(
            "content/t.qm",
            "(table engines
  :key id
  :ids ENGINE_IDS
  :id-type EngineId
  [id name]
  [postgres \"PostgreSQL\"]
  [mysql \"MySQL\"])\n",
        )]);
        assert_eq!(errors(&c), Vec::<&str>::new());
        let ts = output(&c, "t.ts");
        assert!(
            ts.contains("export const ENGINE_IDS = ['postgres', 'mysql'] as const"),
            "{ts}"
        );
        assert!(
            ts.contains("export const EngineId = Schema.Literals(ENGINE_IDS)"),
            "{ts}"
        );
        assert!(ts.contains("export const ENGINES = {"), "{ts}");
    }

    #[test]
    fn export_rust_comes_from_the_declaration_not_a_list() {
        let c = compile(&[(
            "content/t.qm",
            "(table things :key id :ids THING_IDS :export-rust [id name] [a \"A\"])\n             (def summary :export-rust (:x 1))\n             (def other (:x 2))\n",
        )]);
        assert_eq!(errors(&c), Vec::<&str>::new());
        let rust = c.solver.as_deref().expect("a Solver catalog");
        assert!(
            rust.contains("pub mod thing {\n    pub const A: usize = 0;\n}"),
            "{rust}"
        );
        assert!(
            rust.contains("pub static SUMMARY_X: [f64; 1] = [1.0];"),
            "{rust}"
        );
        assert!(!rust.contains("OTHER_X"), "{rust}");
    }

    #[test]
    fn a_text_prints_catalog_values_into_a_plain_string() {
        let c = compile(&[(
            "content/t.qm",
            r#"(def wait-ms 1_500)
               (def share 0.07)
               (def speed 2.5)
               (records kinds :array :key id (page :apdex 400) (read :apdex 200))
               (def doc :type const
                 (text "T is {kinds.read.apdex} ms, {wait-ms} ms, {share %}, {speed x}, {{kept}}."))"#,
        )]);
        assert_eq!(errors(&c), Vec::<&str>::new());
        let ts = output(&c, "t.ts");
        assert!(
            ts.contains("export const DOC = 'T is 200 ms, 1,500 ms, 7%, 2.5×, {kept}.' as const\n"),
            "{ts}"
        );
    }

    #[test]
    fn a_text_refuses_a_hole_it_cannot_print() {
        let codes = |text: &str| {
            errors(&compile(&[(
                "content/t.qm",
                &format!("(def costs (:page 4 :tags [\"a\"]))\n(def doc (text \"{text}\"))\n"),
            )]))
        };
        assert_eq!(codes("{costs.page}"), Vec::<&str>::new());
        assert_eq!(codes("{cost.page}"), ["unknown-name"]);
        assert_eq!(codes("{costs.read}"), ["bad-hole"]);
        assert_eq!(codes("{costs.tags}"), ["bad-hole"]);
        assert_eq!(codes("{costs.page ms}"), ["bad-value"]);
        assert_eq!(codes("{costs.page"), ["bad-value"]);
        assert_eq!(codes("no holes"), ["bad-value"]);
    }

    #[test]
    fn a_table_refuses_a_short_row_and_a_repeated_key() {
        let short = compile(&[(
            "content/t.qm",
            "(table engines :key id [id name] [postgres])\n",
        )]);
        assert_eq!(errors(&short), ["bad-value"]);
        let dash = compile(&[(
            "content/t.qm",
            "(table engines :key id [id name] [- \"PostgreSQL\"])\n",
        )]);
        assert_eq!(errors(&dash), ["bad-value"]);
        let twice = compile(&[(
            "content/t.qm",
            "(table engines :key id [id name] [postgres \"PostgreSQL\"] [postgres \"PostgreSQL\"])\n",
        )]);
        assert_eq!(errors(&twice), ["bad-value"]);
    }

    #[test]
    fn a_dash_leaves_a_column_out_of_one_record() {
        let c = compile(&[(
            "content/t.qm",
            "(table engines :key id\n  [id name cache]\n  [postgres \"PostgreSQL\" -]\n  [mysql \"MySQL\" 64])\n",
        )]);
        assert_eq!(errors(&c), Vec::<&str>::new());
        let ts = output(&c, "t.ts");
        assert!(ts.contains("postgres: { name: 'PostgreSQL' }"), "{ts}");
        assert!(ts.contains("mysql: { name: 'MySQL', cache: 64 }"), "{ts}");
    }

    #[test]
    fn a_constants_group_names_each_export_from_one_prefix() {
        let c = compile(&[(
            "content/t.qm",
            "(constants SCALE :type const\n  (targets [1 2])\n  (in :type \"number\" 0.6))\n(def USE SCALE_IN)\n",
        )]);
        assert_eq!(errors(&c), Vec::<&str>::new());
        let ts = output(&c, "t.ts");
        assert!(
            ts.contains("export const SCALE_TARGETS = [1, 2] as const"),
            "{ts}"
        );
        assert!(ts.contains("export const SCALE_IN: number = 0.6"), "{ts}");
        assert!(!ts.contains("SCALE_IN: number = 0.6 as const"), "{ts}");
        assert!(ts.contains("export const USE = SCALE_IN"), "{ts}");
        let base = compile(&[(
            "content/t.qm",
            "(constants regions (regions :type const [\"na\" \"eu\"]) (from-stage 5))\n",
        )]);
        assert_eq!(errors(&base), Vec::<&str>::new());
        let ts = output(&base, "t.ts");
        assert!(
            ts.contains("export const REGIONS = ['na', 'eu'] as const"),
            "{ts}"
        );
        assert!(ts.contains("export const REGIONS_FROM_STAGE = 5"), "{ts}");
    }

    #[test]
    fn a_module_emits_a_local_value_before_the_constant_that_reads_it() {
        let c = compile(&[("content/t.qm", "(def LATE (+ EARLY 1))\n(def EARLY 1)\n")]);
        assert_eq!(errors(&c), Vec::<&str>::new());
        let ts = output(&c, "t.ts");
        let early = ts.find("export const EARLY = 1").unwrap();
        let late = ts.find("export const LATE = EARLY + 1").unwrap();
        assert!(early < late, "{ts}");
    }

    #[test]
    fn a_type_expression_and_a_named_type_reach_the_annotation() {
        let c = compile(&[(
            "content/t.qm",
            "(type Ids (array string))\n(type Counts (record string number))\n(def A :type Ids [\"x\"])\n(def B :type (array number) [1])\n(def C :satisfies (partial Counts) (:x 1))\n",
        )]);
        assert_eq!(errors(&c), Vec::<&str>::new());
        let ts = output(&c, "t.ts");
        assert!(
            ts.contains("import type { Ids, Counts } from './types.ts'"),
            "{ts}"
        );
        assert!(ts.contains("export const A: Ids = ['x']"), "{ts}");
        assert!(
            ts.contains("export const B: ReadonlyArray<number> = [1]"),
            "{ts}"
        );
        assert!(
            ts.contains("export const C = { x: 1 } satisfies Partial<Counts>"),
            "{ts}"
        );
        let types = output(&c, "types.ts");
        assert!(
            types.contains("export type Ids = ReadonlyArray<string>"),
            "{types}"
        );
        assert!(
            types.contains("export type Counts = Record<string, number>"),
            "{types}"
        );
    }

    #[test]
    fn an_id_generates_an_effect_schema() {
        let c = compile(&[(
            "content/t.qm",
            "(def IDS :type const [\"a\" \"b\"])\n(id TestId IDS)\n",
        )]);
        assert_eq!(errors(&c), Vec::<&str>::new());
        let ids = output(&c, "ids.ts");
        assert!(ids.contains("import { Schema } from 'effect'"), "{ids}");
        assert!(ids.contains("import { IDS } from './t.ts'"), "{ids}");
        assert!(
            ids.contains("export const TestId = Schema.Literals(IDS)"),
            "{ids}"
        );
        assert!(
            ids.contains("export type TestId = typeof TestId.Type"),
            "{ids}"
        );
    }

    #[test]
    fn an_era_value_becomes_its_index_and_an_unknown_era_is_an_error() {
        let era = "(kinds :request (page) :backend (q-read))\n(era garage :name \"Garage\" :slo 99% :incident-every none :max-severity 1 :market 100 :raise-at 50 :grant 10 :dilution 10% :growth 1% :apdex-target 90% :cost-index 1 :salary-index 1 :mix (:page 100%) :question \"q\" :arrivals \"a\")\n";
        let c = compile(&[("content/t.qm", &format!("{era}(def X (era garage))"))]);
        assert_eq!(errors(&c), Vec::<&str>::new());
        assert!(
            output(&c, "t.ts").contains("export const X = 0"),
            "{}",
            output(&c, "t.ts")
        );
        let bad = compile(&[("content/t.qm", &format!("{era}(def X (era nowhere))"))]);
        assert_eq!(errors(&bad), ["unknown-era"]);
    }

    #[test]
    fn the_typed_exports_table_matches_the_typed_emitters() {
        let dir = concat!(env!("CARGO_MANIFEST_DIR"), "/../simulation/content");
        let inputs: Vec<(String, String)> = crate::qm_files(std::path::Path::new(dir))
            .unwrap()
            .iter()
            .map(|path| {
                (
                    path.display().to_string(),
                    std::fs::read_to_string(path).unwrap(),
                )
            })
            .collect();
        let c = crate::compile(inputs);
        assert_eq!(errors(&c), Vec::<&str>::new());
        let database = output(&c, "database.ts");
        assert!(database.contains("export const DB_ENGINES = {"));
        assert!(database.contains("export const SHARD_COUNTS = [1, 2, 4, 8] as const"));
        let incidents = output(&c, "incidents.ts");
        assert!(incidents.contains("export const PREMIERE_SURGE = 4"));
        assert!(database.contains(
            "export const SHARD_KEY_VALUES = ['hash', 'range', 'tenant', 'region'] as const"
        ));
        assert!(database.contains("export const ShardKey = Schema.Literals(SHARD_KEY_VALUES)"));
        assert!(database.contains("export const Shards = Schema.Literals(SHARD_COUNTS)"));
        assert!(database
            .contains("  shards: Shards.pipe(Schema.withDecodingDefaultKey(Effect.succeed(1))),"));
        let rule = output(&c, "database.rule.ts");
        assert!(rule.contains("export const setShards = fieldSetter("));
        assert!(rule.contains("    locked: 'database.shards',"));
        assert!(rule.contains("export const setTopology = fieldSetter("));
        assert!(rule.contains("    scope: 'all-of-type',"));
        let defs: std::collections::BTreeSet<String> = c
            .outputs
            .iter()
            .flat_map(|(_, t)| t.lines())
            .filter_map(|l| l.strip_prefix("export const "))
            .filter_map(|l| l.split([' ', ':']).next())
            .map(str::to_string)
            .collect();
        for (module, names) in super::TYPED_EXPORTS {
            let text = output(&c, &format!("{module}.ts"));
            let mut exported: Vec<&str> = text
                .lines()
                .filter_map(|l| {
                    let rest = l.strip_prefix("export ")?;
                    let rest = ["const ", "type ", "function ", "interface "]
                        .iter()
                        .find_map(|p| rest.strip_prefix(p))?;
                    rest.split([' ', ':', '<', '(', '=']).next()
                })
                .collect();
            exported.sort();
            exported.dedup();
            // Defs merged into a typed file are not part of the typed emitter's exports.
            let mut typed: Vec<&str> = names.to_vec();
            typed.sort();
            exported.retain(|n| typed.contains(n) || !defs.contains(*n));
            assert_eq!(exported, typed, "{module}.ts");
        }
    }
}
