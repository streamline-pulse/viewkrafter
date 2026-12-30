//! What looks most like what was looked for: a mistake is often one letter.

/// The one of `names` closest to `wanted`, when it is close enough to be what was meant.
pub(crate) fn closest<'n>(
    wanted: &str,
    names: impl IntoIterator<Item = &'n str>,
) -> Option<String> {
    let far = (wanted.chars().count() / 3).max(1);
    names
        .into_iter()
        .map(|n| (distance(n, wanted), n))
        .filter(|(d, n)| *d <= far && *n != wanted)
        .min()
        .map(|(_, n)| n.to_string())
}

/// How many letters change between two words.
pub(crate) fn distance(a: &str, b: &str) -> usize {
    let b: Vec<char> = b.chars().collect();
    let mut row: Vec<usize> = (0..=b.len()).collect();
    for (i, x) in a.chars().enumerate() {
        let mut corner = row[0];
        row[0] = i + 1;
        for (j, y) in b.iter().enumerate() {
            let cost = corner + usize::from(x != *y);
            corner = row[j + 1];
            row[j + 1] = cost.min(corner + 1).min(row[j] + 1);
        }
    }
    row[b.len()]
}
