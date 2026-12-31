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


## Added 31 Dec 2026 (second pass) — the ten gaps

| # | Gap | What it does now |
| --- | --- | --- |
| 1 | Sync & backup | Automatic snapshots into a second IndexedDB database (`flowspace-backups`, last 20 kept) with one-click restore, a scheduled JSON export, and optional cross-device sync through a private GitHub Gist (token in Settings, "test connection", conflict rule: newest wins and a local snapshot is saved before any merge). The existing store is untouched. |
| 2 | Deeper automations | Triggers (task added / updated / moved / status changed / due date reached / comment added / form submitted), conditions (priority, label, status, list), several actions per rule (priority, status, due, start, label, move, comment, subtask, estimate, notify), a rule editor with enable/disable/edit/delete, and a run log. Old one-line rules keep working. |
| 3 | Interactive Gantt | Drag bars to move start and due together, dependency arrows drawn as SVG, baselines (save/clear, faint bar underneath), and a simple critical path (longest dependency chain, outlined in red). A separate read-only Timeline view covers every list. |
| 4 | Real subtasks | A subtask is a full task: own status, dates, time, comments, custom fields. Children roll up into the parent (parent closes when all children close, reopens when one reopens), and dependencies reschedule the affected tasks automatically when dates move. Legacy `subtasks` rows migrate on first load. |
| 5 | Time reports | Weekly timesheet per task and per day with day totals, CSV export, and time in status (per task, from the status log, with a breakdown bar) plus a second CSV. |
| 6 | Customisable dashboard | Pick your cards (numbers, per-list bars, task list with its own filter, tracked-time chart, status split, space split), reorder/remove them, filter the whole board (space, priority, label) and save dashboards by name. |
| 7 | Docs / wiki | Block editor: headings, paragraphs, bullets, checklists, quotes, dividers, images (URL or upload), tables (add rows/columns), embeds (YouTube/Vimeo/any page) and internal page links, plus per-page comments and backlinks. Old plain-text docs convert to blocks on load. |
| 8 | All tasks | One view over every task in every space with search, space/list/status/priority/label/due filters, grouping (space, list, status, priority, date, label) and saved views of its own. |
| 9 | Two-way calendar + email | Publish a subscription feed: the ICS is pushed to the same Gist and you get a raw URL for Google Calendar ("From URL") / Apple Calendar; import .ics or a Google export (each event becomes a task); download .ics any time. Email to task works with no server by pasting a message or uploading a .eml; a real mailbox address needs a tiny Cloudflare Email Routing + Worker endpoint, explained in the panel. |
| 10 | Cosmetic buttons | Ask / Automate / Share / Sync Up now do real work (ask my data → the local assistant over your own data; automate → the rules editor; share → copy link / Markdown / list JSON; sync & backup → the backup panel). The canned "Brain" answers and the "AI" label are gone: it is the **local assistant** that answers from your data with plain rules, and every number in it is computed from your tasks. |
