// Build partner-guide/index.html from the live guide's HTML.
// Copy is passed through verbatim; only wrappers are swapped for nJoyy components.
import fs from "node:fs";
const [, , SRC, OUT] = process.argv;
const html = fs.readFileSync(SRC, "utf8");
const DOCS = "https://ingestion.njoyy.streampay.cloud/docs/";

const main = html.split("<main>")[1].split("</main>")[0];

// ---------- helpers ----------
const icon = (id, cls = "") => `<svg class="nj-icon ${cls}" aria-hidden="true"><use href="#i-${id}"/></svg>`;
const MONTHS = ["January","February","March","April","May","June","July","August","September","October","November","December"];
const fmtDate = iso => { const [y, m, d] = iso.split("-").map(Number); return `${d} ${MONTHS[m - 1]} ${y}`; };
const copyBtn = (value) =>
  `<button type="button" class="nj-button" data-nj-copy${value ? `="${value}"` : ""}>${icon("copy")}<span data-nj-copy-label>Copy</span></button>`;

function langOf(code, hint) {
  if (hint) {
    const ext = hint.split(".").pop();
    return { json: "JSON", xml: "XML", csv: "CSV", sh: "Shell" }[ext] || ext.toUpperCase();
  }
  const t = code.trimStart();
  if (t.startsWith("&lt;")) return "XML";
  if (t.startsWith("const ")) return "JavaScript";
  if (t.startsWith("{") || t.startsWith('"')) return "JSON";
  return "Shell";
}
function tokenize(code, lang) {
  if (lang === "XML") return code.replace(/&lt;!--[\s\S]*?--&gt;/g, m => `<span class="tok-c">${m}</span>`);
  if (lang === "Shell" || lang === "JSON")
    return code.split("\n").map(l => l.replace(/(^|\s)(#(?![!{]).*)$/, (m, a, b) => `${a}<span class="tok-c">${b}</span>`)).join("\n");
  return code;
}
function codeBlock(code, hint, labelled) {
  const lang = langOf(code, hint);
  return `<div class="nj-codeblock">
  <div class="nj-codeblock__bar"><span class="nj-codeblock__lang">${lang}</span>${copyBtn()}</div>
  <pre tabindex="0"${labelled ? ` aria-label="${labelled}"` : ` aria-label="${lang} example"`}><code>${tokenize(code, lang)}</code></pre>
</div>`;
}

// protect code from text transforms
const vault = [];
const stash = s => `\u0000${vault.push(s) - 1}\u0000`;
const unstash = s => s.replace(/\u0000(\d+)\u0000/g, (_, i) => unstash(vault[+i]));

function transform(body) {
  // sample files: <details><summary>…</summary><pre><code>…</code></pre></details>
  body = body.replace(/<details><summary>([\s\S]*?)<\/summary>\s*<pre><code>([\s\S]*?)<\/code><\/pre><\/details>/g, (m, sum, code) => {
    const file = (sum.match(/<code>([^<]+)<\/code>/) || [])[1];
    return stash(`<details class="nj-disclosure nj-glass nj-glass--card">
  <summary><svg class="nj-icon" aria-hidden="true"><use href="#i-file"/></svg><span class="nj-disclosure__title">${sum}</span>${icon("chevron", "nj-chevron")}</summary>
  <div class="nj-reveal"><div class="nj-reveal__inner"><div class="nj-disclosure__body" data-nj-stagger>${codeBlock(code, file, file)}</div></div></div>
</details>`);
  });
  // code blocks
  body = body.replace(/<pre><code>([\s\S]*?)<\/code><\/pre>/g, (m, code) => stash(codeBlock(code)));
  // download rows
  body = body.replace(/<p class="dl">([\s\S]*?)<\/p>/g, (m, inner) => {
    const links = [...inner.matchAll(/<a href="([^"]+)" download>([^<]+)<\/a>/g)]
      .map(([, href, name]) => `<a class="nj-filelink nj-glass nj-glass--card" href="${DOCS}${href}" download>${icon("download")}${name}</a>`);
    const note = (inner.match(/<span style="[^"]*">([\s\S]*?)<\/span>/) || [])[1];
    return `<div class="nj-filelinks">${links.join("")}${note ? `<span class="nj-filelinks__note">${note}</span>` : ""}</div>`;
  });
  // callouts
  body = body.replace(/<div class="note warn">([\s\S]*?)<\/div>/g, (m, c) =>
    `<div class="nj-callout nj-callout--warn" role="note"><span class="nj-visually-hidden">Warning: </span>${c}</div>`);
  body = body.replace(/<div class="note">([\s\S]*?)<\/div>/g, (m, c) => `<div class="nj-callout" role="note">${c}</div>`);
  body = body.replace(/<p class="note">([\s\S]*?)<\/p>/g, (m, c) => `<div class="nj-callout" role="note">${c}</div>`);
  // tables
  body = body.replace(/<table>([\s\S]*?)<\/table>/g, (m, t) => {
    const compact = /<th>Retryable<\/th>/.test(t) ? " nj-table--compact" : "";
    const rows = t.trim().split(/\n/).filter(Boolean);
    const head = rows[0];
    // allow long identifiers to break only after underscores
    const rest = rows.slice(1).join("\n").replace(/<code>([^<]*)<\/code>/g, (m, c) => `<code>${c.replace(/_/g, "_<wbr>")}</code>`);
    return `<div class="nj-table-wrap nj-glass" tabindex="0" role="region" aria-label="${head.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim()}">
<table class="nj-table${compact}">
<thead>${head}</thead>
<tbody>
${rest}
</tbody>
</table></div>`;
  });
  // pills + badges
  body = body.replace(/<span class="pill">/g, '<span class="nj-pill">')
             .replace(/<span class="badge b-green">/g, '<span class="nj-badge nj-badge--success">')
             .replace(/<span class="badge b-amber">/g, '<span class="nj-badge nj-badge--attention">');
  // muted footnote
  body = body.replace(/<p id="([^"]+)" style="[^"]*">/g, '<p id="$1" class="nj-muted">');
  return body;
}

// wordmark casing outside code: njoyy -> nJoyy (never inside host names)
const wordmark = s => s.split(/(<[^>]+>)/).map(part => part.startsWith("<") ? part : part.replace(/(?<![\w./-])njoyy(?![\w.-])/g, "nJoyy")).join("");

// ---------- split into sections ----------
const chunks = main.split(/(?=<h2 id=")/);
const intro = chunks.shift();
const sections = {};
const order = [];
for (const c of chunks) {
  const [, id, title, rest] = c.match(/^<h2 id="([^"]+)">([\s\S]*?)<\/h2>([\s\S]*)$/);
  sections[id] = { title, body: rest };
  order.push(id);
}
// Source bug: the second half of "Deal terms" sits under "Artists & parties". Move it back.
{
  const marker = "<h3>Recommended ERN shape (single release)</h3>";
  const [a, b] = sections.artists.body.split(marker);
  sections.artists.body = a;
  sections.deals.body = sections.deals.body + marker + b;
}
// Footer "Developed by" duplicates the sidebar; drop it from the last section.
sections.support.body = sections.support.body.replace(/<hr>[\s\S]*$/, "");

// ---------- Information architecture: a four-step journey + Reference ----------
// Wayfinding labels below are new navigation copy; the guide's own text is untouched.
const JOURNEY = [
  { key: "access",    step: "1", name: "Get access",            ids: ["credentials", "auth"] },
  { key: "prepare",   step: "2", name: "Prepare your release", short: "Prepare release",  ids: ["rules", "media", "formats", "artists", "deals", "samples"] },
  { key: "deliver",   step: "3", name: "Deliver",               ids: ["json", "ernapi", "sftp"] },
  { key: "track",     step: "4", name: "Track & manage",        ids: ["lifecycle", "webhooks", "catalog", "intents"] },
  { key: "reference", step: "",  name: "Reference",             ids: ["endpoints", "errors", "whatsnew", "reporting", "support"] },
];
// Short labels for nav, chips and pager (the full live heading stays on the page).
const LABEL = {
  credentials: "Credentials", auth: "Authenticate (OAuth 2.0)",
  rules: "Delivery rules", media: "Audio &amp; artwork rules", formats: "Formats",
  artists: "Artists &amp; parties", deals: "Deal terms", samples: "Sample files",
  json: "JSON API", ernapi: "ERN XML / CSV (API)", sftp: "SFTP",
  lifecycle: "Submission lifecycle", webhooks: "Webhooks", catalog: "Catalog &amp; availability",
  intents: "Update, takedown &amp; redelivery",
  endpoints: "Endpoints", errors: "Errors &amp; rate limits", whatsnew: "What’s new",
  reporting: "Reporting", support: "Support",
};
// "Before you start": what each topic depends on (from the guide's own cross-references).
const DEPS = {
  auth: ["credentials"],
  artists: ["formats"], deals: ["formats"], samples: ["formats", "artists", "deals"],
  json: ["auth", "media", "formats", "rules"],
  ernapi: ["auth", "json", "formats", "artists", "deals"],
  sftp: ["credentials", "formats", "rules"],
  webhooks: ["auth"], catalog: ["lifecycle"], intents: ["rules", "deals"],
  endpoints: ["auth"], reporting: ["deals"],
};
// Method tags on the topic heading, and shorter ones in the nav. (Reporting already carries
// its own "Upcoming" badge in the live heading.)
const TAGS = { json: [["Recommended", "accent"]], artists: [["ERN only"]], deals: [["ERN only"]] };
const NAV_TAGS = { artists: [["ERN"]], deals: [["ERN"]], reporting: [["Soon"]] };
const ORDER = JOURNEY.flatMap(g => g.ids);
const groupOf = id => JOURNEY.find(g => g.ids.includes(id));
const groupLabel = g => (g.step ? `${g.step} · ` : "") + g.name;
const tagHtml = (id, map = TAGS) => (map[id] || [])
  .map(([t, k]) => `<span class="nj-tag${k ? " nj-tag--" + k : ""}">${t}</span>`).join("");
const chip = id => { const g = groupOf(id);
  return `<a class="nj-prereq" href="#${id}">${g.step ? `<span class="nj-prereq__n" aria-hidden="true">${g.step}</span>` : ""}${LABEL[id]}</a>`; };

function prereqs(id) {
  const d = DEPS[id]; if (!d) return "";
  return `\n    <nav class="nj-prereqs" aria-label="Before you start"><span class="nj-prereqs__label">Before you start</span>${d.map(chip).join("")}</nav>`;
}
function pager(id) {
  const i = ORDER.indexOf(id);
  const link = (j, dir) => {
    const to = j < 0 ? "overview" : ORDER[j];
    if (j >= ORDER.length) return "";
    const g = j < 0 ? null : groupOf(to), here = groupOf(id);
    const crossing = g && g !== here;
    const label = dir === "prev" ? "Previous" : (crossing ? `Next step · ${g.name}` : "Next");
    const title = j < 0 ? "Home" : LABEL[to];
    const ic = icon("arrow");
    return `<a class="nj-pager__link nj-pager__link--${dir} nj-glass nj-glass--card nj-glow-hover" href="#${to}" rel="${dir}">
      <span class="nj-pager__dir">${dir === "prev" ? ic : ""}${label}${dir === "next" ? ic : ""}</span>
      <span class="nj-pager__title">${title}</span></a>`;
  };
  return `\n  <nav class="nj-pager" aria-label="Previous and next">${link(i - 1, "prev")}${link(i + 1, "next")}</nav>`;
}

// ---------- What's new (ChangelogEntry) ----------
function changelog(body) {
  const [before, rest] = body.split('<div class="changelog">');
  const inner = rest.slice(0, rest.lastIndexOf("</div>"));
  const entries = [...inner.matchAll(/<details class="cl"( open)?>\s*<summary><span class="cl-date">([\d-]+)<\/span>\s*([\s\S]*?)<\/summary>([\s\S]*?)<\/details>/g)]
    .map(([, open, iso, title, list]) => `<details class="nj-cl"${open ? " open" : ""}>
  <summary><time datetime="${iso}">${fmtDate(iso)}</time><span>${title.trim()}</span>${icon("chevron", "nj-chevron")}</summary>
  <div class="nj-reveal"><div class="nj-reveal__inner"><div class="nj-cl__body" data-nj-stagger>${list.trim()}</div></div></div>
</details>`);
  return `${before}<div class="nj-changelog nj-glass nj-glass--lg">\n${entries.join("\n")}\n</div>`;
}

// ---------- render sections ----------
const missing = order.filter(id => !ORDER.includes(id));
if (missing.length || ORDER.length !== order.length) throw new Error("unplaced sections: " + missing.join(",") + " / " + ORDER.filter(id => !order.includes(id)).join(","));
const rendered = ORDER.map(id => {
  const s = sections[id];
  let body = id === "whatsnew" ? changelog(s.body) : s.body;
  body = transform(body);
  body = unstash(wordmark(body.replace(/\u0000\d+\u0000/g, m => m))); // wordmark skips stashed code
  let title = s.title.replace(/<span class="badge b-amber">/, '<span class="nj-badge nj-badge--attention">');
  const g = groupOf(id);
  const tags = TAGS[id] ? " " + tagHtml(id) : "";
  return `<section class="nj-section nj-page nj-prose" id="${id}" data-group="${g.key}" aria-labelledby="${id}-h">
  <header class="nj-section-heading"><span class="nj-eyebrow">${groupLabel(g)}</span>
    <h2 id="${id}-h" tabindex="-1">${wordmark(title)}${tags}<a class="nj-anchor" href="#${id}" aria-label="Link to this section">#</a></h2>${prereqs(id)}
  </header>
${body.trim()}${pager(id)}
</section>`;
}).join("\n\n");

// ---------- hero from intro ----------
const lead = intro.match(/<p class="lead">([\s\S]*?)<\/p>/)[1];
const baseNote = intro.match(/<div class="note">([\s\S]*?)<\/div>/)[1]
  .replace("<code>https://ingestion.njoyy.streampay.cloud</code>", () =>
    `<span class="nj-codechip"><code>https://ingestion.njoyy.streampay.cloud</code>${copyBtn("https://ingestion.njoyy.streampay.cloud")}</span>`);

// ---------- home ----------
const latest = sections.whatsnew.body.match(/<details class="cl"(?: open)?>\s*<summary><span class="cl-date">([\d-]+)<\/span>\s*([\s\S]*?)<\/summary>/);
const journey = JOURNEY.filter(g => g.step).map(g => `<li class="nj-journey__step"><a class="nj-journey__link nj-glass nj-glass--card nj-glow-hover" href="#${g.ids[0]}">
          <span class="nj-journey__num" aria-hidden="true">${g.step}</span>
          <span class="nj-journey__title"><span class="nj-visually-hidden">Step ${g.step}: </span>${g.name}</span>
          <span class="nj-journey__meta">${g.ids.map(id => LABEL[id]).join(" · ")}</span>
          ${icon("arrow", "nj-journey__arrow")}</a></li>`).join("\n        ");
const home = `        <section class="nj-page nj-home" id="overview" data-group="home" aria-labelledby="overview-h">
          <h1 class="nj-hero__title" id="overview-h" tabindex="-1">Partner integration guide</h1>
          <div class="nj-hero__rule" aria-hidden="true"></div>
          <p class="nj-hero__lead">${lead}</p>
          <div class="nj-callout nj-prose" role="note">${baseNote}</div>

          <h2 class="nj-block-label">How delivery works</h2>
          <ol class="nj-journey">
        ${journey}
          </ol>

          <h2 class="nj-block-label">Choose a delivery method</h2>
          <div class="nj-cards">
            <a class="nj-card nj-card--featured nj-glass nj-glass--card nj-glow-hover" href="#json">
              <span class="nj-card__title">JSON API ${icon("arrow", "nj-card__arrow")}</span>
              <span class="nj-card__meta">Recommended, self-serve</span>
            </a>
            <a class="nj-card nj-glass nj-glass--card nj-glow-hover" href="#ernapi">
              <span class="nj-card__title">ERN 4.3 XML / CSV ${icon("arrow", "nj-card__arrow")}</span>
              <span class="nj-card__meta">Over the API</span>
            </a>
            <a class="nj-card nj-glass nj-glass--card nj-glow-hover" href="#sftp">
              <span class="nj-card__title">SFTP ${icon("arrow", "nj-card__arrow")}</span>
              <span class="nj-card__meta">Automated, bulk</span>
            </a>
          </div>

          <h2 class="nj-block-label">Latest update</h2>
          <a class="nj-latest nj-glass nj-glass--card nj-glow-hover" href="#whatsnew"><time datetime="${latest[1]}">${fmtDate(latest[1])}</time><span class="nj-latest__title">${latest[2].trim()}</span><span class="nj-latest__more">All updates ${icon("arrow")}</span></a>
        </section>`;

// ---------- sidebar nav: Home + one accordion per journey group ----------
const navItem = id => `<a class="nj-navitem" href="#${id}">${LABEL[id]}${tagHtml(id, NAV_TAGS)}</a>`;
const nav = [`<a class="nj-navitem nj-navitem--home" href="#overview">Home</a>`,
  ...JOURNEY.map(g => `<details class="nj-navgroup" data-group="${g.key}">
          <summary>${g.step ? `<span class="nj-navgroup__step" aria-hidden="true">${g.step}</span>` : `<span class="nj-navgroup__step" aria-hidden="true">≡</span>`}<span>${g.short || g.name}</span>${icon("chevron", "nj-chevron")}</summary>
          <div class="nj-reveal"><div class="nj-reveal__inner"><div class="nj-navgroup__items" data-nj-stagger>
            ${g.ids.map(navItem).join("\n            ")}
          </div></div></div>
        </details>`)].join("\n        ");

const tpl = fs.readFileSync(new URL("./shell.html", import.meta.url), "utf8");
const out = tpl
  .replace("{{NAV}}", () => nav)
  .replace("{{HOME}}", () => home)
  .replace("{{SECTIONS}}", () => rendered);
fs.writeFileSync(OUT, out);
console.log("wrote", OUT, out.length, "bytes;", ORDER.length, "sections");
