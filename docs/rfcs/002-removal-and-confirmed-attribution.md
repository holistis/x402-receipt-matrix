# RFC 002: removal on request, attribution on public confirmation, retraction of a wrong found

## Problem
Three internal review rounds of the first draft (these are our own reviews, not outside verification) found that a person could be wronged and had no way to say so. A row could name an author with a wrong reason (a gist read as a missing repository),
a row stayed unknown when the repository belonged to another account of the same person, a wrong "found" could not be taken back, and an author could not ask to be left out.
The table also looked like a ranking: rows sorted by comment count, found in green and no match in red, counts of what was found in the headline.

## Proposal
Three small input files, each entry dated and with a reason:
- data/exclusions.json: remove a row. A "request" needs a link to a public statement by the author of that row and is checked on every run; a "not-a-format" removal is the maker's own judgement and is listed on the page with its reason.
- data/attributions.json: say where the code lives, with a link to a public statement by the author that names the repository, checked on every run. The row is then measured and says where the attribution came from.
- data/corrections.json gets result "no match": a retraction of a wrong "found", with a reason and no path; every correction carries a date that the page shows.
A strict run stops on an entry that points at nothing or cannot be verified; a lenient run (the weekly refresh) ignores it and prints a warning, so nobody can stop the refresh by deleting a comment or renaming a file.
The output carries no popularity or activity figure, rows are in issue order, and nothing is coloured as good or bad. The page names the maker and says which readings are the maker's own.

## What this will not do
It will not guess that two accounts are the same person, remove a row on request without the author's own public statement, or let an entry that points at nothing pass a strict run.

## How we will know it works
Planted faults in test/pipeline-inputs.test.mjs: a stale entry of each kind stops the run, a removal is counted, an attribution says where it came from, a retraction turns a found into a no match, a gist is never called a missing repository. test/render.test.mjs: no count or colour that ranks.

## Risks
A statement can be deleted later: then the attribution or removal stops applying in a lenient run (with a warning) and stops a strict one. The maker's not-a-format removals are a judgement that can be wrong, which is why every one is listed with its reason and can be disputed.
