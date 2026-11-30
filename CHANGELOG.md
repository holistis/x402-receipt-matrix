# Changelog

## 0.1.0 (unreleased)
- First version: selection of 26 x402 proposals and 5 formats from elsewhere, attribution of repositories, file-name rules for spec, vectors, verifier, tests, CI and licence,
  hand corrections with evidence paths, independent readings, Markdown and HTML output, schema for outputs and inputs.
- Benchmark of the rules against hand labels of 15 repositories: no false hits on the holdout, 28 of 35 labelled cells agree.
- Snapshots with conditional requests: a repeat run makes about 90 requests of which most are free.
- Handover test (a reader with only the repository answered ten questions about how it works) found and led to fixes for: an offline rebuild changing the date, snapshots that were not written atomically,
  a correction on a fork row that silently disappeared, render.mjs missing from the pure modules, links with parentheses in Markdown, and several statements in the documents that were not true.
