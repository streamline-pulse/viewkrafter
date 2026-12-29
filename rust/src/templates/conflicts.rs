//! Two owners on the same part of a screen. Changes apply in the order the owners come: the later
//! one has the last word, unless what it looks for is gone.

use std::collections::BTreeSet;

use serde::Serialize;

use super::store::{changed_by, Reason, Run, Store, Touch, Unit};
use super::{Code, Settings};

#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum Kind {
    /// `winner` takes away, or moves, what `loser` looks for: the changes of `loser` are left out.
    Removed,
    /// With what `winner` took away, the changes of `loser` would leave nothing of a protected
    /// element: they are left out.
    Protected,
    /// `winner` takes away something `loser` had made.
    Undone,
    /// Both take the place of the same element, or write the same attribute.
    SameTarget,
    /// `loser` changes what `winner` brings: without it, it does not apply.
    Needs,
}

impl Kind {
    /// Whether the changes of the loser are left out.
    pub fn is_lost(self) -> bool {
        matches!(self, Self::Removed | Self::Protected)
    }
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct Conflict {
    pub kind: Kind,
    pub template: String,
    pub winner: String,
    pub loser: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub expr: Option<String>,
}

fn only(owners: &[&str]) -> Option<BTreeSet<String>> {
    Some(owners.iter().map(|o| o.to_string()).collect())
}

/// Whether what `owner` changes of `template` is left out, with only `owners` in place.
fn fails(store: &Store, settings: &Settings, owners: &[&str], owner: &str, template: &str) -> bool {
    let mut run = Run::new(store, settings, only(owners), BTreeSet::new());
    run.template(template).is_err()
        || run
            .aside
            .contains_key(&(owner.to_string(), template.to_string()))
}

/// The owner that makes the changes of another fail; `None` when they fail alone.
pub fn blame(store: &Store, settings: &Settings, unit: &Unit, reason: &Reason) -> Option<Conflict> {
    let (owner, template) = unit;
    if !matches!(
        reason.code,
        Code::NoMatch | Code::Protected | Code::BadChange
    ) {
        return None;
    }
    let mut with = vec![owner.as_str()];
    let mut failed = fails(store, settings, &with, owner, template);
    let mut winner = None;
    for other in store.arrivals.iter().filter(|o| *o != owner) {
        with.push(other);
        let now = fails(store, settings, &with, owner, template);
        if now && !failed {
            winner = Some(other);
        }
        failed = now;
    }
    Some(Conflict {
        kind: match reason.code {
            Code::Protected => Kind::Protected,
            _ => Kind::Removed,
        },
        template: template.clone(),
        winner: winner?.clone(),
        loser: owner.clone(),
        expr: reason.expr.clone(),
    })
}

/// What two owners whose changes both apply do to each other in `template`; `first` applies first.
pub fn between(
    store: &Store,
    settings: &Settings,
    first: &str,
    second: &str,
    template: &str,
) -> Option<Conflict> {
    let found = |kind, winner: &str, loser: &str, expr: Option<String>| {
        Some(Conflict {
            kind,
            template: template.to_string(),
            winner: winner.to_string(),
            loser: loser.to_string(),
            expr,
        })
    };
    let mut run = Run::new(store, settings, only(&[first, second]), BTreeSet::new());
    let base = run.pristine(template, &mut BTreeSet::new()).ok()?;
    let changers = run.changers(template);
    let of = |owner: &str| changers.iter().find(|(o, _)| o == owner).map(|(_, l)| l);
    let (after_first, by_first) = changed_by(first, template, &base, of(first)?).ok()?;
    let (after_both, by_second) = changed_by(second, template, &after_first, of(second)?).ok()?;

    // What the first made and the second takes away.
    let ids = |el: &super::tree::Element| -> BTreeSet<usize> {
        el.all().into_iter().map(|e| e.id).collect()
    };
    let (shipped, had, has) = (ids(&base), ids(&after_first), ids(&after_both));
    let made = |id: &usize| !shipped.contains(id) || by_first.iter().any(|t| t.id == *id);
    if had.iter().any(|id| made(id) && !has.contains(id)) {
        let expr = by_second
            .iter()
            .find(|t| !has.contains(&t.id))
            .or(by_second.first())
            .map(|t| t.expr.clone());
        return found(Kind::Undone, second, first, expr);
    }
    let against = |t: &&Touch| {
        by_first
            .iter()
            .any(|f| f.id == t.id && f.what.against(&t.what))
    };
    if let Some(touch) = by_second.iter().find(against) {
        return found(Kind::SameTarget, second, first, Some(touch.expr.clone()));
    }
    if let Err(reason) = changed_by(second, template, &base, of(second)?) {
        return found(Kind::Needs, first, second, reason.expr);
    }
    None
}
