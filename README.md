# fold-diffs

A Claude Code mod that folds every diff in the transcript to one line. Click the line to expand that diff; click the line or the diff itself to fold it. There is nothing to configure.

```
● Update(src/a.ts)
  ▸ diff (+12 −3)
```

## Install

```
/plugin marketplace add SunRunAway/fold-diffs
/plugin install fold-diffs@fold-diffs
```

Folding needs [fullscreen rendering](https://code.claude.com/docs/en/fullscreen), because the terminal reports no clicks without it. Run `/tui fullscreen` to turn it on. In the classic renderer, diffs are drawn as usual.

## What it folds

- Diffs from `Edit`, `Write` and `NotebookEdit`.
- Diffs of files that a `Bash` command changed. The command's own output stays visible.

Errors, edits held for your review, and the `Ctrl+O` transcript are drawn as usual. Every diff starts folded again when you restart Claude Code. `/export` writes a folded diff as its one line.

## Develop

```sh
claude --plugin-dir .
claude plugin validate .
claude plugin test
```

## License

MIT
