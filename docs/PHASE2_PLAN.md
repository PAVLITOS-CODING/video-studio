# Phase 2 — working plan (DRAFT, captured at migration time; nothing built yet)

Status at migration: the user replied "Approved, start Phase 2" to `VIDEO_BRIEF.md`. Claude loaded the Remotion skills and designed the plan below, then tried to install two Remotion packages (`npx remotion add @remotion/google-fonts @remotion/transitions`); **the user rejected that command and asked for the migration instead.** So: **no Phase 2 file exists, no packages were added, `SCRIPT.md` / `STORYBOARD.md` were not written, nothing was rendered.** This file only preserves the thinking so it need not be redone. The user has not yet answered the open creative questions in `VIDEO_BRIEF.md` §8 — the defaults below are Claude's recommendations and should be confirmed (one short question to the user) before heavy building.

## Defaults assumed (confirm with the user)
- Look: the **presentation look** (cream `#FFF8F1`, night `#090316`, ink `#1C1538`, orange `#FF6A1F`, violet `#8D78F6`; IBM Plex Sans + IBM Plex Mono). Wordmark: typographic "ads **in** txt" placeholder (orange "in") — the real logo file has not been downloaded (needs the user's OK).
- Language: English. **Captions only** for the first cut (no voiceover yet); caption lines double as the future narration script. No music.
- 16:9, 1920×1080, 30 fps, target ≈ 110 s.
- Fictional stand-ins instead of the deck's real names (no Messi/Panathinaikos/travelstory.gr). The Crete → hotel story (from the deck) is the primary example.
- Remotion only for the first cut (one composition, scenes in a `TransitionSeries` with 15-frame fades). HyperFrames stays available for later animated pieces.
- Per the Remotion skill: open Studio preview (`npx remotion studio --no-open`, then open the printed URL in the in-app browser) and **do not render to MP4 until the user explicitly asks**.

## Technical plan
Add packages: `npx remotion add @remotion/google-fonts @remotion/transitions` (inside `video-projects/remotion-studio`). New folder `src/explainer/`: `theme.ts` (colors + `loadFont` for IBM Plex Sans 400–700 and IBM Plex Mono 500/600), `ui.tsx` (Backdrop, Captions, Wordmark, BrowserWindow, CreteArticle with keyword highlight states / scan beam / popup, AdCard (dark navy pop-up with mono "AD · RELEVANT ADVERTISEMENT" label), Cursor with click ripple, simple SVG icons), one component per scene, `Explainer.tsx` (TransitionSeries), then register `<Composition id="Explainer" … durationInFrames={3330} fps={30} width={1920} height={1080}/>` in `src/Root.tsx` (keep the existing `MyComposition` and `SmokeTest`). Keep `useCurrentFrame` in small components; drive all motion with `interpolate`/`spring` (no CSS transitions). Safe area ≥ 80 px sides / 100 px top-bottom; headline ≥ 84 px, supporting text ≥ 44 px, captions ≈ 46 px.

CreteArticle layout idea (so the popup never hides text): eyebrow "TRAVEL · GREECE", title "How to Plan Your Holiday in Crete", a hero-image gradient block (≈190 px) where the pop-up lands, then paragraph L1 "Planning a trip to Crete? Start with a **hotel**," L2 "then look for **ferry tickets** to reach the island." Popup is absolutely positioned above the keyword, right-aligned to it.

## Scene list (frames at 30 fps; total 3450 − 8×15 transition overlap = 3330 ≈ 111 s)
| # | Scene | Frames | Content | Caption lines (= future narration) |
|---|---|---|---|---|
| 1 | The annoyance | 360 | Reader on the Crete article; an irrelevant "50% DISCOUNT" banner slides over the text; cursor hunts for the tiny ✕ | "You're reading something you like." / "Then an ad jumps in front of it." / "And now you have to find the tiny ✕." |
| 2 | Why it matters | 300 | Two mini cards (scaled article): ad covers the page / ad unrelated to the story | "Ads that cover the page are annoying." / "Ads that have nothing to do with the story get ignored." / "Readers disengage — and the ad is wasted." |
| 3 | The idea (dark) | 240 | "What if an ad could be helpful instead?" → wordmark reveal, label "ADVERTISING WITHIN CONTENT" | "Meet AdsInTxt." / "It puts the ad inside the text — right where it helps." |
| 4 | Who's who | 300 | Three icon cards: Reader, Website owner (also "publisher"), Business (also "advertiser") | "Three people are involved." / "A reader. A website owner. And a business." |
| 5 | The demo | 420 | Crete article: "hotel" glows, cursor taps, small card "Find a Hotel in Crete" opens above it | "Some words in the article glow." / "Tap one, and a small card opens right there." / "Nothing is covered. The reader stays in the story." |
| 6 | How it works | 780 | Four steps on one stage (≈6.5 s each): scan beam reads the article → keywords Crete / hotel / ferry tickets light up as chips → chips link to business cards (hotel → Hotel ad, ferry tickets → Ferry ad; labeled as examples) → card appears at the word | one short caption per step ("The software reads the article.", "It spots the words a business might care about.", "It matches each word with a business that fits.", "And shows the card right on the word.") |
| 7 | How you start | 420 | Left list 1-2-3; right: code card `footer.html` with the real script tag, flow diagram Your Website → AdsInTxt → Campaigns, "Integration active ✓ — your website continues operating as before" | "Add one small line to your website — usually in the footer." / "Create your ads and choose the words they should appear on." / "Switch it on. Your website keeps working as before." |
| 8 | What you gain | 420 | Three icon columns: Reader, Website owner, Business — short labels only (captions carry the sentences) | "Readers aren't interrupted." / "Website owners get more value from articles they already have — even older ones." / "Businesses are shown where interest already exists." |
| 9 | Close (dark) | 210 | Big wordmark, "Advertising becomes part of the article." (deck wording), "See it in action on a real article." + `adsintxt.com` | on-screen text only |

Claims discipline: only wording supported by `docs/ADSINTXT_SOURCE_NOTES.md`; "Illustrative" labelling for any dashboard-like visual; never state revenue figures or payment model; hotel/ferry advertisers are generic illustrative examples.

## Then
Write `SCRIPT.md` and `STORYBOARD.md` from this table (the user wanted these as deliverables after approval), build the components/scenes, check frames in Studio (screenshots), iterate with the user, then — only when asked — render to `exports/` and optionally add narration (user recording or an approved free local TTS) and Whisper-generated captions.
