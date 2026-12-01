# Contributing

These rules hold for every change, whoever or whatever wrote it.

## Before you write code
- For anything bigger than a bug fix, write one page first (what, why, what you will not do, how you will test it) and put it in docs/rfcs/NNN-title.md. Agree on it, then write the code.
- Read ARCHITECTURE.md (what must stay true) and METHOD.md (what a cell means).

## Rules the build enforces
- No dependencies. The project runs on Node's standard library. `node tools/guardrails.mjs` fails otherwise.
- Pure modules stay pure: no file system, network, clock or randomness outside `src/github.mjs`, `src/fsutil.mjs` and `bin/`.
- Size budget: a file at most 200 lines, a function at most 60, a line at most 240 characters. If a function needs more, split it.
- No export that nothing uses. No TODO without an issue reference like TODO(#12).
- Every rule and every guardrail has a test that plants a fault and shows it is caught.
- The docs follow the code: a new column needs a section in METHOD.md and golden labels; a changed rule regenerates the benchmark block.
- Every data file has a schema in schema/ and is validated by a test.
- Nothing ranks: no popularity or activity figure (stars, comment counts, last push) goes into the output, and nothing is coloured as good or bad.

## How to check
`npm test` runs the tests, `node tools/guardrails.mjs` runs the guardrails. Both must pass.

## Correcting a cell, saying where your code lives, asking to be removed
Open an issue with the repository, the column and a path that proves it. Or add an entry yourself: data/corrections.json (a cell, with a date), data/attributions.json (the repository of a row, with a link to your own public statement that names it), data/exclusions.json (remove a row: a request needs a link to your own public statement). The run checks that statement, so it has to be yours.
Every entry is public and dated, and credits the person who sent it in its by field.

## Tone
The matrix states what can be seen and where. It does not rank, score or judge people. Say what was measured, with the rule, and what it does not tell.
