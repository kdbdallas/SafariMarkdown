# Table of contents drawer

**Status:** approved

**Why:** make it easy to jump between sections of long Markdown files, like the Markdown Reader Chrome extension.

## Behavior

- An icon at the top left of rendered pages opens a side drawer listing every heading (h1-h6), indented by level. Entries link to the existing heading ids.
- Starts closed. Wide windows (1260px and up): pushes the page over. Narrower windows and iPhone: slides over the text, because pushing would rewrap it and lose the reader's place.
- Narrow windows: tapping outside closes it. Tapping a section also closes it, except on sandboxed pages, where it stays open until you tap outside.
- Hidden in Raw view, in print, and when there are fewer than two headings.
- Follows light and dark mode.

**Non-goals:** highlighting the current section, remembering open/closed state, new permissions.

## Constraint

Pages with a CSP `sandbox` directive (`raw.githubusercontent.com`) drop every event listener, including the extension's. Opening, closing and jumping must work without JavaScript events.

## Approaches

- **Checkbox and CSS `:has()` (picked):** works on sandboxed pages and matches the existing Raw toggle.
- **Scripted drawer:** simpler to add extras to, but would not open on sandboxed pages.

Changes are limited to `WebExtension/render.js`, `WebExtension/render.css` and the README.
