//! How a language writes numbers and days.

use serde::{Deserialize, Serialize};

/// What tells a language from another on a document. [`Language::of`] knows English and French; an
/// application gives any other whole.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct Language {
    /// Between the groups of three digits.
    pub group: String,
    /// Before the decimals.
    pub decimal: String,
    /// The twelve months, January first.
    pub months: [String; 12],
    /// `DD/MM/YYYY`: `D` and `DD` the day, `MM` the month, `MMMM` its name, `YYYY` the year.
    pub short: String,
    pub long: String,
    pub month: String,
    /// What `D` writes on the first of a month: `1er`.
    pub first: String,
}

const ENGLISH: [&str; 12] = [
    "January",
    "February",
    "March",
    "April",
    "May",
    "June",
    "July",
    "August",
    "September",
    "October",
    "November",
    "December",
];
const FRENCH: [&str; 12] = [
    "janvier",
    "février",
    "mars",
    "avril",
    "mai",
    "juin",
    "juillet",
    "août",
    "septembre",
    "octobre",
    "novembre",
    "décembre",
];

impl Language {
    /// `fr` and its kind write French; `en-US` puts the month first; everything else is English.
    pub fn of(locale: &str) -> Self {
        let french = locale.starts_with("fr");
        let month_first = locale.eq_ignore_ascii_case("en-us");
        Self {
            group: if french { "\u{202f}" } else { "," }.into(),
            decimal: if french { "," } else { "." }.into(),
            months: if french { FRENCH } else { ENGLISH }.map(str::to_string),
            short: if month_first {
                "MM/DD/YYYY"
            } else {
                "DD/MM/YYYY"
            }
            .into(),
            long: "D MMMM YYYY".into(),
            month: "MMMM YYYY".into(),
            first: if french { "1er" } else { "1" }.into(),
        }
    }

    /// `1234.5` with two decimals: `1 234,50` in French, `1,234.50` in English.
    pub fn number(&self, value: f64, decimals: usize) -> String {
        let fixed = format!("{:.*}", decimals, value.abs());
        let (whole, part) = fixed.split_once('.').unwrap_or((&fixed, ""));
        // What rounds to nothing has no sign.
        let below = value < 0.0 && value.abs() >= 0.5 * 10f64.powi(-(decimals as i32));
        self.figure(if below { "-" } else { "" }, whole, part)
    }

    /// A number whose digits are known.
    pub(super) fn figure(&self, sign: &str, whole: &str, part: &str) -> String {
        let mut out = String::from(sign);
        for (i, digit) in whole.chars().enumerate() {
            if i > 0 && (whole.len() - i).is_multiple_of(3) {
                out.push_str(&self.group);
            }
            out.push(digit);
        }
        if !part.is_empty() {
            out.push_str(&self.decimal);
            out.push_str(part);
        }
        out
    }

    /// A day in the style `short`, `long`, `month` or `iso`.
    pub fn day(&self, day: time::Date, style: &str) -> Result<String, String> {
        let shape = match style {
            "short" | "" => &self.short,
            "long" => &self.long,
            "month" => &self.month,
            "iso" => "YYYY-MM-DD",
            other => {
                return Err(format!(
                    "date writes short, long, month or iso, not {other:?}"
                ))
            }
        };
        let (d, m, y) = (day.day(), u8::from(day.month()), day.year());
        let mut out = String::new();
        let mut rest = shape;
        while let Some(c) = rest.chars().next() {
            let run = rest.len() - rest.trim_start_matches(c).len();
            match (c, run) {
                ('D', 1) if d == 1 => out.push_str(&self.first),
                ('D', 1) => out.push_str(&d.to_string()),
                ('D', 2) => out.push_str(&format!("{d:02}")),
                ('M', 2) => out.push_str(&format!("{m:02}")),
                ('M', 4) => out.push_str(&self.months[m as usize - 1]),
                ('Y', 4) if style == "iso" => out.push_str(&format!("{y:04}")),
                ('Y', 4) => out.push_str(&y.to_string()),
                _ => out.push_str(&rest[..run]),
            }
            rest = &rest[run..];
        }
        Ok(out)
    }
}
