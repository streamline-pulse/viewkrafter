//! The pictures a template prints with `image(…)`. A template opens no file: the page is drawn
//! with a mark in the place of each, and the application, which knows who may read what, reads
//! them and puts them in with [`Drawn::fill`](super::Drawn::fill).

use std::cell::RefCell;
use std::hash::{BuildHasher, Hasher};

use serde_json::Value;

/// An address as any place of a page reads it: nothing in it ends the quotes around it.
fn address(given: &str, out: &mut String) {
    for c in given.chars() {
        match c {
            '"' => out.push_str("%22"),
            '\'' => out.push_str("%27"),
            '<' => out.push_str("%3C"),
            '>' => out.push_str("%3E"),
            c => out.push(c),
        }
    }
}

/// The pictures of a page, each once, and the mark that stands for them in it.
#[derive(Debug, Clone, PartialEq, Default)]
pub struct Pictures {
    mark: String,
    asked: RefCell<Vec<Value>>,
}

impl Pictures {
    /// The mark takes a number nobody can guess: no text of the data reads as one.
    pub(super) fn new(chance: Option<u64>) -> Self {
        let chance =
            chance.unwrap_or_else(|| std::hash::RandomState::new().build_hasher().finish());
        Self {
            mark: format!("viewkrafter-image:{chance:016x}:"),
            asked: RefCell::default(),
        }
    }

    /// The mark of the picture `value` names.
    pub(super) fn ask(&self, value: Value) -> String {
        let mut asked = self.asked.borrow_mut();
        let at = asked.iter().position(|v| *v == value).unwrap_or_else(|| {
            asked.push(value);
            asked.len() - 1
        });
        format!("{}{at};", self.mark)
    }

    /// What `image` was given, in the order the pictures are put in.
    pub fn asked(&self) -> Vec<Value> {
        self.asked.borrow().clone()
    }

    pub(super) fn put(&self, page: &str, with: &[String], most: usize) -> Result<String, String> {
        if self.asked.borrow().is_empty() {
            return Ok(page.to_string());
        }
        let mut out = String::with_capacity(page.len());
        let mut rest = page;
        while let Some(start) = rest.find(&self.mark) {
            let after = &rest[start + self.mark.len()..];
            let picture = after
                .split_once(';')
                .and_then(|(at, rest)| Some((with.get(at.parse::<usize>().ok()?)?, rest)));
            let Some((picture, after)) = picture else {
                return Err("a picture of the page was not given".into());
            };
            if out.len() + start + picture.len() + after.len() > most {
                return Err(format!(
                    "the page and its pictures would weigh more than {most} bytes"
                ));
            }
            out.push_str(&rest[..start]);
            address(picture, &mut out);
            rest = after;
        }
        out.push_str(rest);
        Ok(out)
    }
}
