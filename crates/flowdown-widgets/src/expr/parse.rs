//! An expression's tokens read into a tree, by precedence climbing: `?:` over the binary
//! operators, over `!`, `-` and `+`, over member access and calls. The source is capped, and so
//! is how deep it nests (templates inside templates counted), so any text reads in time and stack
//! that grow with it.

use std::sync::Arc;

use super::token::{Token, TplPart, tokens};
use super::{Binary, Entry, Expr, Item, Lit, Mistake, Part, Unary};
use crate::text::len16;

/// The longest expression read, in UTF-16 units: an attribute, not a program.
const MAX_SOURCE: usize = 4000;
/// How deep an expression may nest.
const MAX_DEPTH: usize = 64;

/// `src` read as an expression.
pub(crate) fn parse(src: &str) -> Result<Expr, Mistake> {
    parse_at(src, 0)
}

/// `src` read as an expression nested `outer` deep in templates.
fn parse_at(src: &str, outer: usize) -> Result<Expr, Mistake> {
    if len16(src) > MAX_SOURCE {
        return Err(Mistake);
    }
    let mut reader = Reader {
        toks: tokens(src)?,
        pos: 0,
        depth: outer,
    };
    let expr = reader.expr()?;
    if reader.pos < reader.toks.len() {
        return Err(Mistake);
    }
    Ok(expr)
}

struct Reader {
    toks: Vec<Token>,
    pos: usize,
    depth: usize,
}

impl Reader {
    fn peek(&self, ahead: usize) -> Option<&Token> {
        self.toks.get(self.pos + ahead)
    }

    fn is_op(&self, op: &str, ahead: usize) -> bool {
        matches!(self.peek(ahead), Some(Token::Op(o)) if o == op)
    }

    fn eat(&mut self, op: &str) -> Result<(), Mistake> {
        if !self.is_op(op, 0) {
            return Err(Mistake);
        }
        self.pos += 1;
        Ok(())
    }

    /// One level deeper, for `body`; a mistake past the limit.
    fn deeper<T>(
        &mut self,
        body: impl FnOnce(&mut Self) -> Result<T, Mistake>,
    ) -> Result<T, Mistake> {
        self.depth += 1;
        if self.depth > MAX_DEPTH {
            return Err(Mistake);
        }
        let out = body(self);
        self.depth -= 1;
        out
    }

    /// Whether an arrow function starts here: `a =>`, or `( … ) =>`.
    fn arrow_ahead(&self) -> bool {
        if matches!(self.peek(0), Some(Token::Id(_))) && self.is_op("=>", 1) {
            return true;
        }
        if !self.is_op("(", 0) {
            return false;
        }
        let mut depth = 0_usize;
        for (j, tok) in self.toks.iter().enumerate().skip(self.pos) {
            match tok {
                Token::Op(o) if o == "(" => depth += 1,
                Token::Op(o) if o == ")" => {
                    depth -= 1;
                    if depth == 0 {
                        return matches!(self.toks.get(j + 1), Some(Token::Op(o)) if o == "=>");
                    }
                }
                Token::Num(_) | Token::Id(_) | Token::Str(_) | Token::Tpl(_) | Token::Op(_) => {}
            }
        }
        false
    }

    fn expr(&mut self) -> Result<Expr, Mistake> {
        self.deeper(|r| {
            if r.arrow_ahead() {
                return r.arrow();
            }
            let test = r.binary(0)?;
            if !r.is_op("?", 0) {
                return Ok(test);
            }
            r.pos += 1;
            let yes = r.expr()?;
            r.eat(":")?;
            let no = r.expr()?;
            Ok(Expr::Cond(Box::new(test), Box::new(yes), Box::new(no)))
        })
    }

    fn arrow(&mut self) -> Result<Expr, Mistake> {
        let mut params = vec![];
        if let Some(Token::Id(name)) = self.peek(0) {
            params.push(name.clone());
            self.pos += 1;
        } else {
            self.eat("(")?;
            while !self.is_op(")", 0) {
                match self.toks.get(self.pos) {
                    Some(Token::Id(name)) => params.push(name.clone()),
                    _ => return Err(Mistake),
                }
                self.pos += 1;
                if self.is_op(",", 0) {
                    self.pos += 1;
                }
            }
            self.eat(")")?;
        }
        self.eat("=>")?;
        let body = self.expr()?;
        Ok(Expr::Fn(Arc::new(params), Arc::new(body)))
    }

    fn binary(&mut self, min: u8) -> Result<Expr, Mistake> {
        let mut a = self.unary()?;
        loop {
            let op = match self.peek(0) {
                Some(Token::Op(o)) => Binary::of(o),
                _ => None,
            };
            let Some((op, prec)) = op.filter(|(_, prec)| *prec > min) else {
                return Ok(a);
            };
            self.pos += 1;
            let b = self.binary(prec)?;
            a = Expr::Bin(op, Box::new(a), Box::new(b));
        }
    }

    fn unary(&mut self) -> Result<Expr, Mistake> {
        let op = match self.peek(0) {
            Some(Token::Op(o)) if o == "!" => Some(Unary::Not),
            Some(Token::Op(o)) if o == "-" => Some(Unary::Minus),
            Some(Token::Op(o)) if o == "+" => Some(Unary::Plus),
            _ => None,
        };
        if let Some(op) = op {
            self.pos += 1;
            return self.deeper(|r| Ok(Expr::Un(op, Box::new(r.unary()?))));
        }
        let primary = self.primary()?;
        self.postfix(primary)
    }

    fn args(&mut self) -> Result<Vec<Expr>, Mistake> {
        let mut out = vec![];
        self.eat("(")?;
        while !self.is_op(")", 0) {
            out.push(self.expr()?);
            if self.is_op(",", 0) {
                self.pos += 1;
            } else if !self.is_op(")", 0) {
                return Err(Mistake);
            }
        }
        self.eat(")")?;
        Ok(out)
    }

    fn postfix(&mut self, mut e: Expr) -> Result<Expr, Mistake> {
        loop {
            if self.is_op(".", 0) || self.is_op("?.", 0) {
                self.pos += 1;
                let Some(Token::Id(name)) = self.toks.get(self.pos) else {
                    return Err(Mistake);
                };
                let key = Expr::Lit(Lit::Text(name.clone()));
                self.pos += 1;
                e = Expr::Get(Box::new(e), Box::new(key));
            } else if self.is_op("[", 0) {
                self.pos += 1;
                let key = self.expr()?;
                self.eat("]")?;
                e = Expr::Get(Box::new(e), Box::new(key));
            } else if self.is_op("(", 0) {
                let args = self.args()?;
                e = Expr::Call(Box::new(e), args);
            } else {
                return Ok(e);
            }
        }
    }

    fn primary(&mut self) -> Result<Expr, Mistake> {
        let tok = std::mem::replace(
            self.toks.get_mut(self.pos).ok_or(Mistake)?,
            Token::Op(String::new()),
        );
        self.pos += 1;
        match tok {
            Token::Num(text) => Ok(Expr::Lit(Lit::Number(crate::number::parse_js(&text)))),
            Token::Str(text) => Ok(Expr::Lit(Lit::Text(text))),
            Token::Tpl(parts) => self.template(parts),
            Token::Id(name) => Ok(match name.as_str() {
                "true" => Expr::Lit(Lit::Bool(true)),
                "false" => Expr::Lit(Lit::Bool(false)),
                "null" | "undefined" => Expr::Lit(Lit::Null),
                _ => Expr::Id(name),
            }),
            Token::Op(op) => match op.as_str() {
                "(" => {
                    let e = self.expr()?;
                    self.eat(")")?;
                    Ok(e)
                }
                "[" => self.list(),
                "{" => self.record(),
                _ => Err(Mistake),
            },
        }
    }

    fn template(&self, parts: Vec<TplPart>) -> Result<Expr, Mistake> {
        let parts = parts.into_iter().map(|part| match part {
            TplPart::Text(text) => Ok(Part::Text(text)),
            TplPart::Source(source) => parse_at(&source, self.depth + 1).map(Part::Expr),
        });
        Ok(Expr::Tpl(parts.collect::<Result<_, _>>()?))
    }

    fn list(&mut self) -> Result<Expr, Mistake> {
        let mut items = vec![];
        while !self.is_op("]", 0) {
            items.push(match self.spread()? {
                Some(e) => Item::Spread(e),
                None => Item::One(self.expr()?),
            });
            if self.is_op(",", 0) {
                self.pos += 1;
            } else if !self.is_op("]", 0) {
                return Err(Mistake);
            }
        }
        self.eat("]")?;
        Ok(Expr::List(items))
    }

    fn record(&mut self) -> Result<Expr, Mistake> {
        let mut entries = vec![];
        while !self.is_op("}", 0) {
            if let Some(e) = self.spread()? {
                entries.push(Entry::Spread(e));
            } else {
                let key = match self.toks.get(self.pos) {
                    Some(Token::Id(k) | Token::Str(k)) => k.clone(),
                    _ => return Err(Mistake),
                };
                self.pos += 1;
                if self.is_op(":", 0) {
                    self.pos += 1;
                    entries.push(Entry::Pair(key, self.expr()?));
                } else {
                    entries.push(Entry::Pair(key.clone(), Expr::Id(key)));
                }
            }
            if self.is_op(",", 0) {
                self.pos += 1;
            } else if !self.is_op("}", 0) {
                return Err(Mistake);
            }
        }
        self.eat("}")?;
        Ok(Expr::Rec(entries))
    }

    fn spread(&mut self) -> Result<Option<Expr>, Mistake> {
        if !self.is_op("...", 0) {
            return Ok(None);
        }
        self.pos += 1;
        Ok(Some(self.expr()?))
    }
}
