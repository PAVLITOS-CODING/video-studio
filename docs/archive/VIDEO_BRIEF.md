# AdsInTxt — Explainer Video Brief (direction only, for approval)

Status: **draft direction.** No script, storyboard or video exists yet; those come after you approve this. Everything below about the product is taken from adsintxt.com and its "See how it works" presentation. Anything not on those pages is listed in section 8 as unverified, not assumed.

## 1. What AdsInTxt is — in very simple language

> When you read an article on a website, some words in it are special. Tap a special word and a small, helpful card pops up next to it — for example, tap "hotel" in a story about Crete and it offers a hotel in Crete. AdsInTxt is the tool that finds those words and picks the right card for each one.

Slightly more precisely (still plain): AdsInTxt reads a website's articles, finds words that match something a business offers, and shows that business's ad *inside the text*, right on that word, instead of in a banner or a pop-up that covers the page.

Two kinds of people are involved, and the site itself defines both in one line each:
- **Publisher** — the website that publishes the article.
- **Advertiser** — the business being promoted.

(And the **reader**, who is the person the whole idea is designed to respect.)

## 2. The real problem it solves (as the website frames it)

From slide 2, "When advertising lacks relevance, readers disengage":
1. **Intrusive placement** — a pop-up or banner covers the article and the reader has to find the little ✕ to dismiss it.
2. **Poor timing / no relevance** — a reader researching holidays is shown an unrelated product, so the ad is ignored.

Why it matters (website's logic): readers want to read, not hunt for a close button; ads that don't match what's being read get overlooked; so publishers and advertisers both lose the value of that ad space.

## 3. Everyday example

**Primary (taken from the product's own deck): the Crete holiday article.**
A reader opens "How to Plan Your Holiday in Crete". They read about finding a hotel. The word **hotel** is highlighted; the ad "Find a Hotel in Crete" sits right there. The reader was already thinking about a hotel — so the ad is *useful*, not an interruption.

**Contrast shown first:** the same article with an unrelated "50% Discount" banner covering the text and a tiny ✕ — the annoying version everyone recognizes.

**Optional five-year-old bridge (my suggestion, not a product claim — needs your OK):** a picture book where, when you read the word "ice cream", a tiny sign points to the ice-cream shop. Use only if the Crete story alone isn't clear enough; it must never be presented as how the product literally works.

## 4. How the solution works (from slide 4 and the homepage tabs)

Website slide 4, "Four Straightforward Steps":
1. **Analyzes the article** — identifies the main topic and meaning.
2. **Identifies relevant keywords** — e.g. Crete, hotel, ferry tickets.
3. **Matches the advertisement** — each keyword paired with a suitable business/service/product (hotel → hotel ad).
4. **Displays it in context** — the ad appears discreetly at the keyword, without hiding the article.

Homepage tabs describe the same pipeline in product terms: Keyword Scanning (finds every URL, reads titles and content) → Keyword Classification (organizes into categories; context and sentiment) → Campaign Creation (ready-to-launch campaigns "within minutes") → Campaign Display (injects ads into content in real time) → Campaign Analytics (performance metrics).

To use it (slide 10): **1.** add one small script to the site, usually in the footer; **2.** open the administration dashboard to create ads, configure campaigns, choose categories/keywords; **3.** activate — ads appear in relevant articles and performance can be monitored. The site continues to work as before.

## 5. Real application screens and interactions worth showing

All of these exist on the site/presentation today:
- The **article with a highlighted keyword** and the **dark ad pop-up** that opens above it (slide 5, "Click the Highlighted Keyword"). This is the single most important real interaction.
- The **intrusive pop-up vs. relevant in-text card** comparison (slide 2).
- **Keyword → ad matching** with the connector lines and the match readout (cover and slide 4).
- The **footer script snippet** `<script async src="…/js/intext.min.js"></script>` in `footer.html` (slide 10) — shown only as "one small line", never explained as code.
- The **setup diagram**: Your Website → Ads in Text → Campaigns, with "Integration Active — your website continues operating as before" (slide 10).
- The **publisher overview dashboard** (KPI tiles + category bars) — labeled "Illustrative Data" on the site, so it must stay labeled or be redrawn as clearly illustrative (slide 8).
- The **advertiser-side example** (article page with an Athens hotel ad, slide 9).
- Homepage tab illustrations (scanning, classification, campaign creation, display, analytics) as brand imagery.

Not available yet: any real recording of the logged-in admin dashboard (see section 8).

## 6. Motion graphics vs. interface recordings

| Use **motion graphics** (rebuilt in Remotion/HyperFrames from the real UI) | Use **real interface footage / screenshots** |
|---|---|
| The "annoying ad" problem: banner sliding over text, the hunt for the ✕ | The real presentation interactions (keyword tap → pop-up), screen-captured or faithfully rebuilt |
| The invisible work: an article being "read", keywords lighting up, lines snapping to matching businesses | The homepage and its five tab illustrations |
| Who's who: reader, publisher (website), advertiser (business) as simple icons | The footer script line (real code text) |
| The three-step setup as a clean animated diagram | The admin dashboard — **only once you provide access or approved screenshots** |
| Before/after comparison and benefit summary | Final end card with the real logo and URL |

Principle: any idea that needs a sentence to explain gets a picture that *does* the thing instead — keywords light up, a line draws to a card, the card appears. Narration only labels what is already visible.

## 7. Suggested narrative structure (beats, not a script)

Target ~90–150 s; clarity beats length.

1. **A familiar annoyance (problem).** Someone reading an article; an unrelated ad covers the text; they look for the ✕.
2. **Why it matters.** Readers leave the ad; ad never helps the business; the website's space is wasted. Keep it to two quick visual beats.
3. **A different idea (solution).** Same article, no banner. One word glows. A small card opens right there with something actually useful (Crete → hotel).
4. **Who's involved.** Reader, website (publisher), business (advertiser) — one icon each, one plain-English label each.
5. **How it works, step by step.** The four steps from the site: read the article → spot the words → match a business → show the card at the word. One animated pipeline, no jargon.
6. **How you start.** One small line added to your website; then create your ads in the dashboard; then it's live. Reassure: the website keeps working as before.
7. **What you gain.** For the website: extra value from articles it already has, including older ones. For the business: shown where interest already exists. For the reader: reading isn't interrupted.
8. **Close.** Logo, tagline in the site's own words, URL. (A call to action should follow whatever the site actually offers — a demonstration/contact, per slide 12.)

Jargon rule: say "website owner" before "publisher", "business" before "advertiser", "highlighted word" before "keyword", and never use "contextual targeting", "monetize", "impressions", "CMS" without a visual that defines them first. If a term can't be shown, drop it.

## 8. Unanswered questions and details requiring verification

**Product facts the site does not state (do not claim in the video until confirmed):**
1. **How the website owner earns money** — the deck says "Additional Revenue Stream" but gives no model (per click? per view? revenue share?). Safe wording today: "extra value from existing articles".
2. **How advertisers pay / pricing** — not stated anywhere.
3. **Does the pop-up open on click, hover, or both?** Slide 5 says "click"; its body text says "a compact pop-up opens above the keyword". Confirm real behavior and whether it's a reader click.
4. **What the "AI" actually does** (homepage says "AI-powered") and what "sentiment analysis" means in practice — avoid detailed claims.
5. **How ads are chosen when several advertisers want the same keyword.**
6. **Any limits** (number of ads per article, ad formats beyond the pop-up card, languages, supported site platforms).
7. **Privacy / data practices** (cookies, tracking, reader data). Privacy Policy exists at `/tos#privacy`; not reviewed in depth in Phase 1.
8. **Are the numbers real?** The cover's "98% context match" and the dashboard KPIs are demonstration values ("Illustrative Data"). Video must not present them as results.
9. **Is the "Live" dashboard in slide 8 / the setup panel in slide 10 an accurate picture of the real admin UI?** Need real screenshots to confirm.
10. **Do the sample publishers/brands in the deck (Crete, Messi/World Cup, "travelstory.gr", Panathinaikos/Bonga) have usage rights for a public video?** Real people, teams and a site name appear. Recommend generic stand-ins (e.g. invented "Daily Travel" site, fictional football player) unless cleared.

**Naming/branding:** AdsInTxt vs "Ads in Text" vs "Ads In Text"; and the presentation footer reads "Give IT · adsintxt.com". Which name is spoken in narration? Is "Give IT" a company name to show?

**Creative decisions for you:**
- Lead with the **marketing-site look** (pastel, black logo) or the **presentation look** (cream/violet/orange)? Recommendation: presentation look, with the black wordmark logo on the intro/outro.
- Narration: voiceover (which language? the site is in English, the contact details are Greek) or captions only? If voiceover: a human recording, or a free local TTS (needs your approval; no paid APIs configured).
- Language(s): English only, or also Greek?
- Audience emphasis: website owners first, advertisers first, or both equally?
- Music/sound design: yes/no, and from where (must be royalty-free or your own).
- Where will it live (homepage hero, sales deck, both)? Affects length and end-card.

**Access needed to go further:** your OK to (a) save the site's logo and illustration files into `brand-assets/`, (b) provide screenshots or a screen recording of the real admin dashboard, and (c) confirm the claims above.
