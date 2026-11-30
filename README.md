# x402 receipt format matrix

Which x402 receipt, delivery, dispute, identity and escrow formats can a stranger check? For each proposal: is there a specification file,
test vectors, a verifier, tests, and which independent readings do we know of. Every cell is a measurement with a source, a rule and a date.

Status: version 0.1.0, not yet published. Start with [out/MATRIX.md](out/MATRIX.md) (or out/index.html), then [METHOD.md](METHOD.md) for what a cell does and does not say.

## What it is not
It does not rank or judge anyone, it does not run anyone's code, and a "not found" is only "not found by a file-name rule". See METHOD.md for the benchmark that says how often the rules are right.

## Use it
```
node bin/run.mjs            # fetch from GitHub (needs GITHUB_TOKEN or the gh CLI), write out/
node bin/run.mjs --offline  # rebuild from snapshots of an earlier online run (kept out of git), same bytes
npm test                    # tests
node tools/guardrails.mjs   # structure rules
```
No dependencies, Node 20 or newer.

## Files
| Path | What |
|---|---|
| out/matrix.json | the data, described by schema/matrix.schema.json |
| out/MATRIX.md, out/index.html | the same as a table and as a page |
| data/ | the inputs: issues, extra formats, readings, corrections |
| METHOD.md | definitions and the benchmark |
| ARCHITECTURE.md | how it works and why, for the next maintainer |
| CONTRIBUTING.md | the rules |

## A wrong cell?
Open an issue with the repository, the column and a path that proves it. We correct in public, with the date.

Cite as: github.com/holistis/x402-receipt-matrix. MIT licence.
