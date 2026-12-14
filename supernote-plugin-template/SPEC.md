# PluginTemplate — Specification

This document captures the behaviour the plugin is required to provide.
Implementation details belong in the code; this file is the source of truth
for *what* the plugin does, not *how* it does it.

## Overview

TODO: one or two paragraphs describing what the plugin lets the user do, and
the core mental model (e.g. a state machine, a registry, a transform).

## Core operations

### TODO: operation name
**Trigger**: TODO — how the user invokes this (lasso + button, menu item, etc.)

**Outcome**: TODO — what changes on the page / in the note as a result.

## Persistence

TODO — state must survive power-off, app restart, and page reload. Describe
where state lives (element `userData`, page content, etc.) and what happens on
reload.

## Limits and edge cases

TODO — known constraints (single-page scope, size limits, overlap rules, etc.)
