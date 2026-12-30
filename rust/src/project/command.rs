//! `viewkrafter check`: what is wrong in the templates and the pages of a project, with the file
//! and the line.

use std::path::PathBuf;

use super::{open, Disk};
use crate::templates::{Level, Report};

const HELP: &str = "\
Checks screens and documents written as templates, in .xml files or in .ts files
(static xml = `…`, addTemplates('owner', `…`)), and pages written in JSON:
*.page.json, and *.changes.json for what other parts change of them.

Usage: viewkrafter check [files or folders] [options]

Without files or folders: the owners of viewkrafter.json, or the current folder.
With some: only what is wrong in them is told; the whole project is still read.

Options:
      --config <file>  the settings of the project (viewkrafter.json when there is one)
      --strict         warnings fail too
      --json           the whole report, in JSON
  -h, --help
  -V, --version

Exit code: 0 when all is well, 1 when a template or a page is wrong, 2 when the check cannot be done.
";

#[derive(Default)]
struct Asked {
    paths: Vec<PathBuf>,
    config: Option<PathBuf>,
    strict: bool,
    json: bool,
}

/// What the command line asks, or the text it asks for.
fn asked(mut args: impl Iterator<Item = String>) -> Result<Result<Asked, String>, String> {
    let help = || Ok(Err(HELP.to_string()));
    let version = || Ok(Err(format!("viewkrafter {}\n", env!("CARGO_PKG_VERSION"))));
    match args.next().as_deref() {
        Some("check") => {}
        Some("-h" | "--help" | "help") => return help(),
        Some("-V" | "--version") => return version(),
        Some(other) => return Err(format!("unknown command {other}")),
        None => return Err("a command is missing".into()),
    }
    let mut out = Asked::default();
    while let Some(arg) = args.next() {
        match arg.as_str() {
            "--strict" => out.strict = true,
            "--json" => out.json = true,
            "--config" => {
                out.config = Some(args.next().ok_or("--config needs a file")?.into());
            }
            "-h" | "--help" => return help(),
            "-V" | "--version" => return version(),
            "--" => out.paths.extend(args.by_ref().map(PathBuf::from)),
            option if option.starts_with('-') => return Err(format!("unknown option {option}")),
            path => out.paths.push(path.into()),
        }
    }
    Ok(Ok(out))
}

fn told(report: &Report) -> String {
    let mut out: String = report.findings.iter().map(|f| format!("{f}\n")).collect();
    let some = |n: usize, one: &str| match n {
        1 => format!("1 {one}"),
        n => format!("{n} {one}s"),
    };
    let count = |level, one: &str| {
        let n = report.findings.iter().filter(|f| f.level == level).count();
        (n > 0).then(|| some(n, one))
    };
    let counts = [
        count(Level::Error, "error"),
        count(Level::Warning, "warning"),
        count(Level::Note, "note"),
    ];
    let counts: Vec<String> = counts.into_iter().flatten().collect();
    let what = match counts.is_empty() {
        true => "nothing wrong".to_string(),
        false => counts.join(", "),
    };
    let pages = match report.pages {
        0 => String::new(),
        n => format!("{}, ", some(n, "page")),
    };
    out += &format!(
        "{what} ({}, {pages}{})\n",
        some(report.templates, "template"),
        some(report.changes.len(), "change")
    );
    out
}

/// What the command answers: its output, what it says of itself, and its exit code.
#[derive(Debug, Clone, Default, PartialEq, Eq, serde::Serialize)]
pub struct Said {
    pub out: String,
    pub err: String,
    /// 0 when all is well, 1 when something is wrong, 2 when the check cannot be done.
    pub code: u8,
}

fn answer(disk: &dyn Disk, args: Vec<String>) -> Result<Said, String> {
    let said = |out: String, code: u8| Said {
        out,
        code,
        ..Said::default()
    };
    let asked = match asked(args.into_iter())? {
        Ok(asked) => asked,
        Err(text) => return Ok(said(text, 0)),
    };
    let project = open(disk, asked.config.as_deref(), &asked.paths)?;
    let report = project.check();
    let out = match asked.json {
        true => serde_json::to_string_pretty(&report).map_err(|e| e.to_string())? + "\n",
        false => told(&report),
    };
    let wrong = |level| level == Level::Error || (asked.strict && level == Level::Warning);
    let fails = report.findings.iter().any(|f| wrong(f.level));
    Ok(said(out, u8::from(fails)))
}

/// Runs the command `viewkrafter` with these arguments, on the files of `disk`.
pub fn run(disk: &dyn Disk, args: impl IntoIterator<Item = String>) -> Said {
    answer(disk, args.into_iter().collect()).unwrap_or_else(|why| Said {
        out: String::new(),
        err: format!("viewkrafter: {why}\nviewkrafter --help tells how it is used\n"),
        code: 2,
    })
}
