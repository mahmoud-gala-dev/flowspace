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
| Start date, due date, estimate, tracked time | ✅ (fields) / ❌ no timer |
| Recurring tasks, multiple assignees, custom task types | ❌ |
| Comments, attachments, reminders, notifications panel | ✅ |

## Views and tools

| ClickUp | Flowspace |
| --- | --- |
| List, Board, Table, Calendar, Gantt/Timeline, Dashboard | ✅ |
| Group by status / priority / due / tag, sort, filter, hide done | ✅ |
| Box, Workload, Activity, Map, Mind Map views | ❌ |
| Docs, Whiteboards, Goals, Forms, Chat | ❌ |
| Automations, list templates | ✅ (built-in automations) |
| Command palette (Ctrl+K), undo/redo, Arabic + English RTL, dark mode | ✅ |
| ClickUp JSON export + import | ✅ |
