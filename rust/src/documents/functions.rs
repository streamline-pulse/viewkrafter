//! The functions a document may call: a closed catalogue, the same everywhere.

use serde_json::Value as Json;
use time::format_description::well_known::Rfc3339;
use time::macros::format_description;

use super::money::{self, units, Extra};
use super::values::{as_number, equal, holds, number, text, Scope, Val};
use super::Halt;

pub const NAMES: [&str; 19] = [
    "number", "currency", "date", "datetime", "upper", "lower", "trim", "qr", "image", "eq",
    "json", "html", "len", "join", "sum", "round", "today", "now", "default",
];

/// A QR code as `<svg>`, to stand inside a page.
pub fn qr_svg(payload: &str) -> Result<String, String> {
    let code = qrcode::QrCode::new(payload.as_bytes()).map_err(|e| e.to_string())?;
    let svg = code
        .render::<qrcode::render::svg::Color>()
        .min_dimensions(160, 160)
        .quiet_zone(true)
        .build();
    // The declaration of a file has no place inside a page.
    Ok(match svg.find("<svg") {
        Some(at) => svg[at..].to_string(),
        None => svg,
    })
}

fn moment(raw: &str) -> Option<(time::Date, Option<time::Time>)> {
    let raw = raw.trim();
    if let Ok(at) = time::OffsetDateTime::parse(raw, &Rfc3339) {
        return Some((at.date(), Some(at.time())));
    }
    let spaced = format_description!("[year]-[month]-[day] [hour]:[minute]:[second]");
    if let Ok(at) = time::PrimitiveDateTime::parse(raw, spaced) {
        return Some((at.date(), Some(at.time())));
    }
    let day = raw.get(..10).unwrap_or(raw);
    let day = time::Date::parse(day, format_description!("[year]-[month]-[day]")).ok()?;
    Some((day, None))
}

pub fn call(name: &str, mut args: Vec<Val>, scope: &Scope) -> Result<Val, Halt> {
    let said = |s: String| Ok(Val::Json(Json::String(s)));
    let plain = |at: usize| args.get(at).cloned().map(Val::into_json);
    // These take what is not there.
    match name {
        "eq" => {
            let (Some(a), Some(b)) = (plain(0), plain(1)) else {
                return Err("eq compares two values".into());
            };
            return Ok(Val::Json(Json::Bool(equal(&a, &b))));
        }
        "json" => return said(plain(0).unwrap_or_default().to_string()),
        "len" => {
            let count = match plain(0) {
                Some(Json::Array(items)) => items.len(),
                Some(Json::Object(map)) => map.len(),
                Some(Json::String(s)) => s.chars().count(),
                _ => 0,
            };
            return Ok(Val::Json(count.into()));
        }
        "today" => return said(scope.now.date().to_string()),
        "now" => return said(scope.now.format(&Rfc3339).map_err(|e| e.to_string())?),
        "default" => {
            let mut given = args.into_iter();
            let first = given.next().unwrap_or(Val::NOTHING);
            return Ok(match first.holds() {
                true => first,
                false => given.next().unwrap_or(Val::NOTHING),
            });
        }
        _ => {}
    }
    // The others print or count their first value: it must be there.
    let second = plain(1);
    let third = plain(2);
    let decimals = || second.as_ref().and_then(Json::as_u64).unwrap_or(0).min(6);
    if args.is_empty() {
        return Err(format!("{name} needs a value").into());
    }
    let first = args.swap_remove(0);
    let first = match first {
        Val::Absent(path) if scope.strict => {
            let mut halt = Halt::missing(&path);
            halt.message = format!("{name}: {}", halt.message);
            return Err(halt);
        }
        other => other.into_json(),
    };
    match name {
        "number" => match as_number(&first) {
            Some(n) => said(scope.language.number(n, decimals() as usize)),
            None if first.is_null() => said(String::new()),
            None => Err(format!("number needs a number, not {first}").into()),
        },
        "currency" => {
            let refused = || Halt::from(format!("currency needs an amount, not {first}"));
            let Some(float) = as_number(&first) else {
                return match first.is_null() {
                    true => said(String::new()),
                    false => Err(refused()),
                };
            };
            let code = match second {
                Some(Json::String(c)) if !c.trim().is_empty() => c.trim().to_ascii_uppercase(),
                _ => scope.currency.clone(),
            };
            if code.is_empty() {
                return Err("currency needs the code of a currency".into());
            }
            // What a record keeps says its own scale: it is written as it was counted.
            let scale = third.and_then(|s| s.as_u64());
            let scale = scale.map_or_else(|| money::scale(&code), |s| s.min(6) as u32);
            let amount = match units(&text(&first), scale, Extra::Round) {
                Some(units) => {
                    let (sign, whole, part) = money::digits(units, scale);
                    scope.language.figure(sign, &whole, &part)
                }
                // Too large to be told digit by digit.
                None => scope.language.number(float, scale as usize),
            };
            said(format!("{amount}\u{a0}{code}"))
        }
        "date" | "datetime" => {
            if first.is_null() {
                return said(String::new());
            }
            let raw = text(&first);
            let (day, at) = moment(&raw).ok_or_else(|| format!("{raw:?} is not a date"))?;
            let style = second.map(|s| text(&s)).unwrap_or_default();
            let mut out = scope.language.day(day, &style)?;
            if name == "datetime" {
                let at = at.unwrap_or(time::Time::MIDNIGHT);
                out.push_str(&format!(" {:02}:{:02}", at.hour(), at.minute()));
            }
            said(out)
        }
        "upper" => said(text(&first).to_uppercase()),
        "lower" => said(text(&first).to_lowercase()),
        "trim" => said(text(&first).trim().to_string()),
        "qr" => Ok(Val::Markup(match text(&first) {
            nothing if nothing.is_empty() => nothing,
            payload => qr_svg(&payload)?,
        })),
        "image" => Ok(match holds(&first) {
            true => Val::Image(scope.pictures.ask(first)),
            false => Val::NOTHING,
        }),
        "html" => Ok(Val::Markup(text(&first))),
        "join" => {
            let between = second.map_or_else(|| ", ".into(), |s| text(&s));
            let items = match first {
                Json::Array(items) => items,
                Json::Null => vec![],
                other => vec![other],
            };
            let parts: Vec<String> = items.iter().map(text).filter(|t| !t.is_empty()).collect();
            said(parts.join(&between))
        }
        "sum" => {
            let field = second.map(|f| text(&f));
            let items = first.as_array().map_or(&[][..], Vec::as_slice);
            let added = items.iter().filter_map(|i| match &field {
                Some(f) => i.get(f).and_then(as_number),
                None => as_number(i),
            });
            Ok(Val::Json(number(total(added))))
        }
        "round" => {
            let decimals = second.and_then(|d| d.as_i64()).unwrap_or(0).clamp(0, 6) as u32;
            let n = as_number(&first).map(|n| rounded(n, decimals));
            Ok(n.map_or(Val::NOTHING, |n| Val::Json(number(n))))
        }
        other => Err(format!("{other} is not a function of documents").into()),
    }
}

/// Half away from zero, on the digits as they are written: `1.005` is `1.01`.
fn rounded(n: f64, decimals: u32) -> f64 {
    match units(&n.to_string(), decimals, Extra::Round) {
        Some(units) => money::major(units, decimals),
        // Too large for its decimals to be told apart.
        None => n.round(),
    }
}

/// The total of numbers as they are written: `0.1 + 0.2` is `0.3`.
fn total(numbers: impl Iterator<Item = f64> + Clone) -> f64 {
    const FINEST: u32 = 9;
    let exact = |n: f64| -> Option<i128> {
        let written = n.to_string();
        let (scale, units) = (0..=FINEST)
            .find_map(|scale| Some((scale, units(&written, scale, Extra::Refuse)?)))?;
        Some(i128::from(units) * 10i128.pow(FINEST - scale))
    };
    let sum = numbers
        .clone()
        .try_fold(0i128, |sum, n| sum.checked_add(exact(n)?));
    let Some(sum) = sum else {
        return numbers.sum();
    };
    let (sign, unit) = (if sum < 0 { "-" } else { "" }, 10u128.pow(FINEST));
    let sum = sum.unsigned_abs();
    let written = format!("{sign}{}.{:09}", sum / unit, sum % unit);
    written.parse().unwrap_or_default()
}
