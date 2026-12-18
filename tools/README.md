# Rebuilding index.html from the live guide

`index.html` is generated from the live partner guide so its copy stays word for word.

    curl -sL https://ingestion.njoyy.streampay.cloud/docs/partner.html -o /tmp/live.html
    node tools/build.mjs /tmp/live.html index.html

`shell.html` is the page frame: the sidebar (AppIcon + logo), the icon sprite, and the PageBar. The PageBar spans the whole
main column, so the ThemeToggle sits in the window's top-right corner. It is sticky: on desktop the bar is
transparent and only the toggle stays pinned in the corner; below 960px it is a full-bleed bar (logo, toggle, menu) pinned to the top. Icons are Solar, Linear style
only: copy a new one from `Branding/Solar-Linear-Icons-SVG/<name>-linear.svg` into the sprite as a `<symbol id="i-…">`,
in both `shell.html` and `components.html`. The favicon is `assets/logo/njoyy-appicon.svg` (the white app icon).
`build.mjs` maps the source markup onto the
library: `.note` → Callout, `pre` → CodeBlock, `table` → DataTable, `.pill`/`.badge` → StatusPill/Badge,
`.dl` → FileLink, sample `<details>` → Disclosure, changelog → ChangelogEntry. It also moves the
"Recommended ERN shape" + deal rules back under Deal terms (they sit under Artists in the source).

Structure lives in `build.mjs`: `JOURNEY` (four steps plus Reference, in reading order), `LABEL` (short nav names),
`DEPS` (the "Before you start" links) and `TAGS` / `NAV_TAGS` (method tags). Each topic is a `.nj-page`;
`js/ui.js` shows one at a time from the URL hash, and without JS the guide reads as one scroll.
