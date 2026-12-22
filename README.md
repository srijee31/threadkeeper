# Threadkeeper

A calm, local-first productivity web app for saving your place in a project and finding your way back later.

## What it does

Threadkeeper lets you create projects and save handoffs with the task you were working on, where you paused, a specific next action, personal notes, useful links, and files. The latest handoff becomes a resume card so you can pick up without reconstructing the context.

## Privacy and storage

This first version does not use accounts, a server-side database, or cloud sync. Project and handoff details are stored in this browser's local storage; attached files are stored in IndexedDB in the same browser profile. Clearing browser site data can remove saved content. Data does not automatically move between browsers or devices.

## Run locally

```bash
pnpm install
pnpm dev:static
```

Open the local URL printed by Vite. To check the project:

```bash
pnpm check
pnpm test
pnpm build:static
```

## Current scope

The first release focuses on project switching, editable handoffs, attachments, latest-handoff resume cards, and browser-local persistence. Browser-tab capture, accounts, cross-device synchronization, desktop integrations, and AI summaries are not included yet.
