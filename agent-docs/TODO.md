---
name: todo
description:
  Index of the open action items in todo/, grouped by what to do first. Read
  when picking up work, and before filing anything new here.
---

# Todo

One file per item under [todo/](todo/). Each carries its table row in its own
frontmatter: `metadata.category` picks the table, `area` and `first_move` are
the columns, `order` is where it sits. This index has no generator, so add or
remove a row here when you add or remove an entry.

## Ready to take

| Item                                                                                                              | Area      | First move                                                                                                     |
| ----------------------------------------------------------------------------------------------------------------- | --------- | -------------------------------------------------------------------------------------------------------------- |
| [Improve the jbrowse integration](todo/jbrowse-graph-display.md)                                                  | jbrowse   | Teach trackFrom in src/hubConfig.ts the GfaWalksSyntenyAdapter and GfaTabixAdapter lanes tracks.               |
| [A declined Draw anyway leaks the link's requested view and walks](todo/declined-draw-anyway-leaks-link-state.md) | links     | Carry the asked view and walks into the Draw anyway action of openGFA, and clear them from module state there. |
| [The reference dialog keeps stale state between openings](todo/reference-dialog-state.md)                         | reference | Reset referenceRemember.checked in showReferenceDialog and pass widened to choose().                           |

## Needs a visual call

| Item                                                                      | Area   | First move                                                                                               |
| ------------------------------------------------------------------------- | ------ | -------------------------------------------------------------------------------------------------------- |
| [Grey out the layouts a graph cannot draw](todo/grey-out-layout-modes.md) | layout | Show every mode in the Layout menu, greying those not drawable, and look at it on a graph with no walks. |
