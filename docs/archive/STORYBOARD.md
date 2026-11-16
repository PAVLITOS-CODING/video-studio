# STORYBOARD — AdsInTxt explainer (1920×1080, 30 fps, 3330 frames)

Look: presentation style. Cream `#FFF8F1`, night `#090316`, ink `#1C1538`, soft ink `#443A69`, orange `#FF6A1F`, violet `#8D78F6`. IBM Plex Sans (text) + IBM Plex Mono (micro-labels). Motion: ease-out rises, gentle float, 15-frame fades between scenes; no bounce. The keyword is **always** orange text + orange underline + soft peach highlight. Safe area ≥ 80 px sides / 100 px top-bottom. Captions ≈ 46 px, bottom-centre, one line at a time.

Scenes are in a `TransitionSeries` (9 scenes, 8 × 15-frame fades): 3450 − 120 = 3330 frames.

| # | Scene | Frames | Visuals and motion |
|---|---|---|---|
| 1 | The annoyance | 360 | Cream stage. Browser window with article "How to Plan Your Holiday in Crete". A "50% DISCOUNT / Irrelevant Advertisement" banner slides over the text; cursor drifts around, hunts for a tiny ✕, hovers it. |
| 2 | Why it matters | 300 | Two scaled-down article cards side by side. Left: ad covering the page (✕ tag "Intrusive placement"). Right: unrelated product ad (✕ tag "Not related to the story"). Cards desaturate at the end. |
| 3 | The idea (dark) | 240 | Night background, violet/orange glow. "What if an ad could be helpful instead?" fades to the wordmark; mono label "ADVERTISING WITHIN CONTENT". |
| 4 | Who's who | 300 | Three cream cards rise in sequence: Reader, Website owner ("publisher"), Business ("advertiser"); simple SVG icons. |
| 5 | The demo | 420 | Crete article, no banner. "hotel" glows; cursor moves in, taps with a ripple; a compact dark card "AD · RELEVANT ADVERTISEMENT — Find a Hotel in Crete" opens above the word. The text stays fully visible. |
| 6 | How it works | 780 | One stage, four steps (≈195 frames each) with a step counter 01–04: scan beam reads the article → chips Crete / hotel / ferry tickets light up → chips connect by thin lines to two business cards (Hotel ad, Ferry ad; labelled "Examples") → card appears on the word. |
| 7 | How you start | 420 | Left: list 1-2-3. Right: code card `footer.html` with the single script line; flow diagram Your Website → AdsInTxt → Campaigns; "Integration active ✓ — your website continues operating as before". |
| 8 | What you gain | 420 | Three columns: Reader / Website owner / Business, one short label each (captions carry the sentences). |
| 9 | Close (dark) | 210 | Night background. Big wordmark, "Advertising becomes part of the article.", "See it in action on a real article.", `adsintxt.com`. |

## Fictional stand-ins
Site name in browser chrome: "Daily Travel" (invented). The deck's sports example (real player, team, site) is **not used**; the Crete hotel story is the single running example.

## Claims discipline
Only wording found in `docs/ADSINTXT_SOURCE_NOTES.md`. No numbers (no "98%", no revenue). Any dashboard-like visual would be labelled "Illustrative". No personal contact details.
