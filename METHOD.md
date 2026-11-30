# Method: what a cell in the matrix says, and what it does not

This file is the contract between the code and the reader. A test fails when a column below is missing, when a number in
the benchmark block is stale, or when the selection rule here differs from the code.

## What the matrix is

For each x402 proposal in a chosen set (and a few formats from elsewhere), the matrix records what can be seen in the
public GitHub repository of its author: is there a specification file, test vectors, a verifier, tests. It also records which
independent readings we know of: someone other than the author who read the text, recomputed the vectors or ran a verifier.

It does not rank, score or judge anyone. It does not run anyone's code. It does not say a format is good, safe or correct.

## What a value means

- found: a file-name rule matched (the rules are below). The cell carries up to three example paths, so you can check it yourself.
- not found: the rule did not match. The thing may still exist under another name (a spec called action-receipt.md is missed).
- unknown: no repository could be attributed to the author, the repository is a fork, or its file tree could not be read.

Precision is what the matrix promises: a found is a real thing (see the benchmark). Recall is not promised: a not found is only "not found by this rule".

## Selection of proposals

Source: x402-foundation/x402, issues (not pull requests), any state. Theme: the title matches
`delivery[- ]receipt|proof[- ]of[- ]delivery|receipt|attestation|dispute|evidence|verdict|escrow|auth-capture|reputation|accountability|trust|proof`.
At least 8 comments. Authors whose login contains "bot" are excluded. The 26 issues with the most comments are taken; ties go to the lowest issue number.
Five formats from elsewhere are added by hand (data/extra-formats.json), because they are discussed in the community but are not x402 issues.

## Which repository belongs to a proposal

The first GitHub repository link in the text of the proposal, or in the author's own comments, preferring a repository owned by the author.
A linked repository counts only if its owner is the same account as the author, or an organisation in which the author is a public member.
Otherwise (another person's repository, or an organisation where the author is not a public member, which includes members who keep their membership private) it is shown as "linked" and not measured, because a link to someone else's repository (a standards repository, say) says nothing about the proposal itself.
A repository that is a fork is not measured either: most of its files are someone else's.

## Columns

Only files count, not folders. The columns spec, vectors, verifier and tests ignore a path when any part of it starts with a dot (.github, .evidence) or is node_modules, vendor, dist, build, third_party, target, coverage or __pycache__. The columns ci and license look at the raw file list.

### spec
A markdown file named SPEC.md, SPECIFICATION.md or specs.md, or in a folder spec, specs, rfc or rfcs, or with spec in its name, or named rfc-*, at depth 2 or less.

### vectors
A data file (json, jsonl, yaml, csv or txt, not only markdown) whose own name or whose folder name contains vector, vectors, test-vectors, conformance, known-answer or golden, at depth 4 or less.
A CI workflow, a README or a CONFORMANCE.md alone is not a vector. Fixtures do not count: those are the test data of a program, not vectors of a format.

### verifier
A code file or html page whose name contains verif (verify, verifier, verification), or code inside a folder with verif in its name, at depth 3 or less, that is not a test file.

### tests
Code inside a test, tests or __tests__ folder, a file ending in .test.* or .spec.* or _test.*, a file named test_*.py, or a file named test.* or tests.*.

### ci
A workflow file in .github/workflows.

### license
The licence field of the repository, or a LICENSE or COPYING file in the root.

## Corrections

An author or a reader can correct a not found: add an entry to data/corrections.json with a column, a path and a reason. The path must exist in the real file tree of the repository;
otherwise the run stops. A correction also stops the run when its row has no readable repository, so a correction cannot outlive what it points to. A corrected cell shows "corrected by hand" in its hover text.

## Independent readings

data/readings.json lists readings we know of: who, when, what they did, with a link. A reading is independent when the reader is not the author of the format.
It is a list of what we know, not of what exists; absence means "none known to us".

## Benchmark of the detectors

Fifteen repositories were read by a person who answered four questions for each (is there a spec, vectors, a verifier, tests), without looking at what the detectors say.
Six were read first (tuning) and two rules were adjusted from them. Nine were labelled before those adjustments and used to change nothing (holdout).
The labels are in test/golden/labels.json, the file lists in test/golden/trees. This block is generated by `node tools/benchmark.mjs --write` and a test fails when it is stale.

<!-- benchmark:start -->
| Set | Column | Precision | Recall | Agree / labelled |
|---|---|---|---|---|
| tuning | spec | 1.00 | 1.00 | 6 / 6 |
| tuning | vectors | 1.00 | 1.00 | 6 / 6 |
| tuning | verifier | 1.00 | 1.00 | 6 / 6 |
| tuning | tests | 1.00 | 1.00 | 6 / 6 |
| tuning | all | 1.00 | 1.00 | 24 / 24 |
| holdout | spec | 1.00 | 0.50 | 5 / 8 |
| holdout | vectors | 1.00 | 0.86 | 8 / 9 |
| holdout | verifier | 1.00 | 0.75 | 7 / 9 |
| holdout | tests | 1.00 | 0.86 | 8 / 9 |
| holdout | all | 1.00 | 0.75 | 28 / 35 |

Missed (the thing exists, the name rule did not match): jsuich/x402-action-receipt spec; jsuich/x402-action-receipt tests; bosonprotocol/x402-escrow-schema spec; pact-spec/spec spec; pact-spec/spec verifier; nighshift-labs/consent-receipt verifier; nirium-protocol/nirium vectors.
False hits (the rule matched, the person says it does not exist): none.
<!-- benchmark:end -->

Reading the table: precision is how often a found is right; recall is how often a thing that exists is found. On the holdout the rules never claimed a thing that is not there, and missed a part of what is.
Both are limits of a name rule. They are the reason for the three values and the correction mechanism.

## Known limits

- Names decide, not content. A file called vectors.json that holds no vectors is found.
- The tree listing of a very large repository can be truncated by GitHub; such a row says so in its hover text.
- Only public GitHub repositories are looked at. A proposal whose code lives elsewhere is unknown.
- The golden set is small (15 repositories), was chosen from the matrix itself and was labelled by one person (holistis) reading file lists. The holdout has only two repositories without a spec, so how often a spec is claimed wrongly is tested weakly.
- A reading list is only what we know.

## Reproduce

`node bin/run.mjs` fetches and builds (about 90 requests for the matrix and about 45 for the issue list with `node bin/refresh-issues.mjs`; most of them are free conditional requests on a machine that keeps snapshots). `node bin/run.mjs --offline` rebuilds from the stored snapshots (about 5 MB, kept out of git, so only the machine that ran online has them) with the moment of that run, and gives the same bytes.
