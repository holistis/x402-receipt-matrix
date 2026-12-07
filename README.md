# x402 receipt format matrix

Which x402 receipt, delivery, dispute and escrow proposals can a stranger check? For each proposal: is there a specification file,
test vectors, a verifier, tests, and which independent readings do we know of. Every cell is a file-name rule on a public repository, or a dated manual correction that says so, with a path you can look at.

Status: version 0.1.0, first public version (1 December 2026). Start with [out/MATRIX.md](out/MATRIX.md) (or out/index.html), then [METHOD.md](METHOD.md) for what a cell does and does not say.

## Who makes it
Made by holistis, who has formats in this table (marked ours) and reads specifications from the text alone, which may become paid work.
The rows that are not x402 issues were chosen by the maker, each with a stated reason. We are one reader, not a neutral party: independent of each format's author, not neutral.

## What it is not
It does not rank or judge anyone, it does not run anyone's code, and a "no match" is only "no match by a file-name rule". On the repositories we did not tune the rules on, the rule found 3 of the 6 spec files that exist.
See METHOD.md for the benchmark, and for how often the rules are right (agreement with one labeller who also wrote the rules; an outside labeller is welcome).

## Use it
```
node bin/run.mjs            # fetch from GitHub (needs GITHUB_TOKEN or the gh CLI), write out/
node bin/run.mjs --offline  # rebuild from snapshots of an earlier online run (kept out of git; only the machine that ran online has them)
npm test                    # tests
node tools/guardrails.mjs   # structure rules
```
No dependencies, Node 20 or newer. The same bytes come back only from the same snapshots: the data is live, so a stranger's fresh run differs where repositories changed.
What a stranger can always do: check a cell by hand with its example paths, and run the tests and the benchmark (test/golden is in the repository).

## Files
| Path | What |
|---|---|
| out/matrix.json | the data, described by schema/matrix.schema.json |
| out/MATRIX.md, out/index.html | the same as a table and as a page |
| data/ | the inputs: issues, extra formats, readings, confirmations, corrections, attributions, exclusions |
| METHOD.md | definitions and the benchmark |
| ARCHITECTURE.md | how it works and why, for the next maintainer |
| CONTRIBUTING.md | the rules |

## A wrong cell, a missing repository, a reading listed for you, or a row you would rather not be in?
Open an issue with the repository, the column and a path that proves it, or say where your code lives, or say you want the row or a reading removed or corrected. We correct, attribute or remove in public, with the date. A removal takes the row off the page and out of the data; the git history of this repository still contains earlier versions.

Cite as: github.com/holistis/x402-receipt-matrix. MIT licence.
