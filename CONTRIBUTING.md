# Contributing

These rules hold for every change, whoever or whatever wrote it.

## Before you write code
- For anything bigger than a bug fix, write one page first (what, why, what you will not do, how you will test it) and put it in docs/rfcs/NNN-title.md. Agree on it, then write the code.
- Read ARCHITECTURE.md (what must stay true) and METHOD.md (what a cell means).

## Rules the build enforces
- No dependencies. The project runs on Node's standard library. `node tools/guardrails.mjs` fails otherwise.
- Pure modules stay pure: no file system, network, clock or randomness outside `src/github.mjs` and `bin/`.
- Size budget: a file at most 200 lines, a function at most 60, a line at most 240 characters. If a function needs more, split it.
- No export that nothing uses. No TODO without an issue reference like TODO(#12).
- Every rule and every guardrail has a test that plants a fault and shows it is caught.
- The docs follow the code: a new column needs a section in METHOD.md and golden labels; a changed rule regenerates the benchmark block.
- Every data file has a schema in schema/ and is validated by a test.

## Adopting the guardrails in an existing project
Copy tools/noise.mjs, tools/guardrails-rules.mjs and tools/guardrails.mjs and write a guardrails.config.json (see ARCHITECTURE.md). Run `node tools/guardrails.mjs --write-baseline` to record what already breaks the rules.
The baseline only lets existing violations stay as long as they do not get worse; when one is fixed the baseline must shrink, and anything new fails.

## How to check
`npm test` runs the tests, `node tools/guardrails.mjs` runs the guardrails. Both must pass.

## Correcting a cell
Open an issue with the repository, the column and a path that proves it. Or add an entry to data/corrections.json yourself (see METHOD.md). Corrections are public and dated.

## Tone
The matrix states what can be seen and where. It does not rank, score or judge people. Say what was measured, with the rule, and what it does not tell.
