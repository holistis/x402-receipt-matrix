# Architecture

Read this before changing anything. It says what the parts are, what must stay true, why the main choices were made, and how to debug a wrong cell.

## What it does in one paragraph

It reads a list of x402 issues, picks the proposals about receipts, delivery, disputes, identity and escrow, finds the GitHub repository that belongs to each,
reads the repository's file list, and applies a few file-name rules. The result is a matrix (JSON), a Markdown table and a static page. It never runs anyone's code.

## Data flow

```
data/issues.json ──► select (collect.mjs) ──► find repo (collect.mjs) ──► attribute (ownership.mjs) ──► measure (measure.mjs + detect.mjs)
                                                                                                         │  + corrections.json (must point at a real path)
data/extra-formats.json ─────────────────────────────────────────────────────────────────────────────────┤
data/readings.json ──────────────────────────────────────────────────────────────────────────────────────┤
                                                                                                         ▼
                                                                           build (build.mjs) ──► matrix.json ──► render (render.mjs) ──► MATRIX.md, index.html
```

`src/pipeline.mjs` is that whole chain as one function. `bin/run.mjs` only reads the data files, calls it and writes the outputs.
All network access goes through one object (`makeClient` in `src/github.mjs`), which tests replace with a fake. Files are written atomically (temporary file, then rename) so a crash never leaves half a file.

## Modules

| Module | Responsibility | Pure? |
|---|---|---|
| src/extract.mjs | find repository links in text | yes |
| src/detect.mjs | the file-name rules (one function per column) | yes |
| src/collect.mjs | the selection rule; find the repository of a proposal | yes (talks to the client it is given) |
| src/ownership.mjs | may a linked repository be attributed to the author | yes (same) |
| src/measure.mjs | fetch repo data and tree, run detectors, apply corrections | yes (same) |
| src/build.mjs | combine everything into the matrix object | yes |
| src/render.mjs | Markdown and HTML, with escaping | yes |
| src/pipeline.mjs | the chain as one function | yes (same) |
| src/github.mjs | the GitHub client: network, snapshots, conditional requests | no, on purpose |
| src/fsutil.mjs | atomic file writes and tolerant JSON reads | no, on purpose |
| bin/run.mjs | thin shell: read data, call the pipeline, write outputs | no |
| bin/refresh-issues.mjs | refresh data/issues.json from GitHub | no |
| tools/benchmark.mjs, tools/make-golden-trees.mjs | the detector benchmark and its fixtures | no |
| tools/validate.mjs | the small JSON Schema validator | no |
| tools/guardrails.mjs, tools/guardrails-rules.mjs, tools/noise.mjs | the structure rules, the rule checks, and the reader that blanks strings and comments | no |

"Pure" is enforced: `tools/guardrails.mjs` fails the build when a pure module imports fs, path, crypto, os or child_process, or uses fetch, process, the clock or randomness.

## What must stay true (invariants)

1. Determinism. The same input gives byte-for-byte the same output. The date comes in as a parameter; nothing reads the clock inside the chain. `node bin/run.mjs --offline` rebuilds `out/` from the snapshots with the moment of the last online run (snapshots/last-run.json) or the one given with --now, and gives the same bytes.
2. Third-party code is never executed. Detectors look at paths only. A new feature that needs to run someone's code belongs in a throwaway sandbox, not here.
3. A repository is attributed to an author only on evidence (same account, or an organisation where the author is a public member). Otherwise the row is unknown with a reason.
4. A correction must point at a path that exists in the real file tree, and must land on a row that has a readable repository that is not a fork. Otherwise the run stops.
5. Everything that came from outside is escaped when rendered, and only https links become links.
6. No dependencies. package.json has none, and no install-time scripts.
7. A found must be right. Precision is the promise; recall is not (see METHOD.md and the benchmark).

## Decisions and why

- File-name rules, not content analysis: Reading content needs running or parsing other people's code and invites argument about what counts. Names are cheap, checkable by a stranger, and safe. The cost is recall; the benchmark states it.
- Three values, not two: A name rule cannot prove absence, so "not found" is not "no". Unknown is separate: we did not look at the right thing.
- Precision before recall: An author who finds a wrong "found" loses trust in the whole page; a "not found" can be corrected with one file path.
- Attribution rule: The first version measured whatever repository the proposal linked, including a standards repository that was only referred to. That put someone else's files in an author's row. Now the owner must match.
- Snapshots and conditional requests: Every API answer is stored with its ETag. A run is repeatable offline, and a daily refresh costs a handful of real requests because unchanged resources answer 304 for free.
- One I/O module: Keeping network and files in `github.mjs` and `bin/` makes the rest testable with a fake and keeps the guardrail simple.
- Guardrails as tests, not tools: Layer rules, a size budget, unused-export and TODO checks are about 150 lines in `tools/guardrails.mjs`, tested with planted faults. A rule that nobody tested to fail is not a rule.
- A schema for every data file: `schema/` describes the output and the hand-maintained inputs; a test validates the real files, so a typo in a data file fails the build, not the page.

## How to extend

Add a column: write a detector in `src/detect.mjs` and add its name to `COLUMNS` (and to `DATA_ONLY_COLUMNS` if it is only stored, like ci and license: then it needs no labels, no DETECTORS entry and no benchmark); add it to the render columns if it should be on the page; add a section with the same name to METHOD.md;
label the golden set for it (`test/golden/labels.json`), add it to DETECTORS in tools/benchmark.mjs, and run `node tools/benchmark.mjs --write`; add detector tests with planted faults; add it to the schema cells. The docs and schema tests fail until the section, the labels, the detector entry and the schema all agree. Any new column makes `out/matrix.json` stale: run `node bin/run.mjs` online (it needs GITHUB_TOKEN or the gh CLI) and commit the new `out/`, otherwise the schema test fails.

Add a proposal source: add rows to `data/extra-formats.json` (with a repo and a source link), or change the selection in `src/collect.mjs` and METHOD.md together.

Change a rule: change the detector, METHOD.md and the golden labels together; the benchmark block will change and a test will say so until you regenerate it.

## When a cell looks wrong

1. Open `out/matrix.json`, find the row, read `cells.<column>.evidence` and `reason`.
2. Is the row unknown? The reason says why (no repository, another account's repository, a fork, an unreadable tree). Fix the data, not the code.
3. Is it a not found for something that exists? It is a recall miss. Add a correction with a path (see METHOD.md). If many repositories miss in the same way, change the rule and rerun the benchmark.
4. Is it a found for something that does not exist? That is a precision failure and a bug: add the path to a detector test as a planted fault, fix the rule, relabel nothing.
5. Is the page different from the data? `render.mjs` is pure; run `node bin/run.mjs --offline` and compare.

## Operations

A run takes about half a minute. The matrix itself needs about 90 requests and the issue list about 45, so about 140 on a fresh machine; with snapshots on a developer machine nearly all of them are free conditional requests. The GitHub rate limit stops the run with the time to resume; every file is written atomically, so a stopped run leaves the old outputs untouched.
Ceilings: the issue list reads at most 100 pages of 100 (10,000 issues) and stops when there are more. At ten times the size the first things to change are the tree call (GitHub truncates very large trees; rows say so) and the number of API requests per row.

## Where the tests are

| Test file | What it protects |
|---|---|
| test/extract.test.mjs | finding repository links in text |
| test/detect.test.mjs | every rule, including the false hits the first version had, and planted faults |
| test/golden.test.mjs | the benchmark against the hand labels, and that the benchmark itself can fail |
| test/collect.test.mjs, test/pipeline.test.mjs | selection, attribution, the whole chain against a fake GitHub |
| test/build.test.mjs | determinism, escaping, ordering, corrections |
| test/fsutil.test.mjs | atomic writes, cut-off files, the clock rule for offline runs |
| test/render.test.mjs | links, the truncation hint, corrections on forks, page and table agree |
| test/line-endings.test.mjs | no carriage returns in text files, .gitattributes forces LF |
| test/github.test.mjs | snapshots, ETag, rate limit, path safety, the token never stored |
| test/guardrails.test.mjs | the guardrails catch what they claim to catch |
| test/schema.test.mjs | the contract for outputs and inputs |
| test/docs.test.mjs | the documents say what the code does |
