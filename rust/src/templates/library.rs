//! The components templates draw: what each takes, tells and holds.

use std::collections::BTreeMap;

use serde::Deserialize;
use serde_json::Value;

/// What is known of a component; what is `None` is not checked.
#[derive(Debug, Clone, Default, PartialEq, Eq)]
pub struct Component {
    /// The template it draws.
    pub template: Option<String>,
    /// Its props as a template writes them: `page-size`.
    pub props: Option<Vec<String>>,
    pub events: Option<Vec<String>>,
    pub slots: Option<Vec<String>>,
}

/// Components by tag.
pub type Components = BTreeMap<String, Component>;

#[derive(Deserialize)]
struct Written {
    components: BTreeMap<String, Value>,
}

/// Reads the components of a JSON such as `@streamline-pulse/viewkrafter-kit/reference.json`:
/// `{ "components": { "shop-row": { "template": "shop.Row", "props": ["item"] } } }`. `props`,
/// `events` and `slots` are lists of names, or records whose keys are the names.
pub fn components(json: &str) -> Result<Components, String> {
    let written: Written = serde_json::from_str(json).map_err(|e| e.to_string())?;
    read(&written.components)
}

pub(crate) fn read(written: &BTreeMap<String, Value>) -> Result<Components, String> {
    let names = |tag: &str, of: &Value, key: &str| match &of[key] {
        Value::Null => Ok(None),
        Value::Object(record) => Ok(Some(record.keys().cloned().collect())),
        Value::Array(list) => list
            .iter()
            .map(|v| v.as_str().map(str::to_string))
            .collect::<Option<Vec<_>>>()
            .map(Some)
            .ok_or_else(|| format!("{key} of {tag} holds something else than names")),
        _ => Err(format!("{key} of {tag} is a list of names or a record")),
    };
    written
        .iter()
        .map(|(tag, of)| {
            if !of.is_object() {
                return Err(format!("{tag} is a record"));
            }
            if !tag.contains('-') {
                return Err(format!("{tag} is no tag of a component: it has no dash"));
            }
            let component = Component {
                template: of["template"].as_str().map(str::to_string),
                props: names(tag, of, "props")?,
                events: names(tag, of, "events")?,
                slots: names(tag, of, "slots")?,
            };
            Ok((tag.clone(), component))
        })
        .collect()
}

/// A library of components, as a script writes it: `kit.json`, `pages.json`.
#[derive(Deserialize)]
struct Library {
    templates: BTreeMap<String, String>,
    components: BTreeMap<String, Value>,
    /// The elements of `viewkrafter-wc`: they keep their name whatever the prefix is.
    #[serde(default)]
    views: BTreeMap<String, Value>,
}

/// Components, and their templates.
pub(crate) type Shipped = (Components, Vec<String>);

/// The components of `viewkrafter-kit` and their templates, under `prefix`.
pub(crate) fn kit(prefix: &str) -> Shipped {
    library(include_str!("kit.json"), prefix)
}

/// The components of `viewkrafter-pages`, the views templates may write, and their templates.
pub(crate) fn pages(prefix: &str) -> Shipped {
    library(include_str!("pages.json"), prefix)
}

fn library(json: &str, prefix: &str) -> Shipped {
    const WRITTEN: &str = "a library is written by a script";
    let library: Library = serde_json::from_str(json).expect(WRITTEN);
    let views: Vec<&str> = library.views.keys().map(String::as_str).collect();
    let own = |source: &str| with_prefix(source, prefix, &views);
    let components = read(&library.components).expect(WRITTEN).into_iter();
    let mut known: Components = components.map(|(tag, c)| (own(&tag), c)).collect();
    known.extend(read(&library.views).expect(WRITTEN));
    let templates = library.templates.values().map(|xml| own(xml)).collect();
    (known, templates)
}

/// A source written with `vk-`, under another prefix, the names `kept` left as they are; as
/// `withPrefix` does.
fn with_prefix(source: &str, prefix: &str, kept: &[&str]) -> String {
    if prefix == "vk" {
        return source.to_string();
    }
    let in_name = |c: char| c.is_ascii_alphanumeric() || matches!(c, '_' | '-');
    let mut out = String::with_capacity(source.len());
    let mut from = 0;
    for (at, _) in source.match_indices("vk-") {
        let before = &source[..at];
        let starts = !before.ends_with(in_name)
            || before
                .strip_suffix("--")
                .is_some_and(|b| !b.ends_with(in_name));
        let next = source[at + 3..].chars().next();
        let end = source[at..].find(|c| !in_name(c));
        let name = &source[at..end.map_or(source.len(), |end| at + end)];
        if starts
            && !kept.contains(&name)
            && next.is_some_and(|c| c.is_ascii_lowercase() || matches!(c, '\'' | '"'))
        {
            out.push_str(&source[from..at]);
            out.push_str(prefix);
            from = at + 2;
        }
    }
    out.push_str(&source[from..]);
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_prefix_goes_where_a_name_starts() {
        let source = "<vk-list/><vk-list-page/><vk-card class=\"vk-card a-vk-b\" style=\"var(--vk-gap) x--vk-y\"/> [class^='vk-'] vk-1";
        assert_eq!(
            with_prefix(source, "pu", &["vk-list"]),
            "<vk-list/><pu-list-page/><pu-card class=\"pu-card a-vk-b\" style=\"var(--pu-gap) x--vk-y\"/> [class^='pu-'] vk-1"
        );
    }

    #[test]
    fn names_come_as_a_list_or_as_a_record() {
        let read = components(
            r#"{"components": {"a-b": {"props": ["x"], "slots": {"y": {}}, "template": "a.B"}}}"#,
        )
        .unwrap();
        let b = &read["a-b"];
        assert_eq!(b.props, Some(vec!["x".into()]));
        assert_eq!(b.slots, Some(vec!["y".into()]));
        assert_eq!((b.template.as_deref(), &b.events), (Some("a.B"), &None));
        assert!(components(r#"{"components": {"a-b": {"props": 1}}}"#).is_err());
        assert!(components(r#"{"components": {"row": {}}}"#).is_err());
    }
}
