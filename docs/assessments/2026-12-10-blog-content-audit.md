# Scrutinizer blog and site essays: content audit

2026-12-10. Read-only audit of `scrutinizer-www` at `origin/master` `b26bd38` (a clean export, not the working checkout). App facts are from `scrutinizer2025` `origin/main` (`CHANGELOG.md`, `README.md`, `shared/modes.json`), at v2.9.1.

Paths below are relative to `scrutinizer-www/src/`. Line numbers are lines of the HTML source.

Asked by Andy: "lets do a content audit of our blog and essays, look for consistency and clarity oppportunites, feel free to roadmaip opportunities".

## Summary

The blog has 16 published pages (10 release posts, 5 tech briefs, 1 unlisted history page) and 3 HTML drafts. The October 2026 citation pass left 29 dated correction callouts across 13 pages, and those callouts are accurate where I could compare them with the changelog. What remains falls into five groups:

1. Three tech briefs still state a claim in the body that their own callout, or another post's callout, says is wrong.
2. The same quantity has different values in different posts (red-green half-sensitivity, fovea size, E2, the cardinal-edge advantage).
3. The drafts folder is published. The FOVI post that was pulled for a citation audit is live at its drafts URL.
4. The post list exists in three places (blog index, sidebar, feed) and they disagree.
5. The blog stops at v2.8 and never mentions Study Links or recorded studies, which is what the app is now for.

## Top five

| # | Finding | Where | Fix |
|---|---|---|---|
| 1 | Drafts are served publicly. `npm run build` copies all of `src/blog/` to `dist/blog/`, drafts included. | `package.json` build script; `blog/drafts/` | Exclude `drafts/` from the rsync, or move drafts out of `src/`. |
| 2 | "Color Search in the Periphery" says the periphery is rod-dominated and that the red-green/blue-yellow asymmetry is magno/parvo. Its own callout says both are wrong. The page also presents as a proposal a model that shipped in v1.9. | `blog/color-search.html:245`, `:428`, callout `:286` | Rewrite as a current-state brief, or retitle it as a dated proposal and remove it from the tech-brief list. |
| 3 | The congestion brief says the F-pattern "is what happens when scanning works". The v1.8 post's callout says the opposite, citing the same source. | `blog/congestion-score.html:582`; `blog/2026-03-03-v1.8.html:315` | Replace the sentence with Pernice's condition (unformatted text, efficiency-seeking reader), or cut the paragraph. |
| 4 | Red-green half-sensitivity is "about 5°" in one post and "8–10°" in another. The fovea is "±2°" and "the central 2°" inside one post. | `blog/2026-03-04-v1.9.html:393`, `:425`; `blog/2026-04-25-peripheral-color.html:488`, `:399`, `:914` | Pick one value per quantity with its stimulus conditions, and state it the same way everywhere. See the table in section 2. |
| 5 | No post covers v2.7 or v2.9, and the v2.8 post omits Study Links, the first "Added" entry in the 2.8.0 changelog. | `blog/2026-10-19-v2.8.html`; `CHANGELOG.md` 2.8.0, 2.9.0 | Decide the rule for which releases get a post, then write the study-workflow post (already planned as `www-rfv-usability-blog`). |

## Per-page verdicts

| Page | Date | Tag | Callouts | Verdict |
|---|---|---|---|---|
| `2025-12-13-v1.4.html` | 2025-12-13 | Release | 3 | Sound as history. Lede still says "validated against contrast sensitivity data"; the callout says the report fails its threshold. |
| `2026-01-30-v1.5.html` | 2026-01-30 | Release | 1 | Good lede. Caption at `:295` calls desktop content "parafoveal and far-peripheral", skipping near periphery. |
| `2026-03-03-v1.8.html` | 2026-03-03 | Release | 5 | Five corrections in one post make the body hard to trust. The information-foraging paragraph (`:403`) is an uncited bridge. |
| `2026-03-04-v1.9.html` | 2026-03-04 | Release | 4 | Three different titles (see 4). Lede asserts "for twenty years" with no source. Half-sensitivity values conflict with later posts. |
| `2026-03-07-v2.0.html` | 2026-03-07 | Release | 1 | Clear lede. Reuses mode number 8, which v1.9 retired three days earlier. |
| `2026-03-08-v2.1.html` | 2026-03-08 | Release | 3 | Most honest post about limits. Blog index says "three shader bugs"; the post says two shader, one analysis. |
| `2026-03-09-v2.2.html` | 2026-03-09 | Release | 3 | Best lede on the blog (toolbar example). Body states 50% cardinal advantage; callout says about 14%. |
| `2026-03-11-luminance-metrics.html` | 2026-03-11 | Release | 1 | Title and subtitle do not say what shipped. Callout says the measured ratios may not measure the feature. |
| `2026-03-13-reading-span.html` | 2026-03-13 | Release | 1 | About half the post is a calibration post-mortem (`:386`–`:487`). The direction fix is told twice, in caption and callout. |
| `2026-03-16-color-sprint.html` | 2026-03-16 | Tech Brief | 1 | It is the v2.5 release post. Body still reports Tier 3 as 3/3 at r = 1.000. |
| `2026-03-21-v2.6.html` | 2026-03-21 | Release | 3 | Good narrative. Dated two days after the 2.6.0 release. Meta says seven failed attempts; body says eight. |
| `2026-04-25-peripheral-color.html` | 2026-04-25 | Tech Brief | 0 | Strongest piece. About 4,200 words against a 600–800 target, and it is an essay, not a brief. Mixed colour/color spelling. |
| `2026-10-19-v2.8.html` | 2026-10-19 | Release | 0 | Follows the one-sentence-per-fix rule. Opens with mode numbers; omits Study Links. |
| `color-search.html` | "2026-03" | Tech Brief | 1 | See top five, item 2. Not in the blog index. Own nav, no Open Graph tags. |
| `congestion-score.html` | "2026-03" | Tech Brief | 2 | See top five, item 3. Otherwise the clearest how-to on the site. |
| `mip-chain-explainer.html` | "2026-03" | Tech Brief | 0 | Follows the tech-brief rule (present tense, no callouts). Lede uses "CMF" before defining it. |
| `project-history.html` | 2026-03-13 | none | 0 | Unlisted and stale: "latest release v2.7.0". Four release dates disagree with the changelog. |

## Findings

### 1. Scientific claims (verified against the site's own text)

**1.1 Tech briefs carry corrections instead of being correct.** Andy's rule is that a tech brief reflects the current state with no update blockquotes, and a blog post keeps its history with annotations. Three of the five tech briefs have dated callouts:

- `blog/color-search.html:286` says "Two statements on this page are wrong", and both statements still stand at `:245` ("rod-dominated periphery") and `:428` ("M/P pathway asymmetry"). The comparison table at `:266` lists Scrutinizer as a uniform smoothstep, which stopped being true in v1.9. Fix: rewrite in present tense, or reclassify as a dated proposal.
- `blog/congestion-score.html:423` explains what the section "previously said". Fix: delete the callout; the section above it is already corrected. The v2.2 callout at `:609` should become a normal paragraph.
- `blog/2026-03-16-color-sprint.html:504` reports "Tier 3 (stretch) 3/3" and r = 1.000 against Hansen et al. (2009); the callout at `:511` says the data did not come from that paper. Fix: if it stays a tech brief, state Tier 3 as the single remaining check and drop the callout. If it is the v2.5 release post, retag it.

**1.2 A corrected claim survives in a second page.** `blog/2026-03-03-v1.8.html:315` corrects the F-pattern mechanism. `blog/congestion-score.html:582` still says "The F-pattern is what happens when scanning works". Fix: one sentence stating Pernice's conditions.

**1.3 An uncited bridge appears twice.** "Congestion measures where information scent degrades at the pre-attentive level" (`blog/2026-03-03-v1.8.html:403`, `blog/congestion-score.html:590`). Pirolli & Card do not make a pre-attentive claim, and the v1.4 callout already withdrew a similar link between foraging theory and inhibition of return. Fix: present it as Scrutinizer's hypothesis, or cut it.

**1.4 "Validated" means four different things.**

| Wording | Where | What was done |
|---|---|---|
| "validated against Bowers 2025 and Mullen & Kingdom 2002" | `index.html:296` | Tier 2 passes 2 of 3; rendered pixels match the model in 5 of 20 measurements (`blog/2026-03-16-color-sprint.html:493`) |
| "checked against Bowers 2025" | `blog/index.html:400` | Same result, accurate wording |
| "validated against contrast sensitivity data" | `blog/2025-12-13-v1.4.html:226` | Report fails its threshold (r = 0.60 against 0.9) |
| "Validated at Spearman ρ=0.93" | `blog/congestion-score.html:393` | Rank agreement with a third-party Python port on 10 images |
| "Geometry validated with a 19-test suite" | `blog/mip-chain-explainer.html:614` | Unit tests against FOVI's Python reference |
| "Why Scrutinizer's scores match the research" | `blog/congestion-score.html:402` (heading) | Same port comparison |

The FAQ (`faq.html:253`–`:261`) is the model: it states each result, including the failures. Fix: reserve "validated against" for a passing comparison with human data, and use "agrees with", "checked against" or "tested" for the rest. The homepage card at `index.html:296` is the one to change first.

**1.5 The blog index overstates a count.** `blog/index.html:444` says "Three shader bugs found by measurement"; the post says two in the shader and one in the analysis (`blog/2026-03-08-v2.1.html:288`). `scrutinizer2025/README.md` repeats "three shader bugs". Fix: "three bugs".

### 2. One quantity, several values

| Quantity | Value | Where |
|---|---|---|
| Red-green half-sensitivity | about 5° | `blog/2026-03-04-v1.9.html:393`, table `:425` |
| | down about 50% by 8–10° (0.3 c/deg gratings) | `blog/2026-04-25-peripheral-color.html:488` |
| | half-saturation 3–6° (estimate) | `blog/color-search.html:368` |
| Blue-yellow half-sensitivity | about 26° | `blog/2026-03-04-v1.9.html:400` |
| | 8–17° (estimate) | `blog/color-search.html:374` |
| RG:BY decay ratio in v1.9 | "roughly 5:1" | `blog/2026-03-04-v1.9.html:400` |
| | 14.75:1, narrowed to 5.14:1 in v2.0 | `blog/2026-03-07-v2.0.html:434` |
| Fovea | ±2° (4° across) | `blog/2026-04-25-peripheral-color.html:396`, `:399` |
| | "the central 2°" | same post, `:914` |
| | 1° radius, 2° diameter | `blog/2026-03-13-reading-span.html:394` |
| | "about 2°" | `index.html:102`, `faq.html:284` |
| E2 | "distance where resolution drops to half", 0.15 and 0.12, no unit | `blog/2026-03-03-v1.8.html:267`, `:311` |
| | "in foveal radii, at which the smallest resolved scale doubles", 0.15 and 0.10 | `blog/2026-10-19-v2.8.html:411` |
| | "E₂ ≈ 2.3°: the eccentricity where acuity halves" | `index.html:160` |
| Cardinal-edge advantage | up to 50% | `blog/2026-03-09-v2.2.html:511`, v1.8 `:483`, v1.9 `:571` |
| | about 14% at the finest band | `blog/2026-03-09-v2.2.html:529` (callout) |
| DoG bands | 4, then 8, then 12 | v1.8, v2.1, v2.5; `blog/mip-chain-explainer.html:504` says 12 while its cited test uses 8 (`:507`) |

The v2.4 reading-span post that corrected the fovea to 1° radius is contradicted by the ±2° figure in the peripheral-color essay published six weeks later. That figure is also an image (`img/explainers/viewing-geometry.png`), so the fix includes the graphic.

Fix: one short reference table (quantity, value, stimulus conditions, source) that posts link to, and align the homepage and the peripheral-color essay with it. Historical release posts keep their text and get one end-of-post pointer.

### 3. Published drafts

`package.json` runs `rsync -a src/blog/ dist/blog/`. I confirmed HTTP 200 for `/blog/drafts/2026-02-28-fovi.html` and `/blog/drafts/hci_blog_revamp.md` on the live site. The folder holds the FOVI post that `blog-shell.js:29` says was pulled because "citations need audit", two other HTML drafts, six Markdown drafts, three video scripts and an `ai-source` folder. Nothing links to them, but they are indexable.

Fix: add `--exclude drafts/` to the rsync. The existing item `www-fovi-post-citation-audit` assumes the draft is unpublished; it is not.

### 4. The post list is kept in three places

`blog/index.html` (hand-written), `POSTS` in `blog/js/blog-shell.js` (sidebar) and `blog/feed.xml` (generated).

- `color-search.html` is in `POSTS` and the feed and absent from `blog/index.html`.
- `blog/index.html:335` counts "Tech Brief 4"; `POSTS` has 5.
- `project-history.html` is in none of the three.
- Titles differ per place. v1.9 is "Color Persists in the Periphery: Even Where You're Not Looking" as h1 and in the index, "v1.9: The Chromatic Pipeline" in the sidebar and feed. v1.8, v1.5 and v1.4 have a long h1 and a short sidebar title. v2.0 to v2.8 gain a version prefix only in the sidebar.
- Tags do not match content. "Five Decades to Real Time" (v2.3) and "Where Your Eyes Actually Read" (v2.4) are tagged Release with no version in the title; "Peripheral Color: From Cliff to Gradient" is the v2.5 release and is tagged Tech Brief; the peripheral-color essay is tagged Tech Brief.
- Dates: three briefs are dated "2026-03" in the sidebar, 2026-03-01 in the feed, and `congestion-score.html` carries `published_time` 2026-03-03. `color-search.html:231` says February 2026.
- `2026-03-21-v2.6.html` is dated 2026-03-21; the changelog dates 2.6.0 at 2026-03-19.

Fix: generate the index from the same list the feed uses, and settle on three tags (Release, Tech brief, Essay) with the version in every release title.

### 5. Coverage and stale statements

- **No post for v2.7.0** (Pyramid Mongrel became the default, Comfort Mode), **v2.9.0** (recorded studies on Retina displays, evidence checks) or **v2.9.1**. v1.6 and v1.7 exist only as the unpublished FOVI draft.
- **The v2.8 post omits Study Links**, multi-task sessions, consent and debrief screens and the practitioner guide. Neither the homepage nor the FAQ mentions them either; the homepage part is already in `www-v28-and-glance-framing`.
- `blog/2026-10-19-v2.8.html:449` offers "Scrutinizer 2.8.2" as the download. The homepage is at 2.9.1. Fix: link the releases page from old posts instead of a versioned file.
- `blog/2026-03-11-luminance-metrics.html:669`: "As of v2.3.0, this is the default rendering path." The callout below it and `shared/modes.json` say otherwise. Acceptable under the blog-history rule; the index summary (`blog/index.html:422`) repeats it without the caveat.
- `blog/mip-chain-explainer.html:563` says the channels decay "via castleCSF". The v2.0 post moved the constants to fits of Bowers et al. (2025), and the homepage says "castleCSF's form, calibrated to Bowers". Fix: use the homepage wording.
- `blog/project-history.html:218`: "Latest release v2.7.0 (2026-03-24)". The changelog dates it 2026-03-25, and three other rows disagree with the changelog (v1.5.0, v1.9.0, v2.2.0 are each one day late). The page is dated 2026-03-13 and sourced from a git log of 2026-03-29.
- `primer/index.html:2221`: footer says "Scrutinizer v2.7 · ~2,600 lines"; the title says "2000+ lines".

### 6. Fixed bugs told at length

Andy's rule (logged 2026-10-19): a fixed bug gets one sentence in reader-facing prose. The v2.8 post follows it. Older posts do not:

- `blog/2026-03-13-reading-span.html:386`–`:487`: "Getting the Fovea Right (a calibration post-mortem)", "Why 47 Validation Checks Didn't Catch It", "The Validation Adversary". Roughly half the post. The direction fix is then told in both the caption (`:302`) and the callout (`:310`).
- `blog/2026-03-08-v2.1.html:422`: "Three bugs found by measurement", also in the lede and the index summary.
- `blog/2026-03-21-v2.6.html` meta description: "Seven failed rendering attempts" (body `:540` says 8).
- `blog/2026-03-11-luminance-metrics.html:691`: the seeded-RNG item explains the confound in earlier captures.
- `primer/trajectory.html:14`: "the revert day that changed everything".

This is a judgement for Andy, because the blog-history rule says posts keep the thinking at the time. The cheapest change that respects both: keep the bodies, and remove the bug counts from titles, meta descriptions and index summaries, which are what a newcomer sees first.

### 7. Terminology and mode names

- The blog style note says posts should describe what a mode does and not use mode numbers or "Biological mode". Mode numbers appear in v1.8, v1.9, v2.0, v2.8, the luminance post's callout and `color-search.html`. The v2.8 lede and its index summary open with "Mode 12".
- **Mode 8 names two things.** `blog/2026-03-04-v1.9.html:545` removes "Mode 8 (Gaussian Desaturation)"; `blog/2026-03-07-v2.0.html:354` introduces "Mode 8: Minecraft Eyeball".
- Names drift from `shared/modes.json`: posts say "High-Key"; the registry says "High-Key Ghosting". The v2.8 post's "FOVI Cortical Grid" and "Pyramid Mongrel" match.
- The product is a "foveal vision simulator" (`blog/index.html:7`, `faq.html:178`), a "peripheral vision simulator" (`blog/2026-03-07-v2.0.html:302`, `blog/2026-04-25-peripheral-color.html:1050`), a "vision-science instrument" (`index.html:99`) and a "Foveated Vision Simulator" (README).
- The blue-yellow channel is YV, BY and S-(L+M) in different posts; red-green is RG and L-M. Defined on first use only in the peripheral-color essay.
- Undefined on first use: CMF (`blog/mip-chain-explainer.html:344`), DoG (v1.8), E2 units, "mongrel", "Tier 2.75", TTM (v2.0 caption).
- Spelling: `blog/2026-04-25-peripheral-color.html` uses "colour" 41 times and "color" in its title; the homepage uses "colour"; every other post uses "color".

### 8. Post structure

- Reference blocks have five labels: "Links", "References", "References cited", "Literature", "Read more". Posts from v2.2 on link every citation to a DOI; v1.4 to v2.1 list author-year names with no links (`blog/2026-03-04-v1.9.html:595`, `blog/2026-03-07-v2.0.html:471`, `blog/2026-03-08-v2.1.html:529`).
- Mullen & Kingdom (2002) links to its DOI in four posts and to a McGill PDF in `blog/color-search.html:504`.
- Only the peripheral-color essay has `og:description` and `og:image`. The other 15 blog pages share a link preview with no image and no summary.
- A release-notes link sits under the h1 on every release post except v1.4. Only v2.8 has a download section.
- Four navigation bars: blog shell (Scrutinizer, Blog, GitHub), homepage (Mechanism, Download, Blog, FAQ), FAQ (Products, The Science, Use Cases, FAQ) and the FOVI page (Scrutinizer, Primer, FOVI, Blog, FAQ). The primer is not linked from the homepage or the blog nav. `color-search.html` and the peripheral-color essay each have their own.
- Alt text is present on every blog image. Three v2.6 figures have a label and no caption (`blog/2026-03-21-v2.6.html:424`, `:428`).
- `faq.html:415` says "All rights reserved" on an MIT project. `faq.html:197`, `:304`, `:360` open answers with "Yes!" and "Absolutely!". `faq.html:343` promises 60 fps.

### 9. Essay-style pages outside the blog

- `blog/project-history.html` (18 weeks, 641 commits) and `primer/trajectory.html` (98 days, 374 commits) are two project histories with different numbers and no link between them.
- `lineage.html` is unlinked on purpose (`index.html:270`).
- `primer/index-marginalia.html` and `primer_zui/index.html` are unlinked variants of the primer that still deploy.

## Suspected, not verified

- The v1.9 half-sensitivity eccentricities (5°, 26°, 7° at `blog/2026-03-04-v1.9.html:425`–`:427`) may not follow from the decay constants the v2.0 post attributes to v1.9. I did not derive them.
- `index.html:160` says "The demo above runs this exact curve" with E₂ ≈ 2.3°. The app's `dog_e2` is in foveal radii. I did not read the demo's code.
- `blog/2026-04-25-peripheral-color.html`: Andrew Watson's current title (`:985`), the Picasso quotation sourced to a lecture video (`:495`), the FHWA's stated rationale (`:588`) and S-cone sensitivity "appreciable out to ~40–50°" (`:506`) have no checkable citation next to them.
- `blog/congestion-score.html:571`: "Rosenholtz's 2007 paper showed that Feature Congestion predicts visual search time". I did not check the paper.
- The primer's "Magnocellular Pathway" section (`primer/index.html:1956`) may repeat the Oklab-as-pathway mapping that the v1.4 callout withdrew.
- The live site may lag `origin/master` while the Pages deploy is failing. The only live checks were the four HTTP status requests in section 3.

## Not checked

- No citation was checked against its paper. This is a consistency audit, not a second citation audit.
- The primer (`primer/index.html`, about 5,900 words) was searched for specific claims and not read in full. `primer_zui/`, `index-marginalia.html`, `tokens/`, `validation-reports/`, `reference-pages/` and `study-link-builder.html` were not read.
- The three HTML drafts were read at heading level only; the Markdown drafts not at all.
- Images were not opened, so captions were not compared with what the figures show, and no contrast was measured.
- External links were not tested.
- Essays in other repositories (Spinodal's "Teaching Wax to Unmix", Protoplasm's "Pressed Between Glass", the fly-casting essay) are outside this pass. Whether "essays" included them is an open question for Andy.
- The uncommitted edits in the `scrutinizer-www` working checkout (17 files) were not read, so some findings may already be addressed there.
