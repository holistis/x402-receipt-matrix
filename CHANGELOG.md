# Changelog

## 0.1.0 (unreleased)
- First version: every x402 issue whose title matches the selection rule (plus five formats from elsewhere, each with a stated reason), attribution of repositories, file-name rules for spec, vectors, verifier, tests, CI and licence,
  manual corrections with evidence paths (and retractions), independent readings, Markdown and HTML output, schema for outputs and inputs.
- Confirmations by makers (RFC 003): data/confirmations.json, shown on the row as "confirmed by its maker" with who, when, where it was said and a link; only the author of the row or the owner of its repository counts.
- Benchmark of the rules against labels of 15 repositories (one labeller): no false hits on the holdout, 28 of 35 labelled cells agree.
- Snapshots with conditional requests: a repeat run makes few real requests, most are free.
- Our own review rounds (three reviewers with different questions: fairness, reasons to reject, strange input; these are internal reviews, not outside verification) found and led to fixes for: a gist read as a deleted repository, a headline that counted our own readings as independent,
  rows ordered and coloured like a ranking, no way to be attributed, retract or be removed, a refresh job that could never commit, a run that stopped on one hostile link or one blocked repository,
  duplicate ids that gave silently wrong cells, only the first 100 comments read, a bot rule that dropped people, and a "no match" shown for a truncated file list.
- Handover test (a reader with only the repository answered ten questions about how it works) found and led to fixes for: an offline rebuild changing the date, snapshots that were not written atomically,
  a correction on a fork row that silently disappeared, render.mjs missing from the pure modules, links with parentheses in Markdown, and several statements in the documents that were not true.
- A second internal round (two reviewers: reasons to reject, strange input) found and led to fixes for: readings that did not match their sources (one was the author's own example run, not an independent implementation; dates and links corrected, readings now have a kind), attributions and removals that anyone could forge (now each needs a public statement by the author, checked on every run), duplicate entries resolved silently, a host-like name read as a repository owner, a comment page that could not be read leaving a row "no repository found", more invisible characters, a verifier named verify-spec missed and un-verified counted, no Solidity or TSX files, a comment count in the output, off-topic rows, a refresh that pushed to main and could be stopped by a third party, and a weekly run that now opens a pull request.
