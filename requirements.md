# Threadkeeper — product requirements

## Product goal
Threadkeeper helps a person return to a project without reconstructing the context they had when they stepped away.

## Confirmed first release
- Create, view, and switch between projects.
- Create and edit handoff notes capturing the current task, what was in progress, and the next action.
- Include notes, links, and files as useful return context for a handoff.
- Show the latest handoff for each project as a clear resume card.
- Let the user edit or delete projects and handoffs.
- Persist data locally in the browser for this initial version. No account, server-side persistence, or cloud sync is requested.

## User experience constraints
- The central action is saving or resuming a work thread, not managing a generic task backlog.
- The interface should remain useful with no projects or handoffs yet, guiding the user to create the first one without fabricated saved data.
- Data storage location should be visible and understandable to the user.
- Links should open safely in a new tab; files are saved in browser-local storage and can be downloaded/opened from a handoff.
- The layout should work on mobile as well as desktop.

## Not in the first release
- User accounts, cross-device synchronization, automatic browser tab capture, desktop integrations, AI-generated summaries, notifications, or public publishing.
