//! The part of a template that looks most like what was looked for.

use std::collections::HashMap;

use super::tree::Element;
pub(super) use crate::names::{closest, distance};

/// The element of `root` that looks most like what `expr` asks for, as an expression.
pub fn nearest(root: &Element, expr: &str) -> Option<String> {
    let last = last_step(expr);
    let wanted_tag: String = last
        .trim_start_matches("descendant::")
        .chars()
        .take_while(|c| !matches!(c, '[' | '(' | ' '))
        .collect();
    let wanted_name = last.split(['\'', '"']).nth(1).unwrap_or_default();
    let mut counts = HashMap::<&str, usize>::new();
    let every = root.all();
    for el in &every {
        *counts.entry(&el.tag).or_default() += 1;
    }
    let limit = (2 * wanted_tag.len() + wanted_name.len()) / 2;
    let mut best: Option<(usize, String)> = None;
    for el in every.into_iter().skip(1).filter(|el| el.tag != "t") {
        let name = el.get("name").unwrap_or_default();
        let mut cost = 2 * distance(&el.tag, &wanted_tag);
        if !wanted_name.is_empty() {
            cost += distance(name, wanted_name);
        }
        let shown = if name.is_empty() {
            if counts[&*el.tag] > 1 && !wanted_name.is_empty() {
                continue;
            }
            format!("//{}", el.tag)
        } else {
            format!("//{}[@name='{name}']", el.tag)
        };
        if cost <= limit && best.as_ref().is_none_or(|(c, _)| cost < *c) {
            best = Some((cost, shown));
        }
    }
    best.map(|(_, shown)| shown).filter(|s| s != expr)
}

fn last_step(expr: &str) -> &str {
    let mut depth = 0;
    let mut quote = None;
    let mut from = 0;
    for (i, c) in expr.char_indices() {
        match (quote, c) {
            (Some(q), _) if c == q => quote = None,
            (Some(_), _) => {}
            (None, '\'' | '"') => quote = Some(c),
            (None, '[' | '(') => depth += 1,
            (None, ']' | ')') => depth -= 1,
            (None, '/') if depth == 0 => from = i + 1,
            _ => {}
        }
    }
    &expr[from..]
}
