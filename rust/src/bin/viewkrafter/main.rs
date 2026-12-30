//! The command `viewkrafter`: `viewkrafter::project` on the files of this machine.

use std::io::Write;
use std::process::ExitCode;

use viewkrafter::project::{run, Here};

fn main() -> ExitCode {
    let said = run(&Here, std::env::args().skip(1));
    // A reader that stops listening is no error.
    let _ = std::io::stdout().write_all(said.out.as_bytes());
    let _ = std::io::stderr().write_all(said.err.as_bytes());
    ExitCode::from(said.code)
}
