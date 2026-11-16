# AdsInTxt — Brand Guide (Phase 1 findings)

Source of truth: the live website <https://adsintxt.com/> and the "See how it works" presentation <https://adsintxt.com/presentation_home.html>, both inspected in a real browser on 2026-11-02. Values marked **(computed)** were read from the rendered page's CSS; values marked **(visual)** were judged from screenshots and should be confirmed against source artwork.

## 1. Two visual layers

AdsInTxt currently has **two related but different looks**. The video should decide which to lead with (see open questions in `VIDEO_BRIEF.md`).

| Layer | Where | Mood |
|---|---|---|
| **Marketing site** | adsintxt.com homepage, `/login` | Soft pastel gradient, 3D-style illustrations, dark charcoal sections, rounded pill buttons |
| **Product presentation** | `presentation_home.html` (the "See how" deck) | Warm cream cards on deep violet-black, orange accent, monospace micro-labels, realistic mini-UIs |

The presentation is the closest thing to the real "product UI language" and the richest source of ready-made diagrams, so it is the recommended base for the explainer.

## 2. Logo

- Wordmark **adsintxt** in a heavy, rounded, outlined black display lettering; the letters **"in"** are highlighted in orange/yellow (**visual**). It reads "ads **in** txt" — the logo itself says "ads in text".
- Image file used by the site: `https://adsintxt.com/images/logo-intxt-sm.png` (not downloaded; see Outstanding items).
- The presentation uses a different, simpler mark: a small orange speech-bubble icon next to the lowercase text `adsintxt.com` in IBM Plex Sans (**visual**).

## 3. Colors

### Marketing site (computed)
| Role | HEX |
|---|---|
| Declared brand color (`--base-color`) | `#2946F3` (blue) — declared in CSS; barely visible on the pages inspected |
| Primary dark / buttons / dark sections | `#232323` (also `#1F1F1F` for dark section backgrounds) |
| Body text | `#222222`, `#1F1F1F` |
| Muted text (`--medium-gray`) | `#717580` |
| Light section background | `#E9ECEF` (page gray), `#F7F7F7` (`--very-light-gray`) |
| White | `#FFFFFF` |
| Pink tag gradient | `linear-gradient(90deg, #FFE8F0, #FFFFFF)` (the small uppercase "KEYWORD SCANNING" / "EASY IMPLEMENTATION" tags) |
| Hero background | pastel lavender → pink → soft blue cloud gradient with white sparkles (**visual**, built from image/blur, no single HEX in CSS) |
| Login "Sign in" button | Bootstrap-style blue (`#0D6EFD`-like, **visual**) |

Shadows: `0 10px 25px rgba(0,0,0,.15)`, `0 20px 60px rgba(0,0,0,.08)`, `0 12px 30px rgba(0,0,0,.08)`.

### Product presentation (computed, final rendered values)
| Role | HEX |
|---|---|
| **Accent orange** (highlighted keywords, tags, progress bar) | `#FF6A1F` (lighter `#FF8C4A`, deeper `#E85B18`) |
| **Accent violet** | `#8D78F6` |
| Ink (headings) | `#1C1538` |
| Soft ink (body) | `#443A69` |
| Muted | `#7C7099` |
| Night background | `#090316` (panel tones `#18083D`, `#22104F`) |
| Cream surface / card | `#FFF8F1` (variants `#FFF1E4`, `#F7E2D2`) |
| Hairlines | `#ECDDD4`, `#F5EAE4`; on dark `rgba(196,176,255,.18)` |
| Success green (dashboard) | `#0F9D6B` on `#E9FBF3` |
| Error red (✕ tags) | `#D9534F` on `#FDEEEE` |
| Dark "ad pop-up" card | deep navy (**visual**, ≈ `#0E2138`–`#122A44`) |

> The presentation stylesheet contains an older cyan theme (`#00B8D4`) that is overridden at runtime; the orange/violet theme above is what actually renders.

## 4. Typography

| Layer | Family | Notes |
|---|---|---|
| Marketing site | **Source Sans 3** (Google/Fontsource) | Nav 18px/500; buttons 16px; tabs 18px/500–600 |
| Presentation | **IBM Plex Sans** (400/500/600/700) for headings and body, **IBM Plex Mono** (500/600) for small uppercase labels such as `ARTICLE / SPORTS`, `MATCHED AD`, `CONTEXT MATCH` | H2 ≈ 42px, tight tracking, bold |

Both are free Google Fonts — fine to use inside Remotion/HyperFrames.

## 5. Buttons and UI components

- **Marketing buttons:** fully rounded pills (`border-radius: 50px`), `#232323` fill, white text, 16px. Hero CTA "See how it works"; "Login" top-right. A white pill variant sits on the dark section ("See how").
- **Tabs:** text tabs with a rounded-top underline (radius `6px 6px 0 0`); active = `#232323`, bold; inactive = `#717580`. Five tabs: Keyword Scanning → Keyword Classification → Campaign Creation → Campaign Display → Campaign Analytics.
- **Presentation cards:** cream rounded cards (radius ≈ 18px), soft long shadow, gradient-orange rounded-square icon tiles, mono micro-labels.
- **Browser-window mockups:** three-dot window chrome, grey placeholder text lines, the highlighted keyword drawn as **orange text with an orange underline** and a soft peach highlight.
- **Ad pop-up:** dark navy rounded card with an orange/pink gradient icon, tiny mono label `AD · RELEVANT ADVERTISEMENT`, bold title ("Flights & Hotels in Miami"), grey subline ("Triggered by the keyword “trip”"). It floats directly above the keyword.
- **Match connectors:** thin dotted/curved lines linking a keyword to an ad card; a `98%` "context match" readout.
- **Admin dashboard mock (illustrative):** dark title bar with `LIVE` pill, three KPI tiles with sparklines (Monetized Articles, Relevant Impressions, Content Revenue), horizontal gradient bars per category (Travel, Sports, Auto). Labeled "Illustrative Data" on the site.

## 6. Backgrounds, gradients, shapes, layout

- Marketing: very light pastel gradients with blurred circular "clouds" and four-point sparkles; alternating light-gray and near-black full-width sections; generous whitespace; centered max-width content; illustrations on one side, copy on the other.
- Presentation: 16:9 stage designed at **1280×720**; deep violet-black page with a cream rounded "slide" card (light slides) or full dark slides (cover, integration, CTA) with soft orange/violet glows; mono eyebrow label with a short orange rule above every heading; dot pager and thin gradient progress bar.
- Corners are rounded everywhere (pills 50px, cards ~18px, windows ~12px). Shadows are soft and low-contrast. No hard borders; hairlines only.

## 7. Motion and interaction

Observed on the site and presentation (CSS keyframes found: `float`, `rise`, `tap`, `slideEnter`):
- Marketing hero: headline and copy appear tilted/perspective-skewed and settle in; background illustration (megaphone "AD" card over a page) gently floats; sparkles twinkle.
- Tabs: cross-fade between five illustrations (`intext-homepage-tab1…5.png`).
- Presentation: staggered "rise" entrances for headings and cards, slide-enter transition, a "tap" animation on slide 5 that simulates a click on the highlighted keyword and then opens the ad pop-up above it. Navigation by arrow keys, dots, fullscreen button.
- Overall tone: calm, smooth, ease-out; nothing flashy or bouncy.

## 8. Illustrations on the marketing site

Isometric 3D-style flat illustrations in soft blues/oranges/lavender: megaphone with an "AD" card and target (hero), magnifying glass over a data window (scanning), people interacting with a browser window containing code, shield and gears (easy implementation). They are the site's own assets (not stock).

## 9. Voice and wording (from the site)

Calm, professional, benefit-led, slightly formal. Examples: "Advertising becomes part of the article.", "The article remains the focus.", "Visibility without intrusion." Naming is inconsistent: **AdsInTxt** (site/logo) vs **Ads in Text** / **Ads In Text** (presentation). See open questions.

## 10. Guidance for the explainer video

1. Reuse the presentation's mini-UIs (article card + highlighted keyword + dark ad pop-up) as the hero visual language — they already show the product's real behavior.
2. Palette: cream `#FFF8F1`, night `#090316`, ink `#1C1538`, orange `#FF6A1F`, violet `#8D78F6`; use `#232323` / `#E9ECEF` only if bridging to the marketing site.
3. Fonts: IBM Plex Sans + IBM Plex Mono.
4. Keep the keyword treatment (orange text + underline) consistent in every scene — it is the one visual idea the viewer must learn.
5. Motion: ease-out, short staggered rises, gentle float; avoid bounce or whip transitions.

## Completion status
Complete for everything publicly visible. **Not covered:** the logged-in admin dashboard (requires credentials; Phase 1 did not sign in) and the exact logo source files (not downloaded).
