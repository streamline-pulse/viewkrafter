//! The files of a project: whose they are, and what `viewkrafter.json` says of them.

use std::collections::{BTreeMap, BTreeSet};
use std::fmt;
use std::fs;
use std::path::{Path, PathBuf};

use serde::de::{Deserialize, Deserializer, MapAccess, Visitor};
use viewkrafter::templates::{components, Protection, Settings, Templates};

pub const CONFIG: &str = "viewkrafter.json";

#[derive(serde::Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields, default)]
struct Config {
    #[serde(rename = "$schema")]
    _schema: Option<String>,
    prefix: String,
    /// The files and folders of each owner, in the order a page adds them.
    owners: Owners,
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
    Templates,
    /// A page written in JSON: `orders.page.json`.
    Page,
    /// What changes one: `orders.changes.json`.
    Changes,
}

fn holds(path: &Path) -> Holds {
    let name = path.file_name().unwrap_or_default().to_string_lossy();
    match () {
        () if name.ends_with(".page.json") => Holds::Page,
        () if name.ends_with(".changes.json") => Holds::Changes,
        () => Holds::Templates,
    }
}

struct File {
    owner: Option<String>,
    path: PathBuf,
    holds: Holds,
    text: String,
}

/// The templates of the project, and the names of the files asked about.
pub struct Project {
    pub templates: Templates,
    pub files: BTreeSet<String>,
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
    for (owner, paths) in &config.owners.0 {
        for path in paths {
            for path in templates_in(&base.join(path))? {
                files.push(read(path, Some(owner))?);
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
                    files.push(read(path, None)?);
                    true
                }
            };
        }
    }
    if asked.is_empty() {
        wanted = files.iter().map(|f| shown(&f.path)).collect();
    }
    if wanted.is_empty() {
        return Err(
            "no template here, nor any page: a file is an .xml that holds a t-name or a t-inherit, a .page.json or a .changes.json".into(),
        );
    }

    let mut settings = Settings {
        prefix: config.prefix,
        hiding_classes: config.hiding_classes,
        rights: config.rights,
        protections: BTreeMap::new(),
        components: BTreeMap::new(),
        kinds: config.kinds,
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

    let owners: Vec<String> = files.iter().map(|f| owner(f, &files)).collect();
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
            Holds::Templates => templates.add(owner, &path, &file.text),
            Holds::Page => templates.add_page(owner, &path, &file.text),
            Holds::Changes => templates.add_page_changes(owner, &path, &file.text),
        }
    }
    Ok(Project {
        templates,
        files: wanted,
    })
}

fn text(path: &Path) -> Result<String, String> {
    let bytes = fs::read(path).map_err(|e| format!("{}: {e}", path.display()))?;
    let text = String::from_utf8(bytes)
        .map_err(|_| format!("{}: not written in UTF-8", path.display()))?;
    Ok(text.trim_start_matches('\u{feff}').to_string())
}

fn read(path: PathBuf, owner: Option<&String>) -> Result<File, String> {
    Ok(File {
        owner: owner.cloned(),
        text: text(&path)?,
        holds: holds(&path),
        path,
    })
}

fn shown(path: &Path) -> String {
    let path = path.strip_prefix("./").unwrap_or(path);
    path.display().to_string()
}

/// The file itself, or every file of the folder that holds templates or a page, by name.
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
        } else if holds(&path) != Holds::Templates {
            out.push(path);
        } else if path.extension().is_some_and(|e| e == "xml") {
            let bytes = fs::read(&path).map_err(wrong)?;
            let has = |word: &[u8]| bytes.windows(word.len()).any(|w| w == word);
            if has(b"t-name") || has(b"t-inherit") {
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
            Holds::Templates => named(&f.text, "t-name="),
            Holds::Page => about(&f.text, "name"),
            Holds::Changes => None,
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
        Holds::Changes => about(&file.text, "page"),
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
    xml.split(attribute).skip(1).find_map(|rest| {
        let quote = rest.chars().next().filter(|c| matches!(c, '"' | '\''))?;
        let name = rest[1..].split(quote).next()?;
        let (owner, _) = name.split_once('.')?;
        (!owner.is_empty()).then(|| owner.to_string())
    })
}
