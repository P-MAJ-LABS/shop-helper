# 0001. Record architecture decisions

**Status:** Accepted (2026-11-28) · Supersedes: — · Superseded by: —

## Context

A decision that lives only in a chat transcript or one person's notes is
invisible to the next agent, who then relitigates it or quietly reverses it.

## Decision

Every decision between real alternatives gets a numbered file in this folder:
context, the decision in one paragraph, consequences, and what would make it
worth reopening. Numbers are never reused; a reversed decision gets a new ADR
that supersedes the old one, and only the old one's Status line changes.

## Consequences

Agents and people can read why the code is the way it is before changing it.
Writing one costs a few minutes at decision time.

## Revisit when

The folder is never read — then the entries are too long, or the index is
missing, not the practice.
