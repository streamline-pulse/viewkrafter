//! `viewkrafter check`: what is wrong in the templates and the pages of a project, with the file
//! and the line.

mod project;

use std::io::Write;
use std::path::PathBuf;
use std::process::ExitCode;

use viewkrafter::templates::{Level, Report};

const HELP: &str = "\
Checks screens written as templates (@streamline-pulse/viewkrafter-templates), and pages
written in JSON: *.page.json, and *.changes.json for what other parts change of them.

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

/// Writes to the output; a reader that stops listening is no error.
fn say(text: &str) {
    let _ = std::io::stdout().write_all(text.as_bytes());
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

fn run() -> Result<ExitCode, String> {
    let asked = match asked(std::env::args().skip(1))? {
        Ok(asked) => asked,
        Err(text) => {
            say(&text);
            return Ok(ExitCode::SUCCESS);
        }
    };
    let project = project::open(asked.config.as_deref(), &asked.paths)?;
    let mut report = project.templates.check();
    report.findings.retain(|f| project.files.contains(&f.file));
    if asked.json {
        let json = serde_json::to_string_pretty(&report).map_err(|e| e.to_string())?;
        say(&(json + "\n"));
    } else {
        say(&told(&report));
    }
    let wrong = |level| level == Level::Error || (asked.strict && level == Level::Warning);
    let fails = report.findings.iter().any(|f| wrong(f.level));
    Ok(ExitCode::from(u8::from(fails)))
}

fn main() -> ExitCode {
    run().unwrap_or_else(|why| {
        eprintln!("viewkrafter: {why}\nviewkrafter --help tells how it is used");
        ExitCode::from(2)
    })
}
