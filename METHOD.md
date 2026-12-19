# Method: what a cell in the matrix says, and what it does not

This file is the contract between the code and the reader. A test fails when a column below is missing, when a number in
the benchmark block is stale, or when the selection rule here differs from the code.

## What the matrix is

For each x402 proposal in a chosen set (and a few formats from elsewhere), the matrix records what can be seen in the
public GitHub repository of its author: is there a specification file, test vectors, a verifier, tests. It also records which
independent readings we know of: someone other than the author who read the text, recomputed the vectors or ran a verifier.

It does not rank, score or judge anyone. It does not run anyone's code. It does not say a format is good, safe or correct.
Rows are in issue order, the first column of facts is the repository, and no star count, push date or comment count is shown.

## Who makes it

The maker of this table is holistis. holistis has formats in the table (marked ours), reads specifications from the text alone, and may offer that as paid work.
The seven rows that are not x402 issues were chosen by the maker, each with a stated reason (data/extra-formats.json); before this table existed we had read three of them.
We are one reader, not a neutral party: the table says "independent of each format's author", never "neutral". Our own readings are marked "maker of this table".
Evidence that the maker wrote (a vector file in someone else's repository, for example) is marked "file by maker" in the cell.

## What a value means

- found: a file-name rule matched (the rules are below), or a dated manual correction says so. The cell carries up to three example paths, so you can check it yourself.
- no match: the rule did not match. The thing may still exist under another name (a spec called action-receipt.md is missed).
- unknown: no repository could be attributed to the author, the linked item is a gist (gists are not measured), the repository is a fork, it could not be reached without login (deleted, renamed or private; we cannot tell which), its file list was truncated by GitHub, or its file tree could not be read.

Precision on our check set is what the matrix aims at: a found is a real thing. Recall is not promised: a "no match" is only "no match by this rule". On the holdout (the repositories we did not tune the rules on) the rule found 3 of the 6 spec files that exist, so read a spec "no match" with care.

## Selection of proposals

Source: x402-foundation/x402, issues (not pull requests), any state. Theme: the title matches
`delivery[- ]receipt|proof[- ]of[- ][a-z]+|receipt|attestation|dispute|evidence|verdict|escrow|auth-capture|accountability`.
At least 8 comments. Bot accounts (a login ending in [bot], -bot or _bot) are excluded.
Every issue that matches is shown; a cap of 60 is only a safety net, and the page says how many issues matched, how many are shown and how many were removed on request.
A word like "trust", "reputation" or a bare "proof" is not in the theme: those titles are mostly about identity or scoring, not about a receipt format.
The rule is a keyword rule on titles, so it also lets in a title that is not really a format; the author can ask to be removed, and the maker removes clear non-formats and lists them (see Removal).
The threshold of 8 comments is a choice, not a measure of quality: it keeps the table to proposals that were discussed. The page says how many issues have a matching title at any number of comments, so you can see how many the threshold leaves out. The comment count itself is not part of the output.
Seven formats from elsewhere are added by the maker (data/extra-formats.json), each with a reason, because they are discussed in the community but are not x402 issues.

## Which repository belongs to a proposal

The first GitHub repository link in the text of the proposal, or in the author's own comments (all pages of them), preferring a repository owned by the author.
A gist is not a repository: it is reported as "a gist", not measured, and its address is never kept.
A linked repository counts only if its owner is the same account as the author, or an organisation in which the author is a public member, or the author (or a public comment) said so in data/attributions.json.
Otherwise (another person's repository, or an organisation where the author is not a public member, which includes members who keep their membership private) it is shown as "linked" and not measured, because a link to someone else's repository (a standards repository, say) says nothing about the proposal itself.
A repository that is a fork is not measured either: most of its files are someone else's.

## Columns

Only files count, not folders. The columns spec, vectors, verifier and tests ignore a path when any part of it starts with a dot (.github, .evidence) or is node_modules, vendor, dist, build, third_party, target, coverage or __pycache__. The columns ci and license look at the raw file list.
A separator in a name is a dash, an underscore, a dot or a space.

### spec
A markdown file named SPEC.md, SPECIFICATION.md or specs.md, or in a folder spec, specs, rfc or rfcs, or with spec in its name, or named rfc-* or rfc followed by a digit, at depth 2 or less.
The example paths show SPEC.md first, then a file in a spec folder, then a file with spec in its name; a file named rfc... can be a copy of someone else's standard, so it comes last.

### vectors
A data file (json, jsonl, yaml, csv or txt, not only markdown) whose own name or whose folder name contains vector, vectors, test-vectors, conformance, known-answer or golden, at depth 4 or less.
A CI workflow, a README or a CONFORMANCE.md alone is not a vector. Fixtures do not count: those are the test data of a program, not vectors of a format.
The example paths show a json or yaml file whose own name says vector first.

### verifier
A code file or html page whose name contains verif at the start or after a separator (verify, verifier, verification; not "unverified"), or code inside a folder named so, at depth 3 or less, that is not a test file.

### tests
Code inside a test, tests or __tests__ folder, a file ending in .test.* or .spec.* or _test.*, a file named test_*.py, or a file named test.* or tests.*.
The example paths show a file named like a test first; a file that merely sits in a test folder (a fixture, an init file) counts as code in a test folder and comes after.

### ci
A workflow file in .github/workflows.

### license
The licence field of the repository, or a LICENSE or COPYING file in the root.

## Corrections, attributions and removal on request

Corrections. An author or a reader can correct a cell: add an entry to data/corrections.json with a column, a date, a reason and, for a "found", a path. The path must exist in the real file tree of the repository.
A correction with result "no match" retracts a wrong "found" and needs no path. A corrected cell says "corrected manually on <date>" on the page, and "file by maker" when the evidence was written by the maker of this table.
Two corrections for one cell, or a correction that points at nothing, stop a strict run. A lenient run (the weekly refresh) skips a correction whose file has disappeared, keeps the value the rule gives, and says so under Warnings on the page, so a third party cannot stop the refresh by renaming a file.

Attribution. If a row is unknown because the repository belongs to another account, the author can say where the code lives: an entry in data/attributions.json with the repository and a link to a public GitHub issue, pull request or comment that the author wrote and that names the repository.
Every run reads that statement again. If it was written by someone else, does not name the repository, or is gone, a strict run stops and a lenient run ignores the attribution and warns. A repository of a standards or platform account (for example x402-foundation) cannot be attributed. The row says it was confirmed in public.

Removal. Two kinds, both in data/exclusions.json and both dated. A "request" removes a row because its author asked, and needs a link to a public statement by that author; it is checked like an attribution. A "not-a-format" removal is the maker of this table judging that an issue is not a format proposal (a question, a letter, an issue about someone else's format); it needs no statement from the author, and the page lists every such removal with its reason so the judgement can be disputed.
A row of the maker-chosen set can be removed the same way, together with its readings. The page counts the rows removed on request.

All of this is public and dated. An entry that no longer matches a row stops a strict run.

## Confirmation by a maker

data/confirmations.json lists what the maker of a format told us about its row. An entry names the row, who said it (the author of the row or the owner of its repository, nobody else), the date, what was said, where it was said and an https link. The row then shows "confirmed by its maker" with those details.
It is not a reading and not a verdict: it says the maker looked at our row and agrees with what the rules found. A statement in a members-only channel cannot be checked by a stranger, and the entry says where it was made. An entry from anyone but the maker stops a strict run, and the maker can ask for an entry to be changed or removed in public, like any other input.

## Independent readings

data/readings.json lists readings we know of: who, when, what they did, what kind it was, with a link. The kind is reimplementation (the reader wrote their own code and shared none with the format), recomputed (the reader recomputed the vectors with another library or tool), tested-authors-code (the reader ran the author's own checker with test cases of their own, which finds faults in the checker), or ran-authors-code (the reader only ran the format's own example).
A reading is independent when the reader is not the author of the format, is not the owner of the measured repository, and did not just run the author's own example: running someone's example checks their code, not their format. Such a reading is still listed, with that label. A reading that is listed for you, and that you want corrected or removed, can be taken up in an issue like a row.
The page says how many rows have one, and how many of those are not by the maker of this table. It is a list of what we know, not of what exists; a row with no reading says "not searched": we have not looked for readings of it, so it says nothing about whether anyone read it.

## Benchmark of the detectors

Fifteen repositories were read once by the maker's side (not by an outside labeller), from their file lists, answering four questions for each (is there a spec, vectors, a verifier, tests), without looking at what the detectors say.
Six were read first (tuning) and two rules were adjusted from them. Nine were labelled before those adjustments and used to change nothing (holdout); the git history cannot show that order, so take it as our statement.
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
False hits (the rule matched, the label says it does not exist): none.
<!-- benchmark:end -->

Reading the table: precision is how often a found is right; recall is how often a thing that exists is found. On the holdout the rules never claimed a thing that is not there, and missed a part of what is.
This is agreement with one labeller who also wrote the rules. It is not an outside check, and an outside labeller is welcome (open an issue).
Both are limits of a name rule. They are the reason for the three values and the correction mechanism.

## Known limits

- Names decide, not content. A file called vectors.json that holds no vectors is found, and a folder called vector-tiles counts as vectors. A verification page in html counts as a verifier.
- The tree listing of a very large repository can be truncated by GitHub; such a cell is then unknown, not "no match".
- Only public GitHub repositories are looked at. A proposal whose code lives elsewhere (or in a gist) is unknown.
- The golden set is small (15 repositories), was chosen from the matrix itself and was labelled by the maker's side (holistis) reading file lists. The holdout has only two repositories without a spec, so how often a spec is claimed wrongly is tested weakly.
- The author's own comments are read up to ten pages of 100. If a page cannot be read, or an issue has more comments than that, the row is unknown with the reason "the comments could not be read in full", not "no repository found".
- A reading list is only what we know.
- Without a path, spec, vectors, verifier and tests are read from the whole repository. A repository that bundles several, unrelated example formats in different folders (its own benchmark or demo repository, say) can then show found cells that belong to a sibling folder, not to the proposal. A row for such a repository needs a path in data/extra-formats.json; babyblueviper1/invinoveritas is the case that showed us this (issue 2).

## Reproduce

`node bin/run.mjs` fetches and builds (the number of requests depends on the snapshots; most of them are free conditional requests on a machine that keeps snapshots). `node bin/run.mjs --offline` rebuilds from the stored snapshots (kept out of git, so only the machine that ran online has them) with the moment of that run, and gives the same bytes.
A stranger cannot rebuild the same bytes: the data is live and the snapshots are not published. A stranger can check any single cell by hand with its example paths, run the tests and the benchmark offline (test/golden is in the repository), and run `node bin/run.mjs` for a fresh measurement, which will differ where the repositories changed.
