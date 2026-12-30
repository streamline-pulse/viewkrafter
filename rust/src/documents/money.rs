//! Amounts read digit by digit: none is ever counted as a float.

/// The largest amount: 2^53, what a JSON number carries exactly.
const MOST: i64 = 9_007_199_254_740_992;

const NO_DECIMAL: [&str; 15] = [
    "BIF", "CLP", "DJF", "GNF", "JPY", "KMF", "KRW", "PYG", "RWF", "UGX", "VND", "VUV", "XAF",
    "XOF", "XPF",
];
const THREE_DECIMALS: [&str; 7] = ["BHD", "IQD", "JOD", "KWD", "LYD", "OMR", "TND"];

/// Digits after the decimal mark of a currency, as `scaleOf` of the kit gives them.
pub fn scale(currency: &str) -> u32 {
    let code = currency.trim().to_ascii_uppercase();
    if NO_DECIMAL.contains(&&*code) {
        0
    } else if THREE_DECIMALS.contains(&&*code) {
        3
    } else {
        2
    }
}

/// What becomes of the digits written beyond the scale.
#[derive(Clone, Copy, PartialEq, Eq)]
pub enum Extra {
    /// None is read, unless they are all zeros.
    Refuse,
    /// Half away from zero.
    Round,
}

/// A number as it is written, in units of its last digit at `scale`.
pub fn units(text: &str, scale: u32, extra: Extra) -> Option<i64> {
    let cleaned: String = text
        .chars()
        .filter(|c| !c.is_whitespace() && *c != '_')
        .map(|c| match c {
            ',' => '.',
            '\u{2212}' => '-',
            c => c,
        })
        .collect();
    let (negative, digits) = match cleaned.strip_prefix('-') {
        Some(rest) => (true, rest),
        None => (false, cleaned.strip_prefix('+').unwrap_or(&cleaned)),
    };
    let (whole, fraction) = digits.split_once('.').unwrap_or((digits, ""));
    let only_digits = |s: &str| s.bytes().all(|b| b.is_ascii_digit());
    if (whole.is_empty() && fraction.is_empty()) || !only_digits(whole) || !only_digits(fraction) {
        return None;
    }
    let mut out: i64 = match whole {
        "" => 0,
        whole => whole.parse().ok()?,
    };
    for place in 0..scale as usize {
        let digit = fraction.as_bytes().get(place).map_or(0, |b| b - b'0');
        out = out.checked_mul(10)?.checked_add(i64::from(digit))?;
    }
    let beyond = fraction
        .as_bytes()
        .get(scale as usize..)
        .unwrap_or_default();
    match extra {
        Extra::Refuse if beyond.iter().any(|b| *b != b'0') => return None,
        Extra::Round if beyond.first().is_some_and(|b| *b >= b'5') => out = out.checked_add(1)?,
        _ => {}
    }
    (out <= MOST).then_some(if negative { -out } else { out })
}

/// The sign, the whole part and the decimals: `-1234` at 2 is `-`, `12`, `34`.
pub fn digits(units: i64, scale: u32) -> (&'static str, String, String) {
    let sign = if units < 0 { "-" } else { "" };
    let width = scale as usize + 1;
    let all = format!("{:0>width$}", units.unsigned_abs());
    let (whole, part) = all.split_at(all.len() - scale as usize);
    (sign, whole.to_string(), part.to_string())
}

/// As a float, to go on counting with what a template rounds.
pub fn major(units: i64, scale: u32) -> f64 {
    units as f64 / 10f64.powi(scale as i32)
}
