//! Where the files of a project are read.

use std::cell::RefCell;
use std::collections::{BTreeMap, BTreeSet};
use std::fs;
use std::path::{Component, Path, PathBuf};

/// What stands at a path.
#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord)]
pub enum Kind {
    File,
    Folder,
}

/// Files that can be read, whatever holds them.
pub trait Disk {
    /// What stands there, if anything does.
    fn kind(&self, path: &Path) -> Option<Kind>;
    /// What a folder holds.
    fn names(&self, folder: &Path) -> Result<Vec<(String, Kind)>, String>;
    fn read(&self, file: &Path) -> Result<Vec<u8>, String>;
    /// Whether two paths lead to the same file.
    fn same(&self, one: &Path, other: &Path) -> bool;
}

/// The files of this machine, from the current folder.
pub struct Here;

impl Disk for Here {
    fn kind(&self, path: &Path) -> Option<Kind> {
        let there = fs::metadata(path).ok()?;
        Some(match there.is_dir() {
            true => Kind::Folder,
            false => Kind::File,
        })
    }

    fn names(&self, folder: &Path) -> Result<Vec<(String, Kind)>, String> {
        let mut out = vec![];
        for entry in fs::read_dir(folder).map_err(|e| e.to_string())? {
            let entry = entry.map_err(|e| e.to_string())?;
            let folder = entry.file_type().map_err(|e| e.to_string())?.is_dir();
            let kind = if folder { Kind::Folder } else { Kind::File };
            out.push((entry.file_name().to_string_lossy().into_owned(), kind));
        }
        Ok(out)
    }

    fn read(&self, file: &Path) -> Result<Vec<u8>, String> {
        fs::read(file).map_err(|e| e.to_string())
    }

    fn same(&self, one: &Path, other: &Path) -> bool {
        fs::canonicalize(one).ok() == fs::canonicalize(other).ok()
    }
}

/// Files given one by one, by who can read them: an editor, a program without a disk of its own.
/// What is looked for and was not given is in [`Given::wanted`]: the answer counts once nothing is.
#[derive(Default)]
pub struct Given {
    files: BTreeMap<PathBuf, String>,
    /// What each folder holds; the name of a folder ends with `/`.
    folders: BTreeMap<PathBuf, Vec<String>>,
    absent: BTreeSet<PathBuf>,
    wanted: RefCell<BTreeSet<PathBuf>>,
}

/// `./shop/../shop/a.xml` is `shop/a.xml`, and the current folder is `.`.
fn plain(path: &Path) -> PathBuf {
    let mut out = PathBuf::new();
    for part in path.components() {
        match part {
            Component::CurDir => {}
            Component::ParentDir
                if matches!(out.components().next_back(), Some(Component::Normal(_))) =>
            {
                out.pop();
            }
            part => out.push(part),
        }
    }
    if out.as_os_str().is_empty() {
        out.push(".");
    }
    out
}

impl Given {
    /// `absent` are the paths where nothing stands.
    pub fn new(
        files: BTreeMap<String, String>,
        folders: BTreeMap<String, Vec<String>>,
        absent: Vec<String>,
    ) -> Self {
        let at = |path: String| plain(Path::new(&path));
        Self {
            files: files.into_iter().map(|(p, text)| (at(p), text)).collect(),
            folders: folders
                .into_iter()
                .map(|(p, names)| (at(p), names))
                .collect(),
            absent: absent.into_iter().map(at).collect(),
            wanted: RefCell::default(),
        }
    }

    /// The paths that were looked for and not given.
    pub fn wanted(&self) -> Vec<String> {
        let wanted = self.wanted.borrow();
        wanted.iter().map(|p| p.display().to_string()).collect()
    }

    fn want(&self, path: PathBuf) {
        self.wanted.borrow_mut().insert(path);
    }
}

const NOTHING: &str = "no such file or folder";

impl Disk for Given {
    fn kind(&self, path: &Path) -> Option<Kind> {
        let path = plain(path);
        if self.files.contains_key(&path) {
            return Some(Kind::File);
        }
        if self.folders.contains_key(&path) {
            return Some(Kind::Folder);
        }
        if !self.absent.contains(&path) {
            self.want(path);
        }
        None
    }

    fn names(&self, folder: &Path) -> Result<Vec<(String, Kind)>, String> {
        let folder = plain(folder);
        let Some(names) = self.folders.get(&folder) else {
            if self.absent.contains(&folder) {
                return Err(NOTHING.into());
            }
            // Nothing stops here: all that is missing is asked for at once.
            self.want(folder);
            return Ok(vec![]);
        };
        let kinds = names.iter().map(|name| match name.strip_suffix('/') {
            Some(name) => (name.to_string(), Kind::Folder),
            None => (name.clone(), Kind::File),
        });
        Ok(kinds.collect())
    }

    fn read(&self, file: &Path) -> Result<Vec<u8>, String> {
        let file = plain(file);
        if let Some(text) = self.files.get(&file) {
            return Ok(text.clone().into_bytes());
        }
        if self.absent.contains(&file) {
            return Err(NOTHING.into());
        }
        self.want(file);
        Ok(vec![])
    }

    fn same(&self, one: &Path, other: &Path) -> bool {
        plain(one) == plain(other)
    }
}
