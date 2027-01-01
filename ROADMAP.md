# Scrutinizer Roadmap

Last updated: 2026-12-10 (v2.9.1 released)

## What's implemented

Scrutinizer is a Restricted Focus Viewer that replaces Gaussian blur with a biologically-grounded peripheral pipeline. The architecture table shows what each pipeline stage implements and where it comes from:

| Biology | Computation | Source | Since |
|---------|-------------|--------|-------|
| Oculomotor | Velocity, fixation, saccade detection | — | v1.0 |
| Retinal GC | 12-band DoG via hardware MIP chain | Kuffler 1953, Rodieck 1965 | v1.6 |
| LGN gating | Structure + saliency gate | McAlonan et al. 2008 | v1.6 |
| V1 crowding | Density-gated noise displacement | Pelli 2008 | v2.0 |
| Chromatic decay | Per-channel castleCSF attenuation (Oklab) | Ashraf et al. 2024, Bowers et al. 2025 | v1.9 |
| Oblique effect | Oriented DoG band attenuation | Appelle 1972, Furmanski & Engel 2000 | v2.2 |
| V1/V2 texture | Oriented noise synthesis (WebGPU compute) | Freeman & Simoncelli 2011 | v2.3 |
| Clutter | Feature Congestion scoring | Rosenholtz et al. 2007 | v1.8 |
| CMF geometry | Isotropic cortical sectors (FOVI) | Blauch, Alvarez & Konkle 2026 | v2.6 |
| Reading span | Asymmetric foveal envelope | Rayner 1998 | v2.4 |
| Saliency | Oklab DoG + face detection + DOM structure | Itti & Koch 2001 | v1.7 |
| Acuity-gated saliency | Resolution-dependent protection decay | Strasburger et al. 2011 | v2.7 |
| Eccentricity congestion | Two-scale Feature Congestion (foveal + peripheral) | Rosenholtz 2007, Pelli & Tillman 2008 | v2.7 |
| Pyramid synthesis | Laplacian pyramid + cross-scale correlations (Tier 2.75) | Portilla & Simoncelli 2000, Walton 2021 | v2.7 |
| V4 decouple | Eccentricity-direct V4 effects, independent of V1 displacement | Mullen 1991, Curcio 1990 | v2.7.1 |
| V1 length-tuning | End-stopping suppression of long edges (structural chrome) | Hubel & Wiesel 1965 | v2.8 |

### What the pipeline preserves vs Gaussian blur

The full pipeline preserves salient content 5.6–10.8× better than eccentricity-matched Gaussian blur (the model used by BubbleView, ViewSer, ScreenMasker, and mouseview.js), measured as mean absolute pixel deviation from the unfiltered page in face, luminance-singleton and color-singleton regions. A non-salient control region shows a 3.2× advantage from the V1 and chromatic stages alone; the larger advantage in salient regions comes from saliency gating ([gaussian_blur_comparison.md](docs/specs/implemented/gaussian_blur_comparison.md)).

## Specs

Active design documents in [`docs/specs/`](docs/specs/). Completed specs are in `docs/specs/implemented/`.

| Spec | Status |
|------|--------|
| [oriented_dog_bands.md](docs/specs/implemented/oriented_dog_bands.md) | **Shipped** (v2.2) |
| [ratio_reconstruction.md](docs/specs/ratio_reconstruction.md) | **Shipped** (v2.3) |
| [option_a_decouple_spec.md](docs/specs/implemented/option_a_decouple_spec.md) | **Shipped** (v2.7.1): V4 decoupled from V1 |
| [mongrel_textures.md](docs/specs/implemented/mongrel_textures.md) | **Tier 2.5 shipped** (v2.3), **Tier 2.75 shipped** (v2.7); Tier 3 unblocked by Option A |
| [oblique_effect_validation.md](docs/specs/implemented/oblique_effect_validation.md) | Validation in progress |
| [gaussian_blur_comparison.md](docs/specs/implemented/gaussian_blur_comparison.md) | **Shipped** (v2.1) |
| [wave6_coco_periph_validation.md](docs/specs/implemented/wave6_coco_periph_validation.md) | Scaffolding (v2.4) |
| [linguistic_priming.md](docs/specs/linguistic_priming.md) | **Planned**: information scent via goal embeddings |
| [metamer_mode.md](docs/specs/metamer_mode.md) | **Planned**: summary-statistic pooling |
| [scanpath-replay-spec.md](docs/specs/scanpath-replay-spec.md) | **Replay shipped** (v2.7.1): ScanpathPlayer with UEyes and COCO-Search18 importers, AdSERP added 2026-04; the spec's validation experiments (A–D) and CI audit are not built |
| [human_subjects_data_collection.md](docs/specs/human_subjects_data_collection.md) | **Planned** |
| [brown_dataflow_integration.md](docs/specs/implemented/brown_dataflow_integration.md) | Reference: Brown et al. 2023 dataflow architecture |
| [halverson_hornof_validation.md](docs/specs/implemented/halverson_hornof_validation.md) | In progress |
| [continuous_chromatic_mip.md](docs/specs/implemented/continuous_chromatic_mip.md) | In progress |
| [usability-study-deep-links.md](docs/specs/usability-study-deep-links.md) | **Shipped** (v2.8.0, macOS); Windows deep-link delivery not yet implemented |

<details>
<summary>Completed / shipped specs</summary>

| Spec | Shipped |
|------|---------|
| [implemented/chromatic_pooling.md](docs/specs/implemented/chromatic_pooling.md) | v1.9, updated v2.0 |
| [density_gated_crowding.md](docs/specs/implemented/density_gated_crowding.md) | v2.0 |
| [cmf_mip_derivation.md](docs/specs/implemented/cmf_mip_derivation.md) | v1.8 |
| [blueprint_mods.md](docs/specs/blueprint_mods.md) | v2.0 |
| [isotropic_cortical_sampling.md](docs/specs/implemented/isotropic_cortical_sampling.md) | v2.6 |

</details>

---

## Open work

### Scripted studies and protocols

Scrutinizer runs moderated studies today from links: one task per Study Link, or 2–8 ordered tasks per session link, with in-app consent and debrief and a local session folder (macOS, v2.8.0 and later). The plan below takes that to a study run from a protocol file, with counterbalanced conditions and one re-analyzable record per session.

| # | Step | Done when | Depends on | Spec |
|---|------|-----------|------------|------|
| 1 | **Capture foundation** | A session writes a per-task CSV and a per-fixation JSON of pipeline state (MIP level, density gate, saliency, availability at AOI centroids) on one clock; captures pin the display scale and record it | — | [session-capture-procedural-replay.md](docs/specs/session-capture-procedural-replay.md), [phase-3-usability-foundation.md](docs/sprucing/phase-3-usability-foundation.md) (P3-2) |
| 2 | **Pilot** | Two or three moderated sessions run with the signed build and the practitioner guide; findings memo written | — | [wave-plan-2026-07.md](docs/sprucing/wave-plan-2026-07.md) |
| 3 | **Control plane** | A `127.0.0.1` server, enabled only by `CONTROL_PORT`, sets mode, effect and fixation without a restart, reports state including the compute tier, and exports an event log; neither it nor `TEST_MODE` changes saved settings | — | [phase-2-automation-ergonomics.md](docs/sprucing/phase-2-automation-ergonomics.md) (P2-1 to P2-3) |
| 4 | **Protocol files** | A study definition in the [human-subjects config format](docs/specs/human_subjects_data_collection.md) expands to conditions × trials with Latin-square counterbalancing (unit-tested), launches through `scrutinizer://v1/study/run`, and emits sessions in the existing session-link format | 1, 3 | [phase-3-usability-foundation.md](docs/sprucing/phase-3-usability-foundation.md) (P3-1), [usability-study-multi-task-sessions.md](docs/specs/usability-study-multi-task-sessions.md) |
| 5 | **Click-to-reveal paradigm** | A BubbleView-style task records clicks and produces a page-space attention map comparable to `capture-fullpage-gazeplot.js` output; ships with a tutorial | 1, 4 | P3-3 |
| 6 | **Behavioral measures** | clicksense, approach-retreat and reading-doppler run in the app during a session and write to the session folder, with no cloud sink | 1 | P3-4 |
| 7 | **Study Workbench** | A browser app admits session folders that pass integrity checks, computes time on task, pointer distance and click counts, replays sessions, authors protocols and moderator packets, and drafts an ISO 25062:2025 report | 1 | [study-workbench-webapp.md](docs/specs/study-workbench-webapp.md) |
| 8 | **Reach** | Study Links are delivered on Windows; Linux packaging is release-verified; a jsPsych plugin lets researchers compare the peripheral pipeline with Gaussian blur | 3 (plugin) | [usability-study-deep-links.md](docs/specs/usability-study-deep-links.md), [JSPSYCH_INTEGRATION_SPEC.md](docs/JSPSYCH_INTEGRATION_SPEC.md) |

Where each step stands on 2026-12-10:

- **1.** Trail and page-image capture ship in v2.9.0 and later, and `check:study` gates each release at 2x and 1x. The fused CSV and JSON export and the display-scale pin are open.
- **2.** Not yet run.
- **3–6, 8.** Not started. Windows NSIS packaging is configured; Study Link delivery there is not implemented.
- **7.** Session import, integrity checks and a first replay (pointer path, click markers, dwell heatmap) are built. The app is not hosted yet.

Not in this plan: eye-tracker or webcam gaze input, and any server. Session folders are the only interchange format, and they stay on the researcher's machine.

### Biological fidelity

**Full texture-statistics pooling (Tier 3).** The WebGPU compute path synthesizes oriented noise. It does not compute the full summary statistics of Rosenholtz 2012. Covariance computation within isotropic sectors is feasible on WebGPU but not yet implemented. This is the gap between "preserves luminance variance" and "perceptually indistinguishable from originals in the periphery."

**Suprathreshold correction across channels.** The shader applies one power-law exponent (0.5) to both chromatic channels at every eccentricity. Jiang et al. 2022 measured perceived contrast for achromatic, L/M and S-cone stimuli out to 18° and found chromatic and achromatic responses alike once equated for sensitivity loss. They also found apparent contrast reduced with eccentricity at low and mid contrasts, with contrast constancy only at the highest contrasts, which a single exponent does not capture. The parafovea (2–8°) is where most UI interaction happens, so over-desaturating it is the highest-cost error the model can make. Contrast- and eccentricity-dependent exponents are the likely fix.

**Visual memory mask gradient.** The memory mask uses a 3-stop radial gradient (1.0→0.5→0.0) with a hard `memoryStrength > 0.7` bypass threshold in the shader. This creates visible circular splotches at recalled fixation locations. The boundary between "clear original" and "pipeline processed" is too abrupt. Softening the gradient tail and lowering the bypass threshold, or replacing the binary bypass with a smooth blend across the full memoryStrength range, would remove the splotches.

**Spacing-dependent crowding.** Current V1 stage modulates distortion *strength* by density. It does not modulate *spacing* by flanker distance. Bouma's rule predicts critical spacing as ~0.5× eccentricity. Requires a pooling-region pass that the single-pass fragment shader cannot express.

### Mouse-gaze coordination

**Gaze-cursor coordination as cognitive signal.** Recent work (Stone & Chapman 2023, Zhu et al. 2023) finds more signal in the relationship between gaze and cursor than in either alone: coordination breakdown indicates UX friction, and cross-modal fusion improves activity classification by 7.4%. Eye-tracker integration via the gaze-input branch point would let Scrutinizer capture this coordination signal alongside the peripheral rendering.

**Scanpath validation experiments.** Scanpath replay shipped in v2.7.1 (see Release history). The spec's four validation experiments (DoG vs Gaussian structure preservation, chromatic pooling, congestion gating, saliency prediction against fixation locations) and its CI attention audit are not built. Spec: [`scanpath-replay-spec.md`](docs/specs/scanpath-replay-spec.md).

### Integration

**Experiment framework integration.** mouseview.js (Anwyl-Irvine et al. 2021) demonstrated that cursor-directed apertures integrate with jsPsych, PsychoJS, and Gorilla for web-based experiments. Scrutinizer's richer peripheral model could serve the same role. A jsPsych plugin would let researchers compare biologically-grounded filtering against Gaussian blur within standard experiment frameworks.

**Semantic guidance (information scent).** Top-down attentional control via goal embeddings. User specifies intent, DOM text nodes are embedded via Transformers.js, cosine similarity scores flow into the saliency texture. It needs no shader changes and enters through the existing LGN-stage saliency gate. Spec: [`linguistic_priming.md`](docs/specs/linguistic_priming.md).

**Cognitive architecture integration.** The saliency branch point accepts any bitmap as attentional input, so Scrutinizer could serve as a rendering front-end for cognitive models such as SNIF-ACT (Fu & Pirolli 2007) and ACT-R's vision module (Salvucci 2001).

### CLI & build pipeline

**scrutinizer-audit CLI.** Headless Feature Congestion scoring via Playwright: batch-score URLs, sitemap crawling, CI integration (`--fail-above` threshold). Shipped in v1.9 (`cli/scrutinizer-audit.js`). Planned: integrate isotropic sampling metrics, OCR readability scores, and saliency protection ratios into the audit output.

**MCP server.** The audit tool exposes an MCP server for Claude Code integration. Its scoring tools work during design review sessions without launching the Electron renderer. Shipped v1.9.

**Cross-platform builds.** macOS signing and packaging are established. Windows NSIS and ZIP packaging are configured; Windows Study Link delivery (single-instance lock, argv handling) is not yet implemented. Linux packaging is not yet configured. Auto-update via `electron-updater` (GitHub Releases) is implemented for packaged builds.

### Infrastructure

**Calibrated visual angles.** Separate physical calibration (`px_per_deg` from blind spot method) from comfort zone (`foveaRadius` from user preference). v2.4 added foveal radius presets; the calibration separation is not yet implemented.

**Saliency resolution upgrade.** Bottom-up saliency worker at 256px cannot resolve UI elements <60px. Face detection at 640px is the dominant signal. Options: higher worker resolution, dedicated small-element detector, or multi-resolution pass.

**Distribution.** macOS signed distribution is established. Windows packaging is configured and awaiting release verification; Linux packaging and cross-platform auto-update remain open.

---

## Release history

### v2.9.2: Fovea size on high-density displays (2027-01-01)
- The fovea and the peripheral falloff are drawn at the calibrated size on high-density displays, and match a standard display at the same radius
- Golden captures and validation baselines predate the change and are not yet re-captured

### v2.9.1: Menu and settings fixes (2026-12-10)
- A new install keeps its foveal radius; Go → Back / Forward, Foveal Shape and Comfort Mode work from the menu
- Foveal Passthrough is on by default and follows its menu item

### v2.9.0: Capture fixes (2026-11-04)
- Recorded sessions save every task on 2x displays, and saved evidence is checked before analysis; `check:study` gates releases at 2x and 1x
- Scroll registration holds when the compositor falls behind under GPU load

### v2.8.2: Page loads (2026-10-31)
- The foveated view stays up through page loads, subframe loads and in-page navigation
- Scrolling panes stay registered when captures slow down; `check:scroll` gains interaction runs

### v2.8.1: Scrolling (2026-10-20)
- The foveated view stays up during native scroll; between captures the last frame moves with the page and the fovea stays on the pointer
- Fixed and sticky boxes hold still under the scroll offset; the most recently scrolled `overflow: auto` pane is registered too

### v2.8.0: Study Links & FOVI Default Restored (2026-10-19)
- Study Links (macOS): `scrutinizer://v1/task/start` and `scrutinizer://v1/session/start` launch single tasks and ordered multi-task sessions from a browser instruction sheet, with in-app consent, a study toolbar, debrief, and a versioned session-capture envelope
- Default mode restored to 12 (FOVI Cortical Grid); modes 14 and 15 moved to research
- Reading span now shifts the foveal protection zone ahead of the reading direction (it shifted backward from v2.4.0)
- Mode 17 (Structural Chrome Suppression): V1 end-stopping-style suppression of long edges
- Cortical pooling (modes 14/15) requests the adapter's full storage-buffer limit instead of silently falling back to MIP/DoG
- Spurious peripheral structure removed: rod grain gated by local contrast, far-field DoG fragments washed toward the local mean
- Includes v2.7.3 (tagged, never published): `acuity_loss` / `cortical_pooling` mode taxonomy, `dog_e2` 0.15 → 0.10 in the `acuity_loss` family (no rendered effect; reverted to 0.15 on 2026-12-11)

### v2.7.2: Visual Memory Init Fix (2026-04-06)
- Fix visual memory silently activating on launch when set to Off (`0 || 20` falsy bug)

### v2.7.1: Chromatic Fidelity & Scanpath Replay (2026-03-30)
- Unified eccentricity master curve: 6 overlapping smoothsteps → 1 C2-continuous curve + power functions, eliminating Mach bands in parafoveal color transitions
- Luma/chroma split foveal blend (Mullen 1991): progressive chromatic decay visible on uniform surfaces
- Rod desaturation deferred to far periphery when castleCSF active (t³ onset)
- Visual memory: parafoveal radius (2.5× fovea) for recalled fixation footprint
- Visual memory: V4-stage color effect suppression in remembered regions (memoryStrength → processV4)
- Scanpath replay: ScanpathPlayer (GazeModel drop-in), COCO-Search18 importer, CLI replay + visualization
- Gazeplot mode: visual memory accumulation across fixation sequence

### v2.7.0: Pyramid Mongrel + Acuity Saliency (2026-03-24)
- Comfort Mode: +1° clear zone via shader distance offset, approximating a hypothesized fovea + microsaccade envelope ([comfort-zone-research.md](docs/comfort-zone-research.md))

### v2.6: Isotropic Cortical Sampling (2026-03-20)
- FOVI-derived isotropic sector geometry (mode 12) as the default mode
- Jacobian-corrected LOD selection (textureGrad with distorted UV derivatives)
- 19-test geometry validation suite
- OCR readability validation (Tesseract)
- BibTeX entries audited and DOIs added
- arXiv draft updated (new Section 4.6, RFV framing)

### v2.4: Reading Span & Fovea Degree Correction (2026-03-13)
- Reading span: asymmetric foveal envelope during reading (Rayner 1998)
- Fovea degree correction: fovea_deg 2.0→1.0, default radius 90→45px
- Saccadic blindness default ON
- Wave 6 COCO-Periph validation scaffolding
- Citation export metadata fields

### v2.3: WebGPU Compute Mongrel Synthesis (2026-03-11)
- Tier 2.5 mongrel pipeline: tile-based Oklab statistics + oriented noise synthesis
- Two WGSL compute passes (~900 lines of pipeline code including the JS manager), under 0.3ms on integrated GPU
- Auto-fallback safety harness
- Ratio reconstruction: dual-LOD structure map sampling
- Soft density gate

### v2.1: Psychophysical Validation & DoG Bands (2026-03-08)
- 8 half-octave DoG bands (extended to 12 in v2.5)
- Five-wave psychophysical validation
- Gaussian blur comparison: 5–10× saliency preservation advantage
- 15 open-source HTML stimulus pages

### v2.0: Explainer Modes & Density-Gated Crowding (2026-03-07)
- Minecraft Mode, Blueprint Mode
- Density-gated crowding

### v1.5–v1.9 (2026-01 → 2026-03)
- DoG band decomposition via hardware MIP chain
- Per-channel castleCSF chromatic pooling, with decay constants refit to Bowers et al. 2025 (v1.9)
- Feature Congestion scoring (ρ=0.93 vs `visual-clutter`, a Python port of the Rosenholtz MATLAB toolbox)
- Face detection saliency, DOM structure extraction, LGN gating
- Oklab color space, WebGL 2.0 upgrade
- 10 pipeline modes in declarative JSON registry
