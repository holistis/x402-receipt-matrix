# RFC 002: removal on request, attribution on public confirmation, retraction of a wrong found

## Problem
Three independent readers of the first draft found that a person could be wronged and had no way to say so. A row could name an author with a wrong reason (a gist read as a missing repository),
a row stayed unknown when the repository belonged to another account of the same person, a wrong "found" could not be taken back, and an author could not ask to be left out.
The table also looked like a ranking: rows sorted by comment count, found in green and no match in red, counts of what was found in the headline.

## Proposal
Three small input files, each entry dated and with a reason, each stopping the run when it no longer matches a row:
- data/exclusions.json: remove a row on request. The page says how many were removed.
- data/attributions.json: say where the code lives, with a public link that shows it. The row is then measured and says where the attribution came from.
- data/corrections.json gets result "no match": a retraction of a wrong "found", with a reason and no path.
The output carries no popularity or activity figure, rows are in issue order, and nothing is coloured as good or bad. The page names the maker and says which readings are the maker's own.

## What this will not do
It will not guess that two accounts are the same person, remove a row without a request, or let an entry that points at nothing pass.

## How we will know it works
Planted faults in test/pipeline-inputs.test.mjs: a stale entry of each kind stops the run, a removal is counted, an attribution says where it came from, a retraction turns a found into a no match, a gist is never called a missing repository. test/render.test.mjs: no count or colour that ranks.

## Risks
A removal request can be made by anyone: we only act on it when it comes from the author of the proposal, in public. The attribution link is only as good as the person who gives it, so the row says where it came from.
