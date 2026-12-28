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
    /// Whether the components of `viewkrafter-kit` are there.
    kit: bool,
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
            "no template here: a file is an .xml that holds a t-name or a t-inherit".into(),
        );
    }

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
        settings.components.extend(read);
    }

    let mut templates = match config.kit {
        true => Templates::with_kit(settings),
        false => Templates::new(settings),
    };
    let owners: Vec<String> = files.iter().map(|f| owner(f, &files)).collect();
    for (file, owner) in files.iter().zip(&owners) {
        templates.add(owner, &shown(&file.path), &file.xml);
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
        xml: text(&path)?,
        path,
    })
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
            let holds = |word: &[u8]| bytes.windows(word.len()).any(|w| w == word);
            if holds(b"t-name") || holds(b"t-inherit") {
                out.push(path);
            }
        }
    }
    Ok(out)
}

/// Whose file it is, when nothing says so: the owner in the names of its templates; in those of
/// the other files of its folder, when it only changes some; else the folder is named after them.
fn owner(file: &File, all: &[File]) -> String {
    if let Some(owner) = &file.owner {
        return owner.clone();
    }
    let folder = file.path.parent();
    let beside = || {
        let near = all.iter().filter(|f| f.path.parent() == folder);
        let mut owners: Vec<String> = near
            .filter_map(|f| f.owner.clone().or_else(|| named(&f.xml)))
            .collect();
        owners.dedup();
        (owners.len() == 1).then(|| owners.remove(0))
    };
    let name = |p: Option<&std::ffi::OsStr>| p.map(|n| n.to_string_lossy().into_owned());
    named(&file.xml)
        .or_else(beside)
        .or_else(|| name(folder.and_then(Path::file_name)))
        .or_else(|| name(file.path.file_stem()))
        .unwrap_or_default()
}

/// The owner of the first template the text names.
fn named(xml: &str) -> Option<String> {
    xml.split("t-name=").skip(1).find_map(|rest| {
        let quote = rest.chars().next().filter(|c| matches!(c, '"' | '\''))?;
        let name = rest[1..].split(quote).next()?;
        let (owner, _) = name.split_once('.')?;
        (!owner.is_empty()).then(|| owner.to_string())
    })
}
