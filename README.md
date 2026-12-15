# Pvot website

The website for [Pvot](https://github.com/PVOT-OSS): open-source apps that replace
Google's everyday Android apps, with one design. Built with [Jekyll](https://jekyllrb.com/).

## Run it locally

```sh
bundle install
bundle exec jekyll serve      # http://127.0.0.1:4000
```

Build the static site into `_site/`:

```sh
JEKYLL_ENV=production bundle exec jekyll build
```

## Check it

The same checks run in CI on every push and pull request, and a push only deploys if they pass.

```sh
bundle exec jekyll build
ruby scripts/check.rb      # data fields, links and #anchors, copy rules, size budgets, review dates
npm ci                     # once: installs axe-core
node scripts/audit.mjs     # every page in headless Chrome at 320, 360, 390 and 1280 px
```

- `check.rb` fails on a missing or unknown field in `_apps` or `_data`, a link or anchor that
  points nowhere, banned copy (store names, "forked from LineageOS", any email but
  contact@pvot.tech, British spellings), files over budget, and a `review_by:` date in `_data`
  that has passed. Text that must stay word for word goes between `<!-- lint:off -->` and
  `<!-- lint:on -->`.
- `audit.mjs` fails on anything wider than the screen or cut off by its box, JavaScript and
  console errors, files that 404, and serious accessibility problems found by axe. Pass paths
  to check only some pages: `node scripts/audit.mjs /try/ /compare/`.
- A running `jekyll serve` rewrites `_site` whenever a source file changes, and keeps the
  `_config.yml` it started with. Restart it after changing the config.

## How it is organized

| Path | What it is |
|------|------------|
| `_apps/*.md` | One file per app. Front matter (title, tagline, category, icon, status, repo, summary, features) is the single source of truth. |
| `_posts/*.md`, `news.html` | News at `/news/`, newest first, and the Atom feed at `/feed.xml` (jekyll-feed). |
| `_data/categories.yml` | Categories, each with its glyph `color` and the `blobs` that tint its app pages. |
| `_config.yml` | Site metadata, social links, the nav. |
| `_layouts/` | `base.html` (shell) and `app.html` (per-app page). |
| `_includes/` | `head`, `header` (glass nav), `footer`, `logo`, `app-icon`, `controls`. |
| `assets/js/glass.js` | PvotLib's liquid glass (`PvotGlass.kt`) ported from AGSL to WebGL, plus `PvotLiveBackground`. |
| `assets/js/main.js` | Nav, reveals, filters, switches, sliders, the glass lab. |
| `assets/js/try.js` | Try Pvot: on `/try/` (`try.html`) a whole phone with a launcher; on the home page, tapping an app opens it in a phone over the page. Both read `_includes/try-data.html`. Apps with screenshots show them; Calculator and Clock are small working rebuilds. Icon names it uses are written as `ms('name')` for `scripts/fonts.sh`. |
| `assets/css/main.scss`, `_sass/pvot/` | All styles, one partial per part of the site, compiled into `/assets/css/main.css`. `main.scss` lists them in cascade order: a later partial overrides an earlier one, so add new ones in the right place. Colors are tokens in `_sass/pvot/_tokens.scss` (PvotLib's dark palette); white and black overlays are written `rgba(var(--tint), 0.06)` and `rgba(var(--shade), 0.4)`, so a light theme only changes the tokens. The Try Pvot phone (`_try.scss`) keeps its own colors on purpose. |
| `assets/screens/`, `_data/screens.yml` | App screenshots, pulled from each app repo's fastlane metadata by `python3 scripts/screens.py [app…]`. |
| `index.html`, `apps.html`, `pvotlib.html`, `about.html`, `contribute.html`, `privacy.html` | The pages. |

### The glass

Any section can be a stage the glass sees through:

```html
<section class="stage" data-stage data-live>        <!-- data-live: the drifting PvotLiveBackground -->
  <span data-paint>Headline</span>                   <!-- drawn into the backdrop, so glass bends it -->
  <i data-paint="box" style="--fill:#8577FF"></i>    <!-- a shape drawn into the backdrop -->
  <div data-glass="clear"></div>                     <!-- clear | regular | thick -->
</section>
```

Options: `data-blobs`, `data-seed`, `data-dim` on the stage; `data-glass-ref` (reference size, default 46),
`data-glass-blur`, `data-glass-strength`, `data-glass-lift` (turns to a lens while held),
`data-glass-rest="#fff"` (opaque at rest, like a switch knob), `data-glass-press`, `data-drag`
on glass. `data-paint` text must be a single line. Without WebGL everything falls back to CSS frost.
In Chromium the nav bar also bends the page under it through an SVG displacement filter.

### Depth

The site is built in layers. Mark them in markup and `main.js` does the motion:

- `data-plane` (optionally a number, the depth multiplier) on a section's content: it slides against
  the silk with the pointer, phone tilt and scroll. In a glass section, put painted things inside it;
  the shader moves the painted layer with it, so nothing repaints.
- `data-recede` on a section: it sinks back (scale, fade, rounded corners) as it scrolls away.
- `data-tilt` on a card, `.icon-link` or `.row`: it leans toward the pointer and catches a sheen.
- Text and cards outside glass sections arrive from depth automatically (`.rv`); elevation comes
  from the `--rim` and `--e1`..`--e3` tokens in `_sass/pvot/_tokens.scss`.

### Adding or updating an app

Create `_apps/<slug>.md`:

```yaml
---
order: 29
title: Camera
tagline: Point and shoot.
category: media          # media | communication | everyday | life | tools | design
icon: photo_camera       # a Material Symbols Rounded name
status: stable           # stable (Available) | beta | soon (In development)
repo: Aperture           # repo under github.com/PVOT-OSS, optional
summary: One sentence describing the app.
features:
  - A feature
---
```

Shipping apps (stable or beta) light up in full color and sit in the home page's dock; the rest
are dark, themed icons. When an app has a real launcher icon, render it with
`python3 scripts/app-icon.py <app>/src/main/res assets/icons/<slug>.svg` and set
`app_icon: /assets/icons/<slug>.svg`; pages and link previews then use it instead of the glyph. If you use a new icon, run `./scripts/fonts.sh` so the glyph is in the font subset, and
`ruby scripts/og.rb` for the app's link preview.

### Posting news

Add `_posts/YYYY-MM-DD-slug.md`; it publishes at `/news/slug/` and in `/feed.xml`:

```markdown
---
title: "Messages 1.0.10: reliable MMS and SMS"
description: "One sentence. It shows on /news/, in link previews and in feed readers."
links:
  - { t: "Release 1.0.10 on GitHub", u: "https://github.com/PVOT-OSS/Messages/releases/tag/v1.0.10" }
---
The post, in Markdown. Keep to what the release notes or the repo can show.
```

### SEO, previews and fonts

- **Titles and descriptions** come from front matter: `seo_title` and `description` win; app pages
  build "Pvot <title> · Open-source <kind> for Android" from each app's `kind`, and use its `summary`.
- **JSON-LD** is in `_includes/schema.html` (Organization, WebSite, WebPage; MobileApplication and a
  breadcrumb on app pages; SoftwareSourceCode on /pvotlib/).
- **Link previews** (Open Graph, 1200x630) live in `assets/og/`. After adding or renaming an app run
  `ruby scripts/og.rb` (uses your local Chrome, headless) and commit the images.
- **Fonts are self-hosted** in `assets/fonts/`; nothing loads from Google. After using a new icon name
  anywhere, run `./scripts/fonts.sh` to rebuild the icon subset.
- `404.html` is served by GitHub Pages for any missing URL, and `llms.txt` is generated from the app data.

## Deploy

Pushing to `main` builds, checks and deploys automatically via GitHub Actions
(`.github/workflows/jekyll.yml`). Pull requests run the checks without deploying, and a weekly
run catches `review_by:` dates that pass while nobody is pushing. In the repo's **Settings → Pages**, set the
source to **GitHub Actions**.
