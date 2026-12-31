# Flowspace vs ClickUp — feature review (31 Dec 2026)

Second review, checked against ClickUp's own help pages (help.clickup.com: *Customize your ClickUp
experience*, *Change your Workspace appearance and theme*, *Space, Folder, Subfolder, and List
settings*, *Dark Mode*) and ClickUp's public feature requests. ✅ = built, ➕ = added in this pass,
❌ = not built.

## Appearance and "backgrounds" — what ClickUp actually has

ClickUp has **no photo wallpapers or background images**. Background images for Home/Spaces are an
open feature request (feedback.clickup.com), and ClickUp's own help lists only:

| ClickUp | Flowspace |
| --- | --- |
| Appearance: Light / Dark / Auto | ➕ Themes panel with all three (Auto follows the system setting live) |
| Workspace theme colour: Black (default), Purple, Blue, Pink, Violet, Indigo, Orange, Teal, Bronze, Mint | ➕ all ten, applied as CSS variables across buttons, links, pills, avatars, active nav, focus rings, progress bars |
| Theme colour recolours in both modes (light/dark variants) | ➕ soft/hover/text tones are computed per mode, and the on-colour text is picked by contrast |
| Colour & Icon on Spaces, Folders, Lists | ➕ Space colour (12 swatches) + Space icon (12 emoji) |
| Custom branding colour scheme with a colour dropper (Enterprise/Max) | ❌ single-user app, no workspace admin |
| High contrast mode | ❌ |
| Coloured statuses, priorities, tags | ✅ |

## Hierarchy and work items

| ClickUp | Flowspace |
| --- | --- |
| Workspace → Space → Folder → List → Task | ✅ |
| Custom statuses per list, grouped (not started / active / done / closed) | ✅ |
| Custom fields (text, number, date, checkbox, dropdown) | ✅ |
| Priorities, tags, assignee, subtasks, dependencies | ✅ |
| Start date, due date, estimate, tracked time | ✅ fields + ➕ start/stop timer with a per-task total |
| Recurring tasks: daily / weekly / monthly / custom interval | ➕ built (see below) |
| Multiple assignees, custom task types | ❌ single-user app |
| Comments, attachments, reminders, notifications panel | ✅ |

## Views and tools

| ClickUp | Flowspace |
| --- | --- |
| List, Board, Table, Calendar, Gantt/Timeline, Dashboard | ✅ |
| Group by status / priority / due / tag, sort, filter, hide done | ✅ |
| Box, Workload, Activity, Map, Mind Map views | ❌ |
| Docs | ➕ per-space doc list + editor, saved locally |
| Goals | ➕ targets with progress bars (tasks, hours, manual) |
| Forms | ➕ form builder that creates tasks from submissions |
| Whiteboards, Chat | ❌ |
| Automations, list templates | ✅ (built-in automations) |
| Command palette (Ctrl+K), undo/redo, Arabic + English RTL, dark mode | ✅ |
| ClickUp JSON export + import | ✅ |

## Added 31 Dec 2026 — the five missing client-side features

All local, all bilingual (Arabic / English), all following the workspace theme in light and dark.

### 1. Recurring tasks
ClickUp's *Repeat* on a task, in the task panel: **does not repeat / daily / weekly / monthly / custom**,
plus an *every N* interval and, for weekly, the weekdays it should land on. The panel shows the next
occurrence date. When a repeating task is moved to a closed status, the next occurrence is created in
the same list with the same title, description, priority, tags, estimate and custom fields; subtasks and
checklist items come back unchecked, the status resets to the first open status, and the start date
keeps the original start→due gap. The finished task stays where it is (ClickUp behaviour), a bell
notification records it, and a repeat icon marks the row in list and board views.

### 2. Local time tracking
A **Start / Stop** timer in the task panel, a live `h:mm:ss` clock, the running total for the task, and
a list of the tracked entries (each one removable). Entries are `{ start, end, secs }` on the task, so
the total survives a reload, and manual minutes can be added for work done off the clock. The total is
also shown next to the task title in list and board views. It is all local: no server, no sync.

### 3. Docs
A per-space document list (`Docs` in the sidebar) with a space filter, a title field and a plain text
editor that saves as you type into the same local document store as everything else. Documents keep a
created/updated stamp and can be deleted.

### 4. Goals
Simple targets, ClickUp style: a name, a type (**tasks completed** or **hours tracked**, both counted
from real app data, or **manual** with +/- buttons), a period (this week, starting Monday, or this
month), an optional Space scope and a target number. Each goal shows a progress bar with `current / target`
and a percentage, and turns green when it is reached. Completing a task feeds the *tasks completed*
goal immediately, and a stopped timer feeds the *hours tracked* goal.

### 5. Forms
A form builder per form: name, the list its submissions land in, and fields (short text, long text,
date, priority, dropdown, number) each with a *required* flag. **Build** edits the fields, **Fill**
previews the form and submits it: the submission creates a task in the chosen list (first text field →
title, long text → description, date → due date, priority → priority, other answers appended to the
description) and is recorded under the form with a timestamp. Required fields are validated before a
submission is accepted.

