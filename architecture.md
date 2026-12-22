# Threadkeeper — architecture and design

## Product architecture
- Cloud Web starter: React 19 + TypeScript + Vite static frontend, as supplied by the `web-db-user` template.
- Initial configuration has no server or managed database. Do not add authentication or backend calls for the MVP.
- Projects and handoff metadata (task, progress, next action, notes, and link URLs) live in versioned browser `localStorage`.
- File bytes live in browser IndexedDB; handoffs retain file metadata and an IndexedDB key. This avoids bloating localStorage and keeps files local to the browser profile.
- Keep pure model helpers and persistence functions in `client/src/lib/threadkeeper.ts`; implement the primary screen and handoff interactions in `client/src/pages/Home.tsx`.
- Publish a root-served route manifest for `/` before starting the development server. One route is needed.
- Dependencies are already installed; the MVP should not add dependencies.

## Design direction
Three unlikely styles were considered (probabilities from the distribution tails): **Field Notes Atelier (0.07)**, **Quiet Terminal (0.04)**, and **Soft Editorial Ledger (0.08)**. Choose **Field Notes Atelier**: a calm, tactile workspace inspired by a well-kept field notebook, not a generic task dashboard.

- **Design movement:** Contemporary field-notes / editorial stationery, translated into a crisp digital workspace.
- **Core principles:** Make returning feel immediate; keep the user's own words central; keep hierarchy quiet and legible; make local storage explicit.
- **Color philosophy:** Warm paper and graphite reduce visual noise. Deep evergreen signals continuity and trust; a small marigold accent marks the next action as a practical point of entry.
- **Layout paradigm:** A slim, persistent project rail anchors a spacious working page; one prominent resume card creates a clear return path, with the handoff history as a secondary reading column.
- **Signature elements:** Thread-like line motif connecting the brand mark; notebook-margin section labels; a highlighted “next move” block.
- **Interaction philosophy:** Quick capture with only a few required fields. Save confirms the handoff plainly; editing and deleting remain discoverable but secondary. No streaks, scores, or urgency theater.
- **Animation:** Gentle 140–200ms fades and small vertical transitions for opening dialogs and selecting a project. Respect reduced-motion preferences. Avoid animated background or bouncing controls.
- **Typography system:** System UI sans for controls and body, with Georgia/serif display headings for a personal editorial quality. Use compact uppercase labels sparingly and keep body text comfortably readable.
- **Brand essence:** A quiet place to leave yourself a way back into unfinished work; **steady, thoughtful, practical**.
- **Brand voice:** Calm, concrete, encouraging without cheerleading. Examples: “Leave yourself a way back.” “Your next move is right here.”
- **Wordmark & logo:** Small custom two-loop thread mark drawn as an inline SVG beside a restrained wordmark.
- **Signature brand color:** Deep evergreen `#315b4d`.

## Validation
- TypeScript diagnostics (`runtime/post-edit`) are registered for TypeScript.
- Run focused Vitest checks for sorting/choosing latest handoffs and safe link normalization, plus `pnpm check` and `pnpm build:static`.
- Confirm the root route manifest returns JSON and the dev server becomes ready after startup.
