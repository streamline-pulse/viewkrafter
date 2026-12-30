//! The files of a project: whose they are, and what `viewkrafter.json` says of them.

use std::collections::{BTreeMap, BTreeSet};
use std::fmt;
use std::fs;
use std::path::{Path, PathBuf};

use serde::de::{Deserialize, Deserializer, MapAccess, Visitor};
use viewkrafter::documents::Library;
use viewkrafter::templates::{components, Protection, Report, Settings, Templates};

pub const CONFIG: &str = "viewkrafter.json";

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
    /// Whether the components of `viewkrafter-kit` are there.
    kit: bool,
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

struct File {
    owner: Option<String>,
    path: PathBuf,
    xml: String,
    /// Whether it is for documents or for pages, when that is known.
    document: Option<bool>,
}

/// The templates of the project, and the names of the files asked about.
pub struct Project {
    templates: Templates,
    documents: Library,
    files: BTreeSet<String>,
}

impl Project {
    /// What is wrong in the files asked about, pages first.
    pub fn check(&self) -> Report {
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
pub fn open(config: Option<&Path>, asked: &[PathBuf]) -> Result<Project, String> {
    let default = Path::new(CONFIG);
    let path = config.or_else(|| default.is_file().then_some(default));
    let base = path.and_then(Path::parent).unwrap_or(Path::new(""));
    let config: Config = match path {
        Some(path) => {
            serde_json::from_str(&text(path)?).map_err(|e| format!("{}: {e}", path.display()))?
        }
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
    for (owners, document) in [(&config.owners, false), (&config.documents, true)] {
        for (owner, paths) in &owners.0 {
            for path in paths {
                for path in templates_in(&base.join(path))? {
                    files.push(read(path, Some(owner), Some(document))?);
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
        for path in templates_in(path)? {
            let same = |f: &File| fs::canonicalize(&f.path).ok() == fs::canonicalize(&path).ok();
            match files.iter().find(|f| same(f)) {
                Some(known) => wanted.insert(shown(&known.path)),
                None => {
                    wanted.insert(shown(&path));
                    files.push(read(path, None, None)?);
                    true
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
            "no template here: a file is an .xml that holds a t-name, a t-inherit or a <document>"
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
        let read = components(&text(&path)?).map_err(|e| format!("{}: {e}", path.display()))?;
        // The description that comes with the kit is written with its own prefix.
        let own = |tag: String| match tag.strip_prefix("vk-") {
            Some(name) => format!("{}-{name}", settings.prefix),
            None => tag,
        };
        let read = read.into_iter().map(|(tag, of)| (own(tag), of));
        settings.components.extend(read);
    }

    let mut templates = match config.kit {
        true => Templates::with_kit(settings),
        false => Templates::new(settings),
    };
    let owners: Vec<String> = files.iter().map(|f| owner(f, &files)).collect();
    for (file, owner) in files.iter().zip(&owners) {
        match file.document {
            Some(true) => documents.add(owner, &shown(&file.path), &file.xml),
            _ => templates.add(owner, &shown(&file.path), &file.xml),
        }
    }
    Ok(Project {
        templates,
        documents,
        files: wanted,
    })
}

fn text(path: &Path) -> Result<String, String> {
    let bytes = fs::read(path).map_err(|e| format!("{}: {e}", path.display()))?;
    let text = String::from_utf8(bytes)
        .map_err(|_| format!("{}: not written in UTF-8", path.display()))?;
    Ok(text.trim_start_matches('\u{feff}').to_string())
}

fn read(path: PathBuf, owner: Option<&String>, document: Option<bool>) -> Result<File, String> {
    let xml = text(&path)?;
    let document = document.or_else(|| tags(&xml).take(2).any(|t| t == "document").then_some(true));
    Ok(File {
        owner: owner.cloned(),
        xml,
        path,
        document,
    })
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

/// Tells the files of documents from those of pages: a part a document calls and a change of a
/// document say nothing of it themselves. What is of neither goes.
fn sort(files: &mut Vec<File>) {
    loop {
        let mut called = BTreeSet::new();
        let mut known = BTreeSet::new();
        for file in files.iter().filter(|f| f.document == Some(true)) {
            called.extend(names(&file.xml, "t-call="));
            known.extend(names(&file.xml, "t-name="));
            known.insert(after_file(file, files));
        }
        let found = files.iter().position(|f| {
            let given = || names(&f.xml, "t-name=").chain([after_file(f, files)]);
            f.document.is_none()
                && (given().any(|name| called.contains(&name))
                    || names(&f.xml, "t-inherit=").any(|name| known.contains(&name)))
        });
        match found {
            Some(i) => files[i].document = Some(true),
            None => break,
        }
    }
    files.retain(|f| f.document.is_some() || is_named(f.xml.as_bytes()));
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

/// The file itself, or every `.xml` of the folder that holds templates, by name.
fn templates_in(path: &Path) -> Result<Vec<PathBuf>, String> {
    if path.is_file() {
        return Ok(vec![path.to_path_buf()]);
    }
    let wrong = |e: std::io::Error| format!("{}: {e}", path.display());
    let mut entries = fs::read_dir(path)
        .and_then(|list| list.collect::<Result<Vec<_>, _>>())
        .map_err(wrong)?;
    entries.sort_by_key(|e| e.file_name());
    let mut out = vec![];
    for entry in entries {
        let (path, kind) = (entry.path(), entry.file_type().map_err(wrong)?);
        let name = entry.file_name().to_string_lossy().into_owned();
        if kind.is_dir() {
            let others = ["node_modules", "target", "dist", "vendor"].contains(&&*name);
            if !others && !name.starts_with('.') {
                out.extend(templates_in(&path)?);
            }
        } else if path.extension().is_some_and(|e| e == "xml") {
            let bytes = fs::read(&path).map_err(wrong)?;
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
    let said = |f: &File| f.owner.clone().or_else(|| named(&f.xml, "t-name="));
    if let Some(owner) = said(file) {
        return owner;
    }
    let folder = file.path.parent();
    let near = all.iter().filter(|f| f.path.parent() == folder);
    let beside: BTreeSet<String> = near.filter_map(said).collect();
    let name = |p: Option<&std::ffi::OsStr>| p.map(|n| n.to_string_lossy().into_owned());
    let itself = || name(file.path.file_stem());
    let changed = named(&file.xml, "t-inherit=");
    let found = match beside.len() {
        0 => name(folder.and_then(Path::file_name)).or_else(itself),
        1 if beside.first() != changed.as_ref() => beside.first().cloned(),
        _ => itself(),
    };
    found.unwrap_or_default()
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
