//! The engine of documents, for a browser. It is the crate `viewkrafter` and nothing else: what a
//! preview shows is what a server draws.
//!
//! A question goes in as JSON, its answer comes out as JSON: `packages/documents` is the other side.
//! With the feature `project`, it also runs the command `viewkrafter`, for `packages/tools`.

use std::cell::RefCell;
use std::collections::{BTreeMap, BTreeSet};

use serde::Deserialize;
use serde_json::{json, Value};
use time::format_description::well_known::Rfc3339;
use viewkrafter::documents::{Failure, Language, Library, Options};
use viewkrafter::templates::{Finding, Source, Unreadable};

#[derive(Deserialize)]
#[serde(tag = "ask", rename_all = "snake_case")]
// One question is held at a time.
#[allow(clippy::large_enum_variant)]
enum Question {
    Open {
        #[serde(default)]
        rights: Option<BTreeMap<String, BTreeSet<String>>>,
        #[serde(default)]
        owners: Vec<String>,
        #[serde(default)]
        files: Vec<File>,
        #[serde(default)]
        versions: Vec<Version>,
    },
    Close {
        library: usize,
    },
    Draw {
        library: usize,
        name: String,
        #[serde(default)]
        data: Value,
        options: Asked,
    },
    Check {
        library: usize,
    },
    Names {
        library: usize,
    },
    Variables {
        library: usize,
        name: String,
    },
    Pictures {
        library: usize,
        name: String,
    },
    Composed {
        library: usize,
        name: String,
    },
    /// Reads a template, makes changes to it, and tells what it has become.
    Edit {
        xml: String,
        #[serde(default)]
        page: bool,
        #[serde(default)]
        edits: Vec<Edit>,
    },
    /// Runs `viewkrafter` with these arguments, on the files given.
    #[cfg(feature = "project")]
    Command {
        args: Vec<String>,
        files: BTreeMap<String, String>,
        folders: BTreeMap<String, Vec<String>>,
        absent: Vec<String>,
    },
}

#[derive(Deserialize)]
struct File {
    owner: String,
    file: String,
    xml: String,
}

#[derive(Deserialize)]
struct Version {
    by: String,
    #[serde(default)]
    rank: u8,
    name: String,
    xml: String,
}

#[derive(Deserialize)]
struct Asked {
    /// The moment, as JavaScript writes one, with the offset of the clocks it is read by.
    now: String,
    /// Two numbers of 32 bits nobody can guess.
    chance: [u32; 2],
    locale: Option<String>,
    language: Option<Language>,
    strict: Option<bool>,
    currency: Option<String>,
    /// The addresses of the pictures, by the JSON of what `image` was given.
    #[serde(default)]
    pictures: BTreeMap<String, String>,
}

#[derive(Deserialize)]
#[serde(tag = "do", rename_all = "snake_case")]
enum Edit {
    SetAttribute {
        at: Vec<usize>,
        name: String,
        value: Option<String>,
    },
    SetText {
        at: Vec<usize>,
        text: String,
    },
    Insert {
        into: Vec<usize>,
        before: usize,
        xml: String,
    },
    Replace {
        at: Vec<usize>,
        xml: String,
    },
    Remove {
        at: Vec<usize>,
    },
    Move {
        from: Vec<usize>,
        into: Vec<usize>,
        before: usize,
    },
}

/// Why there is no answer, as [`Failure`] is written.
struct No(Value);

impl From<String> for No {
    fn from(message: String) -> Self {
        Self(json!({ "message": message }))
    }
}

impl From<Failure> for No {
    fn from(failure: Failure) -> Self {
        Self(json!(failure))
    }
}

impl From<Box<Finding>> for No {
    fn from(why: Box<Finding>) -> Self {
        Self(json!(why))
    }
}

impl From<Unreadable> for No {
    fn from(why: Unreadable) -> Self {
        Self(json!(why))
    }
}

thread_local! {
    static LIBRARIES: RefCell<Vec<Option<Library>>> = const { RefCell::new(vec![]) };
}

fn within<T>(library: usize, ask: impl FnOnce(&Library) -> Result<T, No>) -> Result<T, No> {
    LIBRARIES.with_borrow(|all| match all.get(library).and_then(Option::as_ref) {
        Some(library) => ask(library),
        None => Err("this library is closed".to_string().into()),
    })
}

fn edit(source: &mut Source, edit: Edit) -> Result<(), Unreadable> {
    match edit {
        Edit::SetAttribute { at, name, value } => {
            source.set_attribute(&at, &name, value.as_deref())
        }
        Edit::SetText { at, text } => source.set_text(&at, &text),
        Edit::Insert { into, before, xml } => source.insert(&into, before, &xml),
        Edit::Replace { at, xml } => source.replace(&at, &xml),
        Edit::Remove { at } => source.remove(&at),
        Edit::Move { from, into, before } => source.move_to(&from, &into, before),
    }
}

fn draw(library: &Library, name: &str, data: &Value, asked: Asked) -> Result<Value, No> {
    let now = time::OffsetDateTime::parse(&asked.now, &Rfc3339);
    let now = now.map_err(|_| format!("{} is no moment", asked.now))?;
    let mut options = Options::at(now);
    options.chance = Some(u64::from(asked.chance[0]) << 32 | u64::from(asked.chance[1]));
    options.language = asked.language;
    options.strict = asked.strict;
    options.currency = asked.currency.unwrap_or_default();
    if let Some(locale) = asked.locale {
        options.locale = locale;
    }
    let mut drawn = library.draw(name, data, &options)?;
    let wanted = drawn.pictures.asked();
    let address = |picture: &Value| asked.pictures.get(&picture.to_string()).cloned();
    let pictures: Vec<String> = wanted
        .iter()
        .map(|p| address(p).unwrap_or_default())
        .collect();
    drawn.fill(&pictures)?;
    let without = wanted.iter().filter(|p| address(p).is_none());
    let without = without.map(|p| json!({ "key": p.to_string(), "value": p }));
    let (width, height) = drawn.page.millimetres();
    Ok(json!({
        "html": drawn.html,
        "filename": drawn.filename,
        "page": { "size": drawn.page.size, "margin": drawn.page.margin, "foot": drawn.page.foot, "width": width, "height": height },
        "set_aside": drawn.set_aside,
        "used": drawn.used,
        "pictures": without.collect::<Vec<_>>(),
    }))
}

fn answer(question: Question) -> Result<Value, No> {
    Ok(match question {
        Question::Open {
            rights,
            owners,
            files,
            versions,
        } => {
            let mut library = match rights {
                Some(rights) => Library::with_rights(rights),
                None => Library::new(),
            };
            for owner in &owners {
                library.owner(owner);
            }
            for File { owner, file, xml } in &files {
                library.add(owner, file, xml);
            }
            for Version {
                by,
                rank,
                name,
                xml,
            } in &versions
            {
                library.add_version(by, *rank, name, xml)?;
            }
            LIBRARIES.with_borrow_mut(|all| {
                let free = all.iter().position(Option::is_none).unwrap_or(all.len());
                if free == all.len() {
                    all.push(None);
                }
                all[free] = Some(library);
                json!(free)
            })
        }
        Question::Close { library } => LIBRARIES.with_borrow_mut(|all| {
            if let Some(place) = all.get_mut(library) {
                *place = None;
            }
            Value::Null
        }),
        Question::Draw {
            library,
            name,
            data,
            options,
        } => within(library, |l| draw(l, &name, &data, options))?,
        Question::Check { library } => within(library, |l| Ok(json!(l.check())))?,
        Question::Names { library } => within(library, |l| Ok(json!(l.names())))?,
        Question::Variables { library, name } => {
            within(library, |l| Ok(json!(l.variables(&name)?)))?
        }
        Question::Pictures { library, name } => within(library, |l| Ok(json!(l.pictures(&name)?)))?,
        Question::Composed { library, name } => within(library, |l| {
            let (xml, set_aside) = l.composed(&name)?;
            Ok(json!({ "xml": xml, "set_aside": set_aside }))
        })?,
        Question::Edit { xml, page, edits } => {
            let mut source = match page {
                true => Source::page(&xml)?,
                false => Source::document(&xml)?,
            };
            for one in edits {
                edit(&mut source, one)?;
            }
            json!({ "xml": source.xml(), "tree": source.tree() })
        }
        #[cfg(feature = "project")]
        Question::Command {
            args,
            files,
            folders,
            absent,
        } => {
            let disk = viewkrafter::project::Given::new(files, folders, absent);
            let said = viewkrafter::project::run(&disk, args);
            // What it says counts once nothing is wanted.
            json!({ "said": said, "wanted": disk.wanted() })
        }
    })
}

fn told(question: &[u8]) -> Vec<u8> {
    let said = serde_json::from_slice(question).map_err(|e| No::from(e.to_string()));
    let said = match said.and_then(answer) {
        Ok(value) => json!({ "value": value }),
        Err(No(why)) => json!({ "error": why }),
    };
    said.to_string().into_bytes()
}

/// Room for a question of `len` bytes.
#[no_mangle]
pub extern "C" fn room(len: usize) -> *mut u8 {
    Box::into_raw(vec![0u8; len].into_boxed_slice()).cast()
}

/// Answers the question written in the `len` bytes at `at`, and gives back their room. What it
/// returns is where the answer is: its length on four bytes, then as many bytes.
///
/// # Safety
///
/// `at` was given by [`room`] for `len` bytes, and is used no more.
#[no_mangle]
pub unsafe extern "C" fn ask(at: *mut u8, len: usize) -> *mut u8 {
    let question = unsafe { Box::from_raw(std::ptr::slice_from_raw_parts_mut(at, len)) };
    let said = told(&question);
    let mut out = (said.len() as u32).to_le_bytes().to_vec();
    out.extend(said);
    Box::into_raw(out.into_boxed_slice()).cast()
}

/// Gives back the room of an answer.
///
/// # Safety
///
/// `at` was given by [`ask`], and is used no more.
#[no_mangle]
pub unsafe extern "C" fn read(at: *mut u8) {
    unsafe {
        let len = u32::from_le_bytes(*at.cast::<[u8; 4]>()) as usize + 4;
        drop(Box::from_raw(std::ptr::slice_from_raw_parts_mut(at, len)));
    }
}
