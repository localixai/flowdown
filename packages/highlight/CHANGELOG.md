# @localix-ai/highlight

## 0.1.1

- The package ships without source maps: 0.17 → 0.07 MB unpacked.
- **A line past 5,000 characters is not coloured**: it comes back escaped, and the lines after it are
  coloured from the state it began in. A run of brackets in one line can take time that grows with
  the square of its length.
- **A run of spaces or tabs is read once** in every language, where a rule looked back over it from
  each space: 6 s for 40,000 spaces in TypeScript, again on every token.

## 0.1.0

The first release: syntax highlighting for code that streams, made for what agents write.

- **Line by line.** Each line is read from the state the line above ended in (inside a comment, a
  string, a template, a heredoc), so a complete line is coloured once, the line being written costs
  only itself, and what streams is coloured exactly as the finished text: `createStream(language)`
  for code that arrives in pieces, `lines(language)` for a renderer that keeps its lines.
- **26 languages**: shell and shell sessions (`console`), diffs, TypeScript and JavaScript with
  JSX, Python, Go, Rust, Java, Kotlin, Swift, C, C++, C#, PHP, Ruby, SQL, JSON, YAML, TOML, INI and
  `.env`, Dockerfile, CSS and SCSS, HTML and XML, Markdown with its fences read as their language.
- **highlight.js's classes**, so its themes apply; the code is escaped; a language it does not
  know is `null`, never a guess. No dependencies, 12 KB gzipped.
