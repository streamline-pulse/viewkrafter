//! The files of a project: whose they are, what `viewkrafter.json` says of them, and the command
//! that checks them. The command of the terminal, that of npm and the help of an editor are this
//! one: only the [`Disk`] they read differs.

mod command;
mod disk;
mod inside;

use std::collections::{BTreeMap, BTreeSet};
use std::fmt;
use std::path::{Path, PathBuf};

use serde::de::{Deserialize, Deserializer, MapAccess, Visitor};

use crate::documents::Library;
use crate::templates::{components, Protection, Report, Settings, Templates};

pub use command::{run, Said};
pub use disk::{Disk, Given, Here, Kind};

const CONFIG: &str = "viewkrafter.json";

#[derive(serde::Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields, default)]
struct Config {
    #[serde(rename = "$schema")]
    _schema: Option<String>,
    prefix: String,
    /// The files and folders of each owner, in the order a page adds them.
    owners: Owners,
    /// The same, for documents: `viewkrafter::documents`.
    documents: Owners,
    rights: Option<BTreeMap<String, BTreeSet<String>>>,
    hiding_classes: Vec<String>,
    protect: BTreeMap<String, Protected>,
    components: Known,
    /// Whether the components of `viewkrafter-kit` and `viewkrafter-pages` are there.
    kit: bool,
    /// The kinds of blocks the application draws itself in pages.
    kinds: Vec<String>,
}

impl Default for Config {
    fn default() -> Self {
        Self {
            _schema: None,
            prefix: "vk".into(),
            owners: Owners::default(),
            documents: Owners::default(),
            rights: None,
            hiding_classes: vec![],
            protect: BTreeMap::new(),
            components: Known::Files(vec![]),
            kit: true,
            kinds: vec![],
        }
    }
}

#[derive(serde::Deserialize)]
#[serde(deny_unknown_fields)]
struct Protected {
    roots: Vec<String>,
    keep: Vec<String>,
}

#[derive(serde::Deserialize)]
#[serde(untagged)]
enum Paths {
    One(String),
    Many(Vec<String>),
}

impl Paths {
    fn list(self) -> Vec<String> {
        match self {
            Self::One(path) => vec![path],
            Self::Many(paths) => paths,
        }
    }
}

/// The components of the project: files that describe them, or their description.
#[derive(serde::Deserialize)]
#[serde(untagged)]
enum Known {
    File(String),
    Files(Vec<String>),
    Here(serde_json::Map<String, serde_json::Value>),
}

/// A record whose order counts.
#[derive(Default)]
struct Owners(Vec<(String, Vec<String>)>);

impl<'de> Deserialize<'de> for Owners {
    fn deserialize<D: Deserializer<'de>>(from: D) -> Result<Self, D::Error> {
        struct InOrder;
        impl<'de> Visitor<'de> for InOrder {
            type Value = Owners;
            fn expecting(&self, f: &mut fmt::Formatter) -> fmt::Result {
                f.write_str("the files or folders of each owner")
            }
            fn visit_map<A: MapAccess<'de>>(self, mut map: A) -> Result<Owners, A::Error> {
                let mut out = vec![];
                while let Some((owner, paths)) = map.next_entry::<String, Paths>()? {
                    out.push((owner, paths.list()));
                }
                Ok(Owners(out))
            }
        }
        from.deserialize_map(InOrder)
    }
}

#[derive(Clone, Copy, PartialEq)]
enum Holds {
    /// Templates of screens.
    Screens,
    /// Templates of documents.
    Documents,
    /// A page written in JSON: `orders.page.json`.
    Page,
    /// What changes one: `orders.changes.json`.
    Changes,
}

/// What the name of a file says it holds.
fn named_for(path: &Path) -> Option<Holds> {
    let name = path.file_name().unwrap_or_default().to_string_lossy();
    match () {
        () if name.ends_with(".page.json") => Some(Holds::Page),
        () if name.ends_with(".changes.json") => Some(Holds::Changes),
        () => None,
    }
}

struct File {
    owner: Option<String>,
    path: PathBuf,
    text: String,
    /// `None` for a file of templates that does not say yet what they are for.
    holds: Option<Holds>,
}

/// The templates of the project, and the names of the files asked about.
struct Project {
    templates: Templates,
    documents: Library,
    files: BTreeSet<String>,
}

impl Project {
    /// What is wrong in the files asked about, pages first.
    fn check(&self) -> Report {
        let mut out = self.templates.check();
        let documents = self.documents.check();
        out.templates += documents.templates;
        out.findings.extend(documents.findings);
        out.changes.extend(documents.changes);
        out.findings.retain(|f| self.files.contains(&f.file));
        out
    }
}

/// Reads the project. `asked` are the files and folders of the command line; when there are none,
/// the owners of `viewkrafter.json`, or the current folder.
fn open(disk: &dyn Disk, config: Option<&Path>, asked: &[PathBuf]) -> Result<Project, String> {
    let default = Path::new(CONFIG);
    let there = || disk.kind(default) == Some(Kind::File);
    let path = config.or_else(|| there().then_some(default));
    let base = path.and_then(Path::parent).unwrap_or(Path::new(""));
    let config: Config = match path {
        Some(path) => serde_json::from_str(&text(disk, path)?)
            .map_err(|e| format!("{}: {e}", path.display()))?,
        None => Config::default(),
    };
    let start = |c: char| c.is_ascii_lowercase();
    let rest = |c: char| c.is_ascii_lowercase() || c.is_ascii_digit();
    if !config.prefix.starts_with(start) || !config.prefix.chars().all(rest) {
        return Err(format!(
            "{} cannot start the name of an element",
            config.prefix
        ));
    }

    let mut files: Vec<File> = vec![];
    for (owners, holds) in [
        (&config.owners, Holds::Screens),
        (&config.documents, Holds::Documents),
    ] {
        for (owner, paths) in &owners.0 {
            for path in paths {
                for path in templates_in(disk, &base.join(path))? {
                    files.extend(read(disk, path, Some(owner), Some(holds))?);
                }
            }
        }
    }
    let here = [PathBuf::from(".")];
    let asked = match asked {
        [] if files.is_empty() => &here,
        asked => asked,
    };
    let mut wanted = BTreeSet::new();
    for path in asked {
        for path in templates_in(disk, path)? {
            let same = |f: &File| disk.same(&f.path, &path);
            match files.iter().find(|f| same(f)) {
                Some(known) => wanted.insert(shown(&known.path)),
                None => {
                    let new = wanted.insert(shown(&path));
                    files.extend(read(disk, path, None, None)?);
                    new
                }
            };
        }
    }
    sort(&mut files);
    if asked.is_empty() {
        wanted = files.iter().map(|f| shown(&f.path)).collect();
    }
    wanted.retain(|name| files.iter().any(|f| shown(&f.path) == *name));
    if wanted.is_empty() {
        return Err(
            "nothing to check here: a file is an .xml that holds a t-name, a t-inherit or a <document>, a .ts that writes templates, a .page.json or a .changes.json"
                .into(),
        );
    }
    let mut documents = match &config.rights {
        Some(rights) => Library::with_rights(rights.clone()),
        None => Library::new(),
    };

    let mut settings = Settings {
        prefix: config.prefix,
        hiding_classes: config.hiding_classes,
        rights: config.rights,
        protections: BTreeMap::new(),
        components: BTreeMap::new(),
        kinds: config.kinds,
        documents: None,
    };
    for (owner, Protected { roots, keep }) in config.protect {
        settings
            .protections
            .insert(owner, Protection { roots, keep });
    }
    let described = match config.components {
        Known::File(file) => vec![file],
        Known::Files(files) => files,
        Known::Here(record) => {
            let json = serde_json::json!({ "components": record }).to_string();
            settings.components = components(&json).map_err(|e| format!("components: {e}"))?;
            vec![]
        }
    };
    for file in described {
        let path = base.join(file);
        let read =
            components(&text(disk, &path)?).map_err(|e| format!("{}: {e}", path.display()))?;
        // The description that comes with the kit is written with its own prefix.
        let own = |tag: String| match tag.strip_prefix("vk-") {
            Some(name) => format!("{}-{name}", settings.prefix),
            None => tag,
        };
        let read = read.into_iter().map(|(tag, of)| (own(tag), of));
        settings.components.extend(read);
    }

    let owners: Vec<String> = files.iter().map(|f| owner(f, &files)).collect();
    for (file, owner) in files.iter().zip(&owners) {
        if file.holds == Some(Holds::Documents) {
            documents.add(owner, &shown(&file.path), &file.text);
        }
    }
    let known: BTreeSet<String> = documents.names().into_iter().map(str::to_string).collect();
    settings.documents = (!known.is_empty()).then_some(known);
    // An owner of that name makes its own pages.
    let own_pages = owners.iter().any(|o| o == "pages");
    let mut templates = match config.kit {
        true if own_pages => Templates::with_kit(settings),
        true => Templates::with_pages(settings),
        false => Templates::new(settings),
    };
    for (file, owner) in files.iter().zip(&owners) {
        let path = shown(&file.path);
        match file.holds {
            Some(Holds::Documents) => {}
            Some(Holds::Page) => templates.add_page(owner, &path, &file.text),
            Some(Holds::Changes) => templates.add_page_changes(owner, &path, &file.text),
            Some(Holds::Screens) | None => templates.add(owner, &path, &file.text),
        }
    }
    Ok(Project {
        templates,
        documents,
        files: wanted,
    })
}

fn text(disk: &dyn Disk, path: &Path) -> Result<String, String> {
    let bytes = disk
        .read(path)
        .map_err(|e| format!("{}: {e}", path.display()))?;
    let text = String::from_utf8(bytes)
        .map_err(|_| format!("{}: not written in UTF-8", path.display()))?;
    Ok(text.trim_start_matches('\u{feff}').to_string())
}

/// `templates` is what templates are for in this folder, when the settings say it. A program holds
/// as many files as it writes templates.
fn read(
    disk: &dyn Disk,
    path: PathBuf,
    owner: Option<&String>,
    templates: Option<Holds>,
) -> Result<Vec<File>, String> {
    let text = text(disk, &path)?;
    let texts = match is_program(&path) {
        true => inside::templates(&text),
        false => vec![(None, text)],
    };
    let file = |(said, text): (Option<String>, String)| {
        let document = || tags(&text).take(2).any(|t| t == "document");
        let holds = named_for(&path)
            .or(templates)
            .or_else(|| document().then_some(Holds::Documents));
        File {
            owner: owner.cloned().or(said),
            holds,
            path: path.clone(),
            text,
        }
    };
    Ok(texts.into_iter().map(file).collect())
}

/// Whether its templates stand inside a program: `static xml = \`…\``.
fn is_program(path: &Path) -> bool {
    let end = path.extension().and_then(|e| e.to_str());
    matches!(end, Some("ts" | "tsx" | "mts" | "js" | "jsx" | "mjs"))
}

/// Whether a folder is searched for the templates of this program. One in JavaScript may be made
/// of others, the kit among them: it is read when it is named.
fn is_written(path: &Path, name: &str) -> bool {
    let end = path.extension().and_then(|e| e.to_str());
    let aside = [".d.ts", ".test.ts", ".spec.ts", ".test.tsx", ".spec.tsx"];
    matches!(end, Some("ts" | "tsx" | "mts")) && !aside.iter().any(|end| name.ends_with(end))
}

/// The names of the tags a file opens, one after the other.
fn tags(xml: &str) -> impl Iterator<Item = &str> {
    let mut rest = xml;
    std::iter::from_fn(move || loop {
        rest = &rest[rest.find('<')? + 1..];
        if let Some(comment) = rest.strip_prefix("!--") {
            rest = &comment[comment.find("-->")?..];
        } else if rest.starts_with(|c: char| c.is_alphabetic()) {
            let end = rest.find(|c: char| c.is_whitespace() || matches!(c, '/' | '>'));
            return Some(&rest[..end.unwrap_or(rest.len())]);
        }
    })
}

/// Tells the files of documents from those of screens: a part a document calls and a change of a
/// document say nothing of it themselves. What is of neither goes.
fn sort(files: &mut Vec<File>) {
    loop {
        let mut called = BTreeSet::new();
        let mut known = BTreeSet::new();
        for file in files.iter().filter(|f| f.holds == Some(Holds::Documents)) {
            called.extend(names(&file.text, "t-call="));
            known.extend(names(&file.text, "t-name="));
            known.insert(after_file(file, files));
        }
        let found = files.iter().position(|f| {
            let given = || names(&f.text, "t-name=").chain([after_file(f, files)]);
            f.holds.is_none()
                && (given().any(|name| called.contains(&name))
                    || names(&f.text, "t-inherit=").any(|name| known.contains(&name)))
        });
        match found {
            Some(i) => files[i].holds = Some(Holds::Documents),
            None => break,
        }
    }
    files.retain(|f| f.holds.is_some() || is_named(f.text.as_bytes()));
}

/// The name of a document that gives itself none.
fn after_file(file: &File, all: &[File]) -> String {
    let stem = file.path.file_stem().unwrap_or_default();
    format!("{}.{}", owner(file, all), stem.to_string_lossy())
}

fn is_named(xml: &[u8]) -> bool {
    let holds = |word: &[u8]| xml.windows(word.len()).any(|w| w == word);
    holds(b"t-name") || holds(b"t-inherit")
}

fn shown(path: &Path) -> String {
    let path = path.strip_prefix("./").unwrap_or(path);
    path.display().to_string()
}

/// The file itself, or every file of the folder that holds templates or a page, by name.
fn templates_in(disk: &dyn Disk, path: &Path) -> Result<Vec<PathBuf>, String> {
    if disk.kind(path) == Some(Kind::File) {
        return Ok(vec![path.to_path_buf()]);
    }
    let wrong = |e: String| format!("{}: {e}", path.display());
    let mut entries = disk.names(path).map_err(wrong)?;
    entries.sort();
    let mut out = vec![];
    for (name, kind) in entries {
        let path = path.join(&name);
        if kind == Kind::Folder {
            let others = ["node_modules", "target", "dist", "vendor"].contains(&&*name);
            if !others && !name.starts_with('.') {
                out.extend(templates_in(disk, &path)?);
            }
        } else if is_written(&path, &name) {
            let bytes = disk.read(&path).map_err(wrong)?;
            if !inside::templates(&String::from_utf8_lossy(&bytes)).is_empty() {
                out.push(path);
            }
        } else if named_for(&path).is_some() {
            out.push(path);
        } else if path.extension().is_some_and(|e| e == "xml") {
            let bytes = disk.read(&path).map_err(wrong)?;
            let first = std::str::from_utf8(&bytes)
                .ok()
                .and_then(|xml| tags(xml).next());
            // A part of documents may be named after its file.
            if is_named(&bytes) || matches!(first, Some("document" | "t")) {
                out.push(path);
            }
        }
    }
    Ok(out)
}

/// Whose file it is, when nothing says so: the owner in the names of its templates. A file that only
/// changes some belongs to who names those beside it; beside what it changes, it is its own owner;
/// else the folder is named after its owner.
fn owner(file: &File, all: &[File]) -> String {
    let said = |f: &File| {
        let named = || match f.holds {
            Some(Holds::Page) => about(&f.text, "name"),
            Some(Holds::Changes) => None,
            _ => named(&f.text, "t-name="),
        };
        f.owner.clone().or_else(named)
    };
    if let Some(owner) = said(file) {
        return owner;
    }
    let folder = file.path.parent();
    let near = all.iter().filter(|f| f.path.parent() == folder);
    let beside: BTreeSet<String> = near.filter_map(said).collect();
    let name = |p: Option<&std::ffi::OsStr>| p.map(|n| n.to_string_lossy().into_owned());
    let itself = || {
        let stem = name(file.path.file_stem())?;
        let end = stem.strip_suffix(".changes").or(stem.strip_suffix(".page"));
        Some(end.unwrap_or(&stem).to_string())
    };
    let changed = match file.holds {
        Some(Holds::Changes) => about(&file.text, "page"),
        _ => named(&file.text, "t-inherit="),
    };
    let found = match beside.len() {
        0 => name(folder.and_then(Path::file_name)).or_else(itself),
        1 if beside.first() != changed.as_ref() => beside.first().cloned(),
        _ => itself(),
    };
    found.unwrap_or_default()
}

/// The owner in the name a page file gives to `key`.
fn about(json: &str, key: &str) -> Option<String> {
    let read: serde_json::Value = serde_json::from_str(json).ok()?;
    let (owner, _) = read.get(key)?.as_str()?.split_once('.')?;
    (!owner.is_empty()).then(|| owner.to_string())
}

/// The owner in the first name the text gives to `attribute`.
fn named(xml: &str, attribute: &str) -> Option<String> {
    names(xml, attribute).find_map(|name| {
        let (owner, _) = name.split_once('.')?;
        (!owner.is_empty()).then(|| owner.to_string())
    })
}

/// The names the text gives to `attribute`.
fn names<'x>(xml: &'x str, attribute: &'x str) -> impl Iterator<Item = String> + 'x {
    xml.split(attribute).skip(1).filter_map(|rest| {
        let quote = rest.chars().next().filter(|c| matches!(c, '"' | '\''))?;
        rest[1..].split(quote).next().map(str::to_string)
    })
}
