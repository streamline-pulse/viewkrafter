//! The templates a program writes itself, in TypeScript or JavaScript:
//!
//! ```ts
//! class Basket extends Component {
//!   static xml = `<t t-name="shop.Basket">…</t>`
//! }
//! addTemplates('shop', `<t t-name="shop.Row">…</t>`)
//! ```

/// Each one, with the owner it is given to. Every other character is a blank, so that a line and a
/// column are those of the program. A text made of others, with `${…}`, is not known before it
/// runs: it is left out.
pub fn templates(program: &str) -> Vec<(Option<String>, String)> {
    let mut out = vec![];
    let mut from = 0;
    while let Some(found) = program[from..].find('`') {
        let open = from + found + 1;
        from = open;
        let Some(owner) = given_to(program[..open - 1].trim_end()) else {
            continue;
        };
        let Some(end) = closing(&program[open..]).map(|end| open + end) else {
            break;
        };
        from = end + 1;
        let text = &program[open..end];
        if text.contains("${") || !text.contains('<') {
            continue;
        }
        let blank = |c: char| if c == '\n' { '\n' } else { ' ' };
        let before = program[..open].chars().map(blank);
        out.push((owner, before.chain(plain(text)).collect()));
    }
    out
}

/// Whether what stands before a text makes it templates, and the owner it names.
fn given_to(before: &str) -> Option<Option<String>> {
    if let Some(before) = before.strip_suffix('=') {
        let before = before.trim_end();
        let before = before.strip_suffix("xml")?;
        let whole =
            !before.ends_with(|c: char| c.is_alphanumeric() || matches!(c, '_' | '$' | '.'));
        return whole.then_some(None);
    }
    let before = before.strip_suffix(',')?.trim_end();
    let quote = before.chars().last().filter(|c| matches!(c, '"' | '\''))?;
    let before = &before[..before.len() - 1];
    let start = before.rfind(quote)?;
    let call = before[..start].trim_end().strip_suffix('(')?;
    let owner = before[start + 1..].to_string();
    call.trim_end()
        .ends_with("addTemplates")
        .then_some(Some(owner))
}

/// Where a text between backquotes ends.
fn closing(text: &str) -> Option<usize> {
    let mut escaped = false;
    text.char_indices().find_map(|(at, c)| {
        let ends = c == '`' && !escaped;
        escaped = c == '\\' && !escaped;
        ends.then_some(at)
    })
}

/// The text as the program reads it: a backslash only protects what follows.
fn plain(text: &str) -> impl Iterator<Item = char> + '_ {
    let mut escaped = false;
    text.chars().filter(move |c| {
        escaped = *c == '\\' && !escaped;
        !escaped
    })
}

#[cfg(test)]
mod tests {
    use super::templates;

    #[test]
    fn a_program_holds_templates_at_their_own_place() {
        let program = "class A {\n  static override xml = `\n  <t t-name=\"shop.A\"/>`\n}\nconst other = `<p/>`\naddTemplates('gifts', `<t t-name=\"gifts.B\" t-esc=\"\\`x\\`\"/>`)\nconst made = { xml: `<p/>` }\nstatic xml = `<t t-name=\"${name}\"/>`";
        let found = templates(program);
        let names: Vec<_> = found.iter().map(|(owner, _)| owner.as_deref()).collect();
        assert_eq!(names, [None, Some("gifts")]);
        assert_eq!(
            found[0].1,
            "         \n                         \n  <t t-name=\"shop.A\"/>"
        );
        let last = found[1].1.lines().last().unwrap();
        assert_eq!(last.find('<'), "addTemplates('gifts', `".len().into());
        assert!(last.ends_with("t-esc=\"`x`\"/>"), "{last}");
        assert_eq!(found[1].1.lines().count(), 6);
    }
}
