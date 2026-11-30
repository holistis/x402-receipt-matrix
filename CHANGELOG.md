# Changelog

## 0.1.0 (unreleased)
- First version: every x402 issue whose title matches the selection rule (plus five formats from elsewhere, each with a stated reason), attribution of repositories, file-name rules for spec, vectors, verifier, tests, CI and licence,
  hand corrections with evidence paths (and retractions), independent readings, Markdown and HTML output, schema for outputs and inputs.
- Benchmark of the rules against hand labels of 15 repositories (one labeller): no false hits on the holdout, 28 of 35 labelled cells agree.
- Snapshots with conditional requests: a repeat run makes few real requests, most are free.
- Three independent readers (fairness, reasons to reject, strange input) found and led to fixes for: a gist read as a deleted repository, a headline that counted our own readings as independent,
  rows ordered and coloured like a ranking, no way to be attributed, retract or be removed, a refresh job that could never commit, a run that stopped on one hostile link or one blocked repository,
  duplicate ids that gave silently wrong cells, only the first 100 comments read, a bot rule that dropped people, and a "no match" shown for a truncated file list.
- Handover test (a reader with only the repository answered ten questions about how it works) found and led to fixes for: an offline rebuild changing the date, snapshots that were not written atomically,
  a correction on a fork row that silently disappeared, render.mjs missing from the pure modules, links with parentheses in Markdown, and several statements in the documents that were not true.
