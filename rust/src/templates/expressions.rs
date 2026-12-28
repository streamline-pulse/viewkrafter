//! The expressions of templates, read as `packages/templates/lib/expressions.ts` reads them.
//! Nothing is evaluated here: an expression reads, or the reason it does not is told.

/// Deeper than anyone writes: what goes past it was made to exhaust who reads it.
const DEEPEST: usize = 100;

/// Names no expression reads or sets: they lead to code made of text, out of the screen of the
/// component, or write HTML as is.
const FORBIDDEN: [&str; 25] = [
    "constructor",
    "__proto__",
    "prototype",
    "__defineGetter__",
    "__defineSetter__",
    "__lookupGetter__",
    "__lookupSetter__",
    "ownerDocument",
    "defaultView",
    "getRootNode",
    "composedPath",
    "contentWindow",
    "contentDocument",
    "innerHTML",
    "outerHTML",
    "insertAdjacentHTML",
    "setHTMLUnsafe",
    "parseHTMLUnsafe",
    "createContextualFragment",
    "srcdoc",
    "setAttribute",
    "setAttributeNS",
    "setAttributeNode",
    "setAttributeNodeNS",
    "execCommand",
];
/// How the renderer of the browser tells its own values.
const OF_THE_RENDERER: [&str; 2] = ["_$litType$", "_$litDirective$"];

const OPERATORS: [&str; 32] = [
    "===", "!==", "...", "?.", "??", "=>", "==", "!=", "<=", ">=", "&&", "||", "+", "-", "*", "/",
    "%", "<", ">", "!", "?", ":", ".", ",", "(", ")", "[", "]", "{", "}", "=", ";",
];

fn forbidden() -> impl Iterator<Item = &'static str> {
    FORBIDDEN.into_iter().chain(OF_THE_RENDERER)
}

/// Whether a template may not write the attribute or the property `name` of an element.
pub fn refused_name(name: &str) -> bool {
    let plain = name.replace('-', "").to_lowercase();
    let handler = name.len() > 2
        && name.is_char_boundary(2)
        && name[..2].eq_ignore_ascii_case("on")
        && name[2..].chars().all(|c| c.is_ascii_alphabetic());
    handler || (plain != "srcdoc" && forbidden().any(|f| f.to_lowercase() == plain))
}

/// Whether a browser would run the address, as it reads it: spaces and control characters aside.
pub fn runs_code(address: &str) -> bool {
    let start: String = address.chars().filter(|c| *c > ' ').take(11).collect();
    start.eq_ignore_ascii_case("javascript:")
}

/// What JavaScript takes for a blank.
pub fn is_blank(c: char) -> bool {
    (c.is_whitespace() && c != '\u{85}') || c == '\u{feff}'
}

/// Reads an expression, or says why it does not read.
pub fn read(source: &str) -> Result<(), String> {
    parse(&Source::of(source)).map(|_| ())
}

/// Reads the name of a place (`state.name`), or says why nothing can be kept there.
pub fn read_place(source: &str) -> Result<(), String> {
    match parse(&Source::of(source))? {
        Kind::Place => Ok(()),
        _ => Err(format!("cannot assign in {source}")),
    }
}

struct Source {
    chars: Vec<char>,
    text: String,
}

impl Source {
    fn of(text: &str) -> Self {
        Self {
            chars: text.chars().collect(),
            text: text.to_string(),
        }
    }

    fn unterminated(&self) -> String {
        format!("unterminated string in {}", self.text)
    }

    fn too_deep(&self) -> String {
        let start: String = self.chars.iter().take(80).collect();
        format!("it nests too deep: {start}")
    }

    fn sees(&self, at: usize, what: &str) -> bool {
        what.chars()
            .enumerate()
            .all(|(i, c)| self.chars.get(at + i) == Some(&c))
    }
}

/// What the grammar asks of an expression already read.
#[derive(Debug, Clone, PartialEq)]
enum Kind {
    /// A name or a member: something can be kept there.
    Place,
    Text(String),
    Other,
}

#[derive(Debug, Clone, PartialEq)]
enum Token {
    Number(String),
    Text(String),
    /// A text between backquotes that holds expressions, read already.
    Filled,
    Name(String),
    Operator(&'static str),
}

impl Token {
    fn written(&self) -> &str {
        match self {
            Self::Number(v) | Self::Text(v) | Self::Name(v) => v,
            Self::Filled => "`",
            Self::Operator(v) => v,
        }
    }
}

fn allowed(name: &str) -> Result<(), String> {
    match forbidden().any(|f| f == name) {
        true => Err(format!("{name} is not readable")),
        false => Ok(()),
    }
}

fn parse(source: &Source) -> Result<Kind, String> {
    let mut reader = Reader {
        tokens: tokens(source)?,
        i: 0,
        source,
        depth: 0,
    };
    let kind = reader.sequence()?;
    match reader.tokens.get(reader.i) {
        Some(t) => Err(format!("unexpected {} in {}", t.written(), source.text)),
        None => Ok(kind),
    }
}

/// The character written at `at`, after its backslash, and where the text goes on.
fn escaped(source: &Source, at: usize) -> (Option<char>, usize) {
    let hex = |from: usize, most: usize| -> String {
        source.chars[from.min(source.chars.len())..]
            .iter()
            .take(most)
            .take_while(|c| c.is_ascii_hexdigit())
            .collect()
    };
    let coded = |digits: &str| {
        let code = u32::from_str_radix(digits, 16).unwrap_or_default();
        Some(char::from_u32(code).unwrap_or('\u{fffd}'))
    };
    match source.chars.get(at) {
        Some('u' | 'U') => {
            let digits = hex(at + 1, 4);
            if digits.len() == 4 {
                return (coded(&digits), at + 5);
            }
            if source.chars.get(at + 1) == Some(&'{') {
                let digits = hex(at + 2, 5);
                let end = at + 2 + digits.len();
                if !digits.is_empty() && source.chars.get(end) == Some(&'}') {
                    return (coded(&digits), end + 1);
                }
            }
        }
        Some('x' | 'X') => {
            let digits = hex(at + 1, 2);
            if digits.len() == 2 {
                return (coded(&digits), at + 3);
            }
        }
        _ => {}
    }
    let c = source.chars.get(at).map(|c| match c {
        'n' => '\n',
        't' => '\t',
        'r' => '\r',
        'b' => '\u{8}',
        'f' => '\u{c}',
        'v' => '\u{b}',
        '0' => '\0',
        c => *c,
    });
    (c, at + 1)
}

/// Reads the text that opens at `at`, with what `${…}` holds in it, and gives where it ends.
fn text(source: &Source, at: usize) -> Result<(Token, usize), String> {
    let quote = source.chars[at];
    let mut said = String::new();
    let mut filled = false;
    let mut i = at + 1;
    while i < source.chars.len() && source.chars[i] != quote {
        if source.chars[i] == '\\' {
            let (c, next) = escaped(source, i + 1);
            said.extend(c);
            i = next;
        } else if quote == '`' && source.sees(i, "${") {
            let end = closing(source, i + 2, 0)?;
            let inside: String = source.chars[i + 2..end].iter().collect();
            parse(&Source::of(&inside))?;
            filled = true;
            i = end + 1;
        } else {
            said.push(source.chars[i]);
            i += 1;
        }
    }
    if i >= source.chars.len() {
        return Err(source.unterminated());
    }
    Ok(match filled {
        true => (Token::Filled, i + 1),
        false => (Token::Text(said), i + 1),
    })
}

/// Where the brace opened before `at` closes; `depth` counts the texts it stands in.
fn closing(source: &Source, at: usize, depth: usize) -> Result<usize, String> {
    let mut open = 1;
    let mut i = at;
    while i < source.chars.len() {
        match source.chars[i] {
            '"' | '\'' | '`' if depth >= DEEPEST => return Err(source.too_deep()),
            '"' | '\'' | '`' => i = text_end(source, i, depth + 1)?,
            '{' => open += 1,
            '}' => {
                open -= 1;
                if open == 0 {
                    return Ok(i);
                }
            }
            _ => {}
        }
        i += 1;
    }
    Err(source.unterminated())
}

/// Where the text that opens at `at` closes, what it holds left unread.
fn text_end(source: &Source, at: usize, depth: usize) -> Result<usize, String> {
    let quote = source.chars[at];
    let mut i = at + 1;
    while i < source.chars.len() {
        if source.chars[i] == quote {
            return Ok(i);
        }
        if source.chars[i] == '\\' {
            i += 1;
        } else if quote == '`' && source.sees(i, "${") {
            i = closing(source, i + 2, depth)?;
        }
        i += 1;
    }
    Err(source.unterminated())
}

fn tokens(source: &Source) -> Result<Vec<Token>, String> {
    let chars = &source.chars;
    let mut out = vec![];
    let mut i = 0;
    let digits = |mut at: usize| {
        while chars.get(at).is_some_and(char::is_ascii_digit) {
            at += 1;
        }
        at
    };
    while i < chars.len() {
        let c = chars[i];
        if is_blank(c) {
            i += 1;
            continue;
        }
        let digit = |at: usize| chars.get(at).is_some_and(char::is_ascii_digit);
        if digit(i) || (c == '.' && digit(i + 1)) {
            let mut end = digits(i);
            if chars.get(end) == Some(&'.') {
                end = digits(end + 1);
            }
            if matches!(chars.get(end), Some('e' | 'E')) {
                let signed = usize::from(matches!(chars.get(end + 1), Some('+' | '-')));
                if digit(end + 1 + signed) {
                    end = digits(end + 1 + signed);
                }
            }
            out.push(Token::Number(chars[i..end].iter().collect()));
            i = end;
        } else if matches!(c, '"' | '\'' | '`') {
            let (token, end) = text(source, i)?;
            out.push(token);
            i = end;
        } else if c.is_ascii_alphabetic() || c == '_' || c == '$' {
            let name: String = chars[i..]
                .iter()
                .take_while(|c| c.is_ascii_alphanumeric() || matches!(c, '_' | '$'))
                .collect();
            i += name.len();
            out.push(Token::Name(name));
        } else {
            let op = OPERATORS
                .into_iter()
                .find(|o| source.sees(i, o))
                .ok_or_else(|| format!("unexpected {c} in {}", source.text))?;
            out.push(Token::Operator(op));
            i += op.len();
        }
    }
    Ok(out)
}

fn rank(op: &str) -> Option<u8> {
    Some(match op {
        "??" => 1,
        "||" => 2,
        "&&" => 3,
        "==" | "!=" | "===" | "!==" => 4,
        "<" | ">" | "<=" | ">=" => 5,
        "+" | "-" => 6,
        "*" | "/" | "%" => 7,
        _ => return None,
    })
}

struct Reader<'s> {
    tokens: Vec<Token>,
    i: usize,
    source: &'s Source,
    depth: usize,
}

impl Reader<'_> {
    fn sees_at(&self, at: usize, op: &str) -> bool {
        matches!(self.tokens.get(at), Some(Token::Operator(o)) if *o == op)
    }

    fn eat(&mut self, op: &str) -> bool {
        let seen = self.sees_at(self.i, op);
        self.i += usize::from(seen);
        seen
    }

    fn expect(&mut self, op: &str) -> Result<(), String> {
        match self.eat(op) {
            true => Ok(()),
            false => Err(format!("expected {op} in {}", self.source.text)),
        }
    }

    fn next(&mut self) -> Result<Token, String> {
        let token = self.tokens.get(self.i).cloned();
        self.i += 1;
        token.ok_or_else(|| format!("unexpected end of {}", self.source.text))
    }

    fn deeper<T>(
        &mut self,
        read: impl FnOnce(&mut Self) -> Result<T, String>,
    ) -> Result<T, String> {
        if self.depth >= DEEPEST {
            return Err(self.source.too_deep());
        }
        self.depth += 1;
        let out = read(self);
        self.depth -= 1;
        out
    }

    fn sequence(&mut self) -> Result<Kind, String> {
        let mut kind = self.assignment()?;
        while self.eat(";") || self.eat(",") {
            if self.i >= self.tokens.len() {
                break;
            }
            self.assignment()?;
            kind = Kind::Other;
        }
        Ok(kind)
    }

    fn assignment(&mut self) -> Result<Kind, String> {
        self.deeper(|r| {
            if r.arrow()? {
                r.assignment()?;
                return Ok(Kind::Other);
            }
            let left = r.conditional()?;
            if !r.eat("=") {
                return Ok(left);
            }
            if left != Kind::Place {
                return Err(format!("cannot assign in {}", r.source.text));
            }
            r.assignment()?;
            Ok(Kind::Other)
        })
    }

    /// Reads what an arrow takes and its `=>`; false, and nothing read, when no arrow starts here.
    fn arrow(&mut self) -> Result<bool, String> {
        let name = |at: usize| match self.tokens.get(at) {
            Some(Token::Name(name)) => Some(name.as_str()),
            _ => None,
        };
        if let Some(first) = name(self.i) {
            if self.sees_at(self.i + 1, "=>") {
                allowed(first)?;
                self.i += 2;
                return Ok(true);
            }
        }
        if !self.sees_at(self.i, "(") {
            return Ok(false);
        }
        let mut at = self.i + 1;
        while let Some(found) = name(at) {
            allowed(found)?;
            at += 1;
            if !self.sees_at(at, ",") {
                break;
            }
            at += 1;
        }
        if !self.sees_at(at, ")") || !self.sees_at(at + 1, "=>") {
            return Ok(false);
        }
        self.i = at + 2;
        Ok(true)
    }

    fn conditional(&mut self) -> Result<Kind, String> {
        let test = self.binary(1)?;
        if !self.eat("?") {
            return Ok(test);
        }
        self.assignment()?;
        self.expect(":")?;
        self.assignment()?;
        Ok(Kind::Other)
    }

    fn binary(&mut self, least: u8) -> Result<Kind, String> {
        let mut left = self.unary()?;
        loop {
            let found = match self.tokens.get(self.i) {
                Some(Token::Operator(op)) => rank(op).filter(|r| *r >= least),
                _ => None,
            };
            let Some(found) = found else {
                return Ok(left);
            };
            self.i += 1;
            self.binary(found + 1)?;
            left = Kind::Other;
        }
    }

    fn unary(&mut self) -> Result<Kind, String> {
        let op = match self.tokens.get(self.i) {
            Some(Token::Operator(op)) => ["!", "-", "+"].contains(op),
            Some(Token::Name(name)) => name == "typeof",
            _ => false,
        };
        if !op {
            let first = self.primary()?;
            return self.postfix(first);
        }
        self.i += 1;
        self.deeper(Self::unary)?;
        Ok(Kind::Other)
    }

    fn postfix(&mut self, mut kind: Kind) -> Result<Kind, String> {
        loop {
            let optional = self.eat("?.");
            if self.eat("(") {
                self.list(")")?;
                kind = Kind::Other;
            } else if self.eat("[") {
                self.key()?;
                self.expect("]")?;
                kind = Kind::Place;
            } else if optional || self.eat(".") {
                match self.next()? {
                    Token::Name(name) => allowed(&name)?,
                    _ => return Err(format!("expected a name in {}", self.source.text)),
                }
                kind = Kind::Place;
            } else {
                return Ok(kind);
            }
        }
    }

    /// The name of a member between brackets: one that is written out is judged now.
    fn key(&mut self) -> Result<(), String> {
        match self.assignment()? {
            Kind::Text(name) => allowed(&name),
            _ => Ok(()),
        }
    }

    /// What stands between commas, up to `end`.
    fn list(&mut self, end: &str) -> Result<(), String> {
        while !self.eat(end) {
            self.assignment()?;
            if self.eat(",") {
                continue;
            }
            return self.expect(end);
        }
        Ok(())
    }

    fn primary(&mut self) -> Result<Kind, String> {
        let token = self.next()?;
        match &token {
            Token::Number(_) | Token::Filled => Ok(Kind::Other),
            Token::Text(said) => Ok(Kind::Text(said.clone())),
            Token::Name(name) if ["true", "false", "null", "undefined"].contains(&&**name) => {
                Ok(Kind::Other)
            }
            Token::Name(name) => allowed(name).map(|()| Kind::Place),
            Token::Operator("(") => {
                let inner = self.sequence()?;
                self.expect(")")?;
                Ok(inner)
            }
            Token::Operator("[") => self.list("]").map(|()| Kind::Other),
            Token::Operator("{") => self.record().map(|()| Kind::Other),
            Token::Operator(op) => Err(format!("unexpected {op} in {}", self.source.text)),
        }
    }

    fn record(&mut self) -> Result<(), String> {
        while !self.eat("}") {
            if self.eat("[") {
                self.key()?;
                self.expect("]")?;
                self.expect(":")?;
                self.assignment()?;
            } else {
                let word = self.next()?;
                if matches!(word, Token::Operator(_) | Token::Filled) {
                    return Err(format!("bad key in {}", self.source.text));
                }
                if !matches!(word, Token::Number(_)) {
                    allowed(word.written())?;
                }
                if self.eat(":") {
                    self.assignment()?;
                } else if !matches!(word, Token::Name(_)) {
                    return Err(format!("expected : in {}", self.source.text));
                }
            }
            if self.eat(",") {
                continue;
            }
            return self.expect("}");
        }
        Ok(())
    }
}
