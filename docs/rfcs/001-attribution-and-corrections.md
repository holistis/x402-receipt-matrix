# RFC 001: attribute repositories on evidence, and allow corrections with a path

## Problem
The first version measured whatever repository a proposal linked, including a standards repository that was only referred to, and so put someone else's files in an author's row.
The file-name rules also miss things (a specification called action-receipt.md), and an author had no way to correct a row.

## Proposal
A linked repository is measured only when its owner is the same account as the author, or an organisation where the author is a public member; forks are not measured.
A correction is an entry in data/corrections.json with a column, a path and a reason. The path must exist in the real file tree and the row must have a readable repository, otherwise the run stops.

## What this will not do
It will not guess ownership from names, read file contents, or accept a correction without a path.

## How we will know it works
Tests for every ownership outcome, a stale correction and a correction on a fork both stop the run, and the benchmark in METHOD.md keeps precision at 1.00.

## Risks
Organisations with private membership are shown as another account, so some real repositories stay unknown until the author makes the membership public or says where the code lives (data/attributions.json, see RFC 002).
