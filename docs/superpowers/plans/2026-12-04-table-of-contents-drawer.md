# Table of Contents Drawer Implementation Plan

**Goal:** Add a top-left icon that opens a side drawer of headings on rendered Markdown pages.

**Architecture:** `render.js` builds static DOM; a checkbox plus CSS `:has()` in `render.css` opens and closes it, like the Raw toggle. One optional click listener closes the drawer after a jump on narrow screens.

**Tech Stack:** Plain JavaScript and CSS. No new dependencies.

**Spec:** `docs/superpowers/specs/2026-12-04-table-of-contents-drawer-design.md`

## Global Constraints

- Opening, closing and jumping work without JavaScript events.
- No new permissions. Only `render.js`, `render.css` and `README.md` change.
- Narrow means `max-width: 1259px` (changed from 767px after review: pushing the page rewrapped text and lost the reader's place).
- Leave changes uncommitted unless the user asks for a commit.

## Review Focus

- Headings `Foo`, `Foo`, `Foo 1`: today two get the id `foo-1`, so an entry would jump to the wrong one. Ids must be unique.
- Jumping to a section: the heading must not land underneath the fixed icon.
- Closed drawer: its links must not be reachable with the Tab key.
- Image-only headings: use the image's alt text; skip the entry if there is none.
- Markdown containing `<input class="mdv-toc-toggle" checked>`: must not open the drawer.

---

### Task 1: Drawer

**Files:**
- Modify: `WebExtension/render.js`, `WebExtension/render.css`, `README.md`
- Test: temporary WKWebView script in the scratchpad, not added to the repo

**Interfaces:**
- `tableOfContents(article)` returns a `DocumentFragment`, or `null` with fewer than two entries. `render()` inserts it before the article.
- Direct children of `body`: `.mdv-toc-bar` (label wrapping `#mdv-toc-toggle.mdv-toc-toggle` and the icon), `nav.mdv-toc` (links), `label.mdv-toc-backdrop[for="mdv-toc-toggle"]`.

- [ ] **Step 1: Write the failing test.** Serve a fixture over local HTTP, with and without `Content-Security-Policy: default-src 'none'; style-src 'unsafe-inline'; sandbox`. Inject the extension's files in an isolated `WKContentWorld`, at 1260px and 390px wide. The fixture has the Review Focus headings, the stray input, and enough text to scroll. In both modes assert:

```js
const $ = (s) => document.querySelector(s);
const links = [...document.querySelectorAll(".mdv-toc a")];
const ids = [...document.querySelectorAll(".mdv-article :is(h1,h2,h3,h4,h5,h6)")].map((h) => h.id);
new Set(ids).size === ids.length;
links.every((a) => a.textContent && !a.textContent.startsWith("#"));
getComputedStyle($(".mdv-toc")).visibility === "hidden";   // closed at load
$("#mdv-toc-toggle").click();
getComputedStyle($(".mdv-toc")).visibility === "visible";  // open
$(".mdv-article").getBoundingClientRect().left >= 280;     // 1260px: pushed
$(".mdv-article").getBoundingClientRect().left === 0;      // 390px: overlaid
links[3].click();                                          // then, after scrolling:
document.getElementById(decodeURIComponent(links[3].hash.slice(1))).getBoundingClientRect().top >= 44;
$("#mdv-toc-toggle").checked === false;                    // 390px, not sandboxed
$(".mdv-toc-backdrop").click();                            // 390px, sandboxed: closes
$(".mdv-raw-toggle").click();
getComputedStyle($(".mdv-toc-bar")).display === "none";    // Raw view
```

A one-heading fixture must produce no `.mdv-toc-bar`.

- [ ] **Step 2: Run it** with `swift <scratchpad>/toc-test.swift`. Expected: FAIL, no `.mdv-toc`.

- [ ] **Step 3: Build the DOM in `render.js`.** Add `tableOfContents(article)` and make ids unique in `addHeadingAnchors`. Link text excludes the `#` anchor. Indent with classes `mdv-toc-level-1` to `-6`, relative to the shallowest heading. The toggle's accessible name is "Table of contents".

- [ ] **Step 4: Style it in `render.css`.** 280px fixed drawer that scrolls on its own, with the icon above it at `top: 12px; left: 12px`, matching the Raw button in light and dark. Match the toggle only through `body > .mdv-toc-bar`. Give headings `scroll-margin-top: 56px`. Hide everything in Raw view and print, and reset the page's left padding there. No slide animation when `prefers-reduced-motion` is set.

- [ ] **Step 5: Run the test again.** Expected: all pass. Save screenshots at both widths, light and dark, and look at them.

- [ ] **Step 6: Add the drawer to the README feature list**, then build the macOS scheme with `xcodebuild`. Expected: `BUILD SUCCEEDED`.
