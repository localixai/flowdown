//! Numbers as JavaScript writes and reads them, since a reply's expressions are JavaScript's and
//! a page draws them so: `String(n)` (the shortest digits that read back as `n`, written out to
//! 21 digits and in exponent form past them), `toFixed` and `toPrecision` (rounded half up on the
//! number's exact value, as the specification says), and `Number(text)`.

use crate::text::is_space;

/// Digits enough to write any double exactly: its exact value has at most 1,074 after the point.
const EXACT: usize = 1100;

/// `n` as `String(n)` writes it.
pub(crate) fn js(n: f64) -> String {
    if n.is_nan() {
        return "NaN".into();
    }
    if n.is_infinite() {
        return if n > 0.0 { "Infinity" } else { "-Infinity" }.into();
    }
    if n == 0.0 {
        return "0".into();
    }
    let sign = if n < 0.0 { "-" } else { "" };
    let (digits, point) = shortest(n.abs());
    format!("{sign}{}", laid_out(&digits, point))
}

/// The shortest digits that read back as `x` (positive, finite), and where the point stands:
/// `x` is `0.digits × 10^point`.
fn shortest(x: f64) -> (String, i64) {
    split_exponent(&format!("{x:e}"))
}

/// `d.ddde±x` as its digits and the point's place, `0.dddd × 10^(x + 1)`.
fn split_exponent(written: &str) -> (String, i64) {
    let (mantissa, exponent) = written.split_once('e').unwrap_or((written, "0"));
    let digits: String = mantissa.chars().filter(char::is_ascii_digit).collect();
    let exponent: i64 = exponent.parse().unwrap_or(0);
    (digits, exponent + 1)
}

/// Digits and the point's place laid out as ECMAScript's Number::toString lays them out.
fn laid_out(digits: &str, point: i64) -> String {
    let count = i64::try_from(digits.len()).unwrap_or(i64::MAX);
    if count <= point && point <= 21 {
        let zeros = usize::try_from(point - count).unwrap_or(0);
        return format!("{digits}{}", "0".repeat(zeros));
    }
    if 0 < point && point <= 21 {
        let at = usize::try_from(point).unwrap_or(0);
        let (whole, part) = digits.split_at(at.min(digits.len()));
        return format!("{whole}.{part}");
    }
    if -6 < point && point <= 0 {
        let zeros = usize::try_from(-point).unwrap_or(0);
        return format!("0.{}{digits}", "0".repeat(zeros));
    }
    let exponent = point - 1;
    let sign = if exponent < 0 { '-' } else { '+' };
    let mut chars = digits.chars();
    let first = chars.next().unwrap_or('0');
    let rest: String = chars.collect();
    if rest.is_empty() {
        format!("{first}e{sign}{}", exponent.abs())
    } else {
        format!("{first}.{rest}e{sign}{}", exponent.abs())
    }
}

/// Decimal digits rounded half up: `digits` cut to `keep`, one added at the last kept digit when
/// the first one cut is 5 or more. True when the carry made the digits one longer (`999` → `1000`).
fn rounded(digits: &str, keep: usize) -> (String, bool) {
    let mut kept: Vec<u8> = digits.bytes().take(keep).collect();
    while kept.len() < keep {
        kept.push(b'0');
    }
    let up = digits.as_bytes().get(keep).is_some_and(|d| *d >= b'5');
    if !up {
        return (String::from_utf8_lossy(&kept).into_owned(), false);
    }
    for digit in kept.iter_mut().rev() {
        if *digit == b'9' {
            *digit = b'0';
        } else {
            *digit += 1;
            return (String::from_utf8_lossy(&kept).into_owned(), false);
        }
    }
    kept.insert(0, b'1');
    (String::from_utf8_lossy(&kept).into_owned(), true)
}

/// `x.toFixed(places)`: `places` digits after the point, rounded half up on the exact value;
/// a number of 10^21 or more is written as `String(x)` writes it.
pub(crate) fn to_fixed(x: f64, places: usize) -> String {
    if x.is_nan() {
        return "NaN".into();
    }
    if x.abs() >= 1e21 || x.is_infinite() {
        return js(x);
    }
    let sign = if x < 0.0 { "-" } else { "" };
    let exact = format!("{:.EXACT$}", x.abs());
    let (whole, part) = exact.split_once('.').unwrap_or((&exact, ""));
    let digits = format!("{whole}{part}");
    let (mut kept, _) = rounded(&digits, whole.len() + places);
    if places == 0 {
        return format!("{sign}{}", trimmed(&kept));
    }
    let at = kept.len() - places;
    let fraction = kept.split_off(at);
    format!("{sign}{}.{fraction}", trimmed(&kept))
}

/// Whole digits without the zeros they lead with, one zero kept.
fn trimmed(whole: &str) -> &str {
    let cut = whole.trim_start_matches('0');
    if cut.is_empty() { "0" } else { cut }
}

/// `Number(x.toPrecision(digits))`: `x` rounded half up to `digits` significant digits.
pub(crate) fn to_precision(x: f64, digits: usize) -> f64 {
    if !x.is_finite() || x == 0.0 {
        return x;
    }
    let (exact, point) = split_exponent(&format!("{:.EXACT$e}", x.abs()));
    let (kept, longer) = rounded(&exact, digits);
    let point = if longer { point + 1 } else { point };
    let sign = if x < 0.0 { "-" } else { "" };
    format!("{sign}0.{kept}e{point}").parse().unwrap_or(x)
}

/// `Number(text)`: the decimal, hexadecimal, octal or binary number `text` writes between its
/// spaces, 0 for none at all, NaN for anything else.
pub(crate) fn parse_js(text: &str) -> f64 {
    let text = text.trim_matches(is_space);
    if text.is_empty() {
        return 0.0;
    }
    for (prefix, radix) in [
        ("0x", 16),
        ("0X", 16),
        ("0o", 8),
        ("0O", 8),
        ("0b", 2),
        ("0B", 2),
    ] {
        if let Some(rest) = text.strip_prefix(prefix) {
            return in_radix(rest, radix);
        }
    }
    let (sign, unsigned) = match text.as_bytes().first() {
        Some(b'-') => (-1.0, text.get(1..).unwrap_or("")),
        Some(b'+') => (1.0, text.get(1..).unwrap_or("")),
        _ => (1.0, text),
    };
    if unsigned == "Infinity" {
        return sign * f64::INFINITY;
    }
    if !decimal(unsigned) {
        return f64::NAN;
    }
    unsigned.parse::<f64>().map_or(f64::NAN, |n| sign * n)
}

/// Whether `text` is a decimal literal: digits with a point somewhere (or none), then an exponent.
fn decimal(text: &str) -> bool {
    let (mantissa, exponent) = match text.find(['e', 'E']) {
        Some(at) => (text.get(..at).unwrap_or(""), text.get(at + 1..)),
        None => (text, None),
    };
    let (whole, part) = mantissa.split_once('.').unwrap_or((mantissa, ""));
    let digits = |s: &str| s.bytes().all(|b| b.is_ascii_digit());
    let mantissa_ok = digits(whole) && digits(part) && !(whole.is_empty() && part.is_empty());
    let exponent_ok = exponent.is_none_or(|e| {
        let e = e.strip_prefix(['+', '-']).unwrap_or(e);
        !e.is_empty() && digits(e)
    });
    mantissa_ok && exponent_ok
}

/// Digits of `radix`, NaN when there are none or one is not of it.
fn in_radix(digits: &str, radix: u32) -> f64 {
    if digits.is_empty() {
        return f64::NAN;
    }
    let mut value = 0.0_f64;
    for c in digits.chars() {
        match c.to_digit(radix) {
            Some(d) => value = value * f64::from(radix) + f64::from(d),
            None => return f64::NAN,
        }
    }
    value
}

/// `x` as a whole number of places for `toFixed`: JavaScript's ToIntegerOrInfinity, NaN as 0.
pub(crate) fn places(x: f64) -> Option<usize> {
    let whole = if x.is_nan() { 0.0 } else { x.trunc() };
    (0.0..=100.0)
        .contains(&whole)
        .then(|| index(whole))
        .flatten()
}

/// A whole, non-negative number as an index; none for any other.
#[expect(
    clippy::cast_possible_truncation,
    clippy::cast_sign_loss,
    reason = "checked first: whole, not negative and below 2^53, so the cast is exact"
)]
pub(crate) fn index(x: f64) -> Option<usize> {
    (x >= 0.0 && x.fract() == 0.0 && x < 9_007_199_254_740_992.0).then_some(x as usize)
}

/// A count as a number.
#[expect(
    clippy::cast_precision_loss,
    reason = "lists and texts are capped far below 2^53, where the cast is exact"
)]
pub(crate) fn count(n: usize) -> f64 {
    n as f64
}

#[cfg(test)]
#[path = "number_tests.rs"]
mod tests;
