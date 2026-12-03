# RFC 003: a maker can confirm their row, and the table shows it

## Problem
A maker who looked at their row and found it accurate had no way to say so on the table. The table said what the rules found and who read the format, but a reader could not tell a row the maker had never seen from a row the maker had checked.
On 2026-12-01 the maker of the pre-payment decision record told us in a members-only channel that our row of their format is accurate, and on 2026-12-03 agreed to have it marked with the date and a link.

## Proposal
One small input file, each entry dated: data/confirmations.json with the row, who said it, the date, what was said, where it was said and an https link.
Only the author of the row, or the owner of its repository, counts as the maker; an entry from anyone else stops the run. The row shows "confirmed by its maker" with who, when, where and the link, and the summary counts the rows that have one.
The entry says where the statement was made, because a link into a members-only channel cannot be checked by a stranger. The maker can ask for an entry to be changed or removed in public.

## What this will not do
It will not turn a confirmation into a verdict, a score or a ranking, count it as an independent reading, or let anyone but the maker confirm a row. It will not claim a stranger can check a statement made in a members-only channel.

## How we will know it works
Planted faults in test/pipeline-inputs.test.mjs: an entry for an unknown row, from someone who is not the maker, with a link that is not https, without a place, with an impossible date, or listed twice each stop the run. test/render.test.mjs: the confirmation shows in the table and on the page, a link only when it is https, and text from outside cannot break out.

## Risks
A confirmation can be withdrawn or the statement deleted: then the entry stays until the maker or we change it in public, and the page keeps saying where it was made. A statement in a private channel is the maker's word, which is why it is labelled as such and not counted as a reading.
