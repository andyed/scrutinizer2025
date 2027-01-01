# Changelog

## [Unreleased]

### Fixed

- On a high-density display the fovea is drawn at the radius the setting asks for. The radius is in CSS pixels, as the calibration tool computes it, and the renderer now scales it by the display's pixel ratio before it reaches the shader. Before this a 2x display drew the fovea at half its calibrated angle. Peripheral falloff is measured in foveal radii, so the whole rendering widens on those displays and now matches a 1x display at the same setting.

### Testing

- Golden captures and the OCR and radial validation baselines were taken on a 2x display before this fix and have not been re-captured. On one run each of the OCR gate after the fix, parafoveal recognition rose from 26.5% to 60.3% in the FOVI Cortical Grid mode and from 31.0% to 64.8% in High-Key Ghosting; RC-2.1, 2.2, 2.3 and 2.5 pass before and after. RC-2.6 failed for one of the two modes both before and after, on 10 to 14 far-ring characters, so it does not separate the two.
- The deep-periphery wash thresholds in `peripheral.frag` (10.5 to 13.5 foveal radii) were tuned under the old convention and have not been re-tuned. The note above them still describes the old convention; the file is left unedited because the Mind2Web Arm-0 config pins its hash.

### Changed

- `dog_e2` is back to 0.15 in modes 10, 14, 16 and 17. The 0.10 set in v2.7.3 never changed what these modes render: they have `cmf_enabled` on, and with it on `peripheral.frag` derives its band cutoffs from `cmf_a` and does not read `dog_e2`. Rendering is unchanged by this revert for the same reason. Mode 16's pipeline is byte-identical to mode 0's again, and the Mind2Web Arm-0 config and its pins are refreshed to match.

## [2.9.1] - 2026-12-10

### Fixed

- A new install keeps its foveal radius the second time it is opened.
- Go → Back and Go → Forward work from the menu.
- Simulation → Foveal Shape changes the shape of the fovea.
- Comfort Mode adds its clear zone around the pointer.

### Changed

- Foveal Passthrough is on by default, as its menu item shows, and turning it off takes effect.

### Testing

- Captures that request a foveal radius are rendered at that radius. Earlier captures recorded the requested radius and were rendered at the default.
- A unit test fails when the app sends a message that no window listens for.

## [2.9.0] - 2026-11-04

### Fixed

- Recorded studies save every task on 2x (Retina) displays.
- Typing, focusing a field and submitting a form no longer move the recorded pointer.
- A tall page that hasn't changed is no longer saved twice in a recorded session.
- The foveated view stays aligned during scrolling when the graphics processor is busy.

### Changed

- A saved session's evidence is checked before analysis: pointer rows, timestamps, page captures and capture health.
- The study toolbar says whether a task is being recorded, and the completion screen says what was saved.
- Task records keep their instructions.

### Testing

- `npm run check:study` runs a two-task recorded study in the app, at the display's own scale and at 1x, and checks the saved session with the same checks used before analysis. It is a release gate alongside `check:scroll`.

## [2.8.2] - 2026-10-31

### Fixed

- The foveated view no longer drops out for a moment when a page loads, when part of a page loads on its own (such as a video preview on hover), or when a results tab is switched.
- Scrolling panes stay aligned with the view when the computer is busy.
- Fixed and sticky elements and the structure maps update after a jump scroll that lands while the page is changing.

### Testing

- `npm run check:scroll` also runs six interaction checks (hover, embedded frames, expanding sections, tabs, typing, navigation) and fails if the unfoveated page shows through the HUD at any point. `--throttle` slows the HUD on purpose to reproduce a busy machine.

## [2.8.1] - 2026-10-20

### Fixed

- The foveated view no longer drops out while a page scrolls.

### Changed: scrolling

- **The view stays aligned with the page during scroll.** Between asynchronous captures, the last frame moves with the page, and the fovea stays on the pointer. Each texture records the scroll it was captured at, and the shader offsets its content lookups by the difference from the live scroll. `shared/scroll-registration.js` names a frame's true scroll by matching row signatures against the previous frame, because the scroll read around `capturePage` does not name the pixels. The newly uncovered edge strip shows a blurred extension of the frame until the next capture.
- **Fixed and sticky elements hold still.** Preload reports viewport-pinned boxes, and the shader samples them without the scroll offset.
- **Scrolling panes are registered too.** The most recently scrolled `overflow: auto` pane gets its own offset inside its scrollport.
- Arm-0 config-hash pins refreshed for the `peripheral.frag` changes. The offsets are zero when nothing is scrolling.

## [2.8.0] - 2026-10-19

First public release since v2.7.2. It includes the v2.7.3 changes, which were tagged but never published, and the 2.8.0 work built on 2026-07-11 (below), which was never published on its own.

### Added: usability-study launch workflow

- **Study Links:** Packaged builds register the versioned `scrutinizer://v1/task/start` URL route so a researcher can launch a web task from an ordinary browser instruction sheet with validated, temporary settings such as foveal radius, rendering mode, Comfort Mode, and Visual Memory.
- **Multi-task sessions and session capture:** `scrutinizer://v1/session/start` runs an ordered list of tasks with per-task condition overrides and a Done-advance interstitial. Each session writes a versioned capture envelope (`scrutinizer-session-capture/1`, a superset of the `scrutinizer-session-summary/1` record) with per-task timing, capture metadata, and pointer trails from the vendored evtrack tracker. `shared/session-measures.js` derives ISO 9241-11 effectiveness and efficiency measures (task success, time on task, mouse distance, click and key counts) from the envelope; missing data yields null, not zero.
- **Study toolbar:** During a launched task, the normal URL controls are replaced with persistent task instructions, compressed destination-origin visibility, a read-only full-URL toggle, and a Done action. Study settings do not overwrite the user's saved preferences.
- **Consent and debrief screens:** Every multi-task session link now opens on an in-app consent screen that states what Scrutinizer records during tasks, collects the participant code when the link has none, and captures or writes nothing unless the participant agrees. Declining shows "Nothing was recorded." After the last task a debrief screen shows the participant code and the saved session folder. The capture envelope gains an optional, versioned `consent` record (`scrutinizer-consent/1`). The consent and debrief templates no longer claim that Scrutinizer stores no session data.
- **Practitioner guide:** Added a task-oriented guide for using the scientifically motivated peripheral view to support emulated gaze shifts, control visual access, and reveal participants' functional focus. The guide distinguishes that operational signal from physiological gaze measurement.

### Changed

- Locked navigation and simulation-changing controls while Study mode is active so a task link defines a reproducible condition.
- Clarified RFV documentation and corrected stale control instructions and over-broad claims about what the simulation predicts.

### Fixed: reading span direction (2026-10-02)

- **Reading span moved the foveal protection zone backward.** From v2.4.0 the shader added the shift to the pixel-to-pointer vector, which placed the zone behind the reading direction instead of ahead of it (Rayner 1998). The sign is fixed in `peripheral.frag`. Measured on live captures: detail is now gained 100 px ahead of the pointer for a left-to-right sweep and 134 px ahead for right-to-left; before the fix it was gained 146 px and 62 px behind.
- **The release captures could not catch it.** Their capture point sat on the byline row or past the end of the text column, where the text gate keeps the shift near zero. `scripts/capture-reading-span.js` now sweeps over body text and records an OFF control for each direction, and the new `scripts/check-reading-span-direction.js` exits non-zero when the zone moves the wrong way or when reading span did not activate.
- Arm-0 config-hash pins refreshed for the `peripheral.frag` change; mode 16 runs with reading span off, so its pipeline is unaffected.

### Removed: invented Hansen 2009 validation data (2026-10-02)

- **`tests/validation/published-data/hansen2009_color_naming.json` was not data from Hansen, Pracejus & Gegenfurtner (2009).** The paper reports detection and discrimination thresholds at 10–50°, with no color-naming experiment; the file's "naming accuracy" values and its 2°, 6° and 18° eccentricities appear nowhere in it. The file and the color-search Tier 3 check that used it are removed. That check was a rank correlation between two curves that both fall with eccentricity, so it returned r = 1.000 for any monotone model. Tier 3 now has one check (BY above RG at every ring). Dated corrections added where the result was cited.
- **Color-search report text raised to the 8:1 contrast floor.** Every readable text color in `scripts/report-color-search.js` and the committed reports now measures at least 8:1 on its rendered background (lowest 8.42:1); the intro was 6.0:1 and the footer 2.3:1.

### Fixed: post-audit hardening (2026-07-16)

- **Toolbar contrast to the 8:1 floor:** Study Done button 3.98:1 → 11.18:1 (now dark-on-light-blue, also the most salient toolbar element), destination origin 7.01:1 → 8.49:1, browse URL display 4.43:1 → 8.52:1; hover/active states computed and verified.
- **Exit Study Mode** application-menu command (spec-required escape path when the study toolbar is unusable).
- **Deep-link launch race:** a valid link arriving after app-ready but before the window existed was silently dropped; window re-activation now also consumes a buffered link instead of relaunching a stale study.
- **Error-dialog echo capped:** unknown deep-link parameter names truncate at 64 characters before reaching the native dialog.

> The signed, notarized 2.8.0 package registers the `scrutinizer` URL scheme. Study Links are macOS-only: Windows deep-link delivery (single-instance lock, argv handling) is not yet implemented and is tracked as follow-up work.

**Built 2026-07-11 as 2.8.0, first published in this release:**

### Added: Mode 17 (Structural Chrome Suppression) + static stimulus foveation

- **Mode 17 applies a length-tuning suppression modeled on V1 end-stopping** (Hubel & Wiesel 1965): long edges (page-tall borders, table column rules, divider lines) are recognized relative to the local pooling region and quieted via a sigmoid suppression, while letter-scale edges survive. The length-tuning probe is hoisted into a shared helper and wired through the saliency worker with a resolution-scaled probe stride.
- **Static stimulus foveation is supported directly:** any captured image can be foveated, in addition to live pages. The static capture path dwells to zero gaze velocity (10× position pulse) so velocity-gated foveal stabilization engages, correcting every prior static golden capture of a cortical mode (12/14/15).

### Fixed: RC-2.6 spurious peripheral structure (radial + OCR)

- **Rod "eigengrau" grain is contrast-gated by local source structure** (fine-vs-coarse MIP luminance energy at the undistorted uv). The grain is an aesthetic consistency shimmer riding `rodDesat = t³`, ungated by input contrast. On a zero-variance field it fabricated per-pixel structure rising monotonically toward the periphery. The grain now switches off on a flat field and is unchanged on text and noise. `validate:radial:injection` rise **0.0020 → 0.0007** (PASS); mid-periphery bands collapse to ~0.
- **DoG-reconstruction phantom glyphs washed toward the local mean in the far field** (`farWash`, `peripheral.frag`). Crowded/displaced letter fragments retained enough ink–paper contrast to be OCR-misread as spurious peripheral text (the OCR analog of the radial injection). The wash is monotone (only lowers contrast) and content-agnostic; shared by every DoG mode. Mode 0 far-periphery phantom chars **16 → 6**, Mode 12 stays clean at 7; RC-2.1/2.2/2.3/2.5 all still pass on modes 0 and 12. Radial content + uniform baselines re-frozen at DPR-2; the shader-vs-validator foveal-radius units gap is documented at the gate and tracked for a future calibration pass.

### Changed: verification-first validation hardening (Phase 0 / Phase 1)

- **Radial contrast-profile validator** gained stimulus classification (`flat` / `uniform` / `content`, auto-detected). Monotonic decline is asserted only for `uniform`; for `content` it is a non-fatal diagnostic and regressions are caught by drift vs a per-class frozen baseline. Added a DPR-mismatch hard guard so a resolution-mismatched baseline can't produce vacuous "content drift."
- **Release + CI hygiene:** version/tag sync guard (package.json must have a matching `v<version>` tag), no-op golden-gate guard (empty-results + maxPixelDiff≥255 phantom summaries rejected), compute-tier stamped into captures with a `--require-tier` gate, headless clean-clone-safe unit suite + CI workflow, pinned + provenance-recorded `eng.traineddata`, non-zero exit on Tier-1 failure in three previously-silent validators.

### Changed: default model restored to isotropic cortical sampling (audit 2026-06-05, B1)

- **Default mode 14 (Pyramid Mongrel) → 12 (FOVI Cortical Grid).** The isotropic cortical-sampling geometry (Blauch, Alvarez & Konkle 2026) that v2.6.0 shipped as the default was displaced by mode 14 in v2.7.0 with no comparative validation, leaving the shipped model (acuity-loss shatter + DoG/MIP) out of step with the project's stated scientific anchor. Mode 12 is restored as the runtime default (`main.js`, `renderer/scrutinizer.js`). Its parameters are unchanged from v2.6.0 (verified: `v1_distortion_type:5`, `num_cortical_rings:50`, `dog_e2:0.15`). Modes 14 and 15 re-categorized `default → research` in `shared/modes.json`; stale "(Default)" suffix removed from mode 0 in the menu.

### Fixed: cortical pooling silently degraded on common GPUs (audit 2026-06-05, B2)

- **`maxStorageBuffersPerShaderStage` is now requested from the adapter.** The Tier 2.75/3 pyramid reconstruct bind group (`reconBGL`) binds 9 storage buffers per compute stage, but `renderer/webgpu-probe.js` requested only buffer *size* limits, so the device was created with the WebGPU default cap of 8 even on GPUs that support 9+, causing modes 14/15 to silently fall back to MIP/DoG acuity blur while still labeled "Pyramid Mongrel." The probe now requests the adapter's full storage-buffer count. When a GPU supports only 8, the probe sets `corticalPoolingAvailable:false` and the renderer logs a warning. Previously the fallback was silent. (Mode 15's fallback was disclosed in v2.7.3; the identical defect on the then-default mode 14 was not.)

### Fixed: peripheral-OCR readability gate revived (audit 2026-06-05, B4)

- **The peripheral-OCR gate read zero characters from every image; now repaired.** This is the only validation that distinguishes "text readable in the periphery" from "no text anywhere", and three independent defects had silently zeroed it: (1) `scripts/validate-peripheral-ocr.js` called `worker.recognize()` the tesseract.js-v6 way, reading a flat `data.words` that no longer exists in v7, so it returned 0 chars even for a perfect baseline; (2) device pixel ratio was never pinned, so a DPR-1 capture got scored against the DPR-2 baseline (half-size glyphs below the OCR floor); (3) the validator recorded a 0-char read as a `0%` datum and only `console.warn`ed on size mismatch. Fixes: v7 block-tree reader + confidence floor; offline repo-local `eng.traineddata` loading; **hard-fail (exit 2 = INVALID)** on DPR/size mismatch, zero read, or unreadable fovea; an RC-2.5 over-degradation floor; a declining-trend predicate replacing the broken strict-monotonic check (which let the false "monotonically declining" 84/60/62/52 prose pass); `force-device-scale-factor` pinned under `TEST_MODE`; and `tesseract.js@7.0.0` declared in `devDependencies`. The baseline + mode-0/mode-12 curves were regenerated as real data (baseline 2486 chars; mode-12 foveal recognition **79.7%**).

- **Static golden captures now dwell to zero gaze velocity (`main.js`).** The capture path injected a *single* synthetic mousemove, leaving gaze velocity frozen in the saccadic-suppression band (>4 px/ms), so velocity-gated foveal stabilization (mode 12 and the other cortical modes) never engaged and the fovea rendered scrambled, while mode 0's velocity-independent hard foveal bypass stayed sharp. The static fixation now pulses the position 10× and dwells (mirroring the scanpath path), establishing a stable post-saccade fixation. Verified through the revived OCR gate: mode-12 foveal recognition went **0% → 79.7%**, matching the live app. Corrects every prior static golden capture of a cortical mode (12/14/15). Baseline + curves were then re-captured at **DPR-2** (the science's native resolution; baseline 2511 chars), and **RC-2.5 was rescoped from the far periphery to the parafovea and calibrated to a 10% obliteration floor**. Near-unreadable far-peripheral text matches human vision (text cannot be read at 10-30 deg), and the parafovea is a noisy borderline ring (15-24% across captures). Both **mode 0 (fovea 80.9%)** and **mode 12 (fovea 82.4%)** now PASS the full gate at DPR-2. _Remaining: DPR is not deterministically pinned. `force-device-scale-factor` floats with the host display (captures have ranged DPR-1 to DPR-2), so the size hard-fail is the guard and reliable cross-display pinning (CDP `setDeviceMetricsOverride`) is a follow-up._

## [2.7.3] - 2026-04-26

*(Note 2026-10-01: v2.7.3 exists only as a git tag. It was never published as a GitHub release; its changes first shipped publicly in v2.8.0.)*

### Labeling-accuracy pass: `acuity_loss` / `cortical_pooling` mode taxonomy

Per `docs/next-steps-2026-04.md:38–42`, modes that claim peripheral pooling fidelity now carry an explicit `pooling_family` field separating the two regimes.

- **Mode 15 ("TTM Synthesis (Tier 3)") relabeled** to "TTM Cortical Pooling (Tier 3 — research)". Description updated to acknowledge that on hardware where WebGPU's default `maxStorageBuffersPerShaderStage` cap (8) is below pyramid-synth's requirement (9), mode 15 silently runs MIP/DoG fallback rather than its published cortical-sector pipeline. Any prior demo or validation run citing mode 15 as cortical-peripheral-pooling output should be re-checked against this caveat.
- **`pooling_family` field added** to modes 10, 14, 15, 16:
  - `acuity_loss`: modes 10, 14, 16. MIP/DoG real-time pooling, RFV-safe by design.
  - `cortical_pooling`: mode 15. Aspirational sector-based geometry; research-only; falls back to acuity_loss behavior below the storage-buffer cap.

### Tuned

*(Correction 2026-12-11: the entry below describes an effect that did not occur. Modes 10, 14 and 16 have `cmf_enabled` on, and on that path `peripheral.frag` derives band cutoffs from `cmf_a` and never reads `dog_e2`, so the change altered no rendered pixel. The values were reverted to 0.15; see Unreleased.)*

- **`dog_e2` lowered 0.15 → 0.10 in the `acuity_loss` family** (modes 10, 14, 16). Sharper acuity falloff with eccentricity: modes in this family now produce visibly stronger peripheral degradation, especially in the parafovea and near periphery, while the foveal core stays preserved. Only this existing parameter changed; the M-scaling curve `s_min(e) = s₀ × (1 + e/E₂)` keeps its form. Mode 0 (no pooling_family), mode 15 (cortical_pooling), and modes 1/6/7/9/12/20 are untouched.

## [2.7.2] - 2026-04-06

### Fixed
- **Visual memory activating on launch despite Off setting**: `currentVisualMemory || 20` treated the saved value `0` (Off) as falsy, silently enabling Inhibition of Return mode (limit=20) on every launch. The menu correctly showed "Off" but the memory mask was active, preserving previously-fixated text in the far periphery. Fixed with explicit `undefined` check.

## [2.7.1] - 2026-03-30

### Added
- **Scanpath replay**: ScanpathPlayer (GazeModel drop-in) replays recorded eye movement sequences. COCO-Search18 importer, UEyes duration fix, CLI per-fixation frame capture.
- **Gazeplot mode**: Visual memory accumulation across fixation sequences with `--gazeplot-diagram` scanpath overlay on captures.
- **Figma plugin v1.5.0**: Model fidelity brought to parity with desktop v2.7: 12-band DoG spatial frequency decomposition, per-band chromatic attenuation (castleCSF), far-periphery decay ramps, rod desaturation. 9 new shader uniforms with biological defaults.

### Fixed
- **Unified eccentricity master curve**: 6 overlapping smoothsteps → 1 C2-continuous curve + power functions, eliminating Mach bands in parafoveal color transitions.
- **Luma/chroma split foveal blend** (Mullen 1991): Chromatic decay on uniform surfaces is now gradual. Previously it dropped abruptly.
- **Visual memory mask**: Suppresses V4-stage color effects in remembered regions; parafoveal radius (2.5× fovea) for recalled fixation footprint.
- **Scanpath coordinate mapping**: Correct DPR and image scaling for retina displays.

## [2.7.0] - 2026-03-25

### Added
- **Tier 2.75 WebGPU Compute Pipeline (Mode 14, Default)**: Laplacian pyramid decomposition (4 bands + DC residual) with per-tile cross-scale magnitude correlation extraction and spectrum-matching synthesis. 15 dispatches per frame via `webgpu-pyramid-compute.js`. Three WGSL shaders: `pyramid-decompose.wgsl` (luminance, blur/downsample, band subtraction), `pyramid-stats.wgsl` (atomic accumulate + finalize → 18 floats/tile), `pyramid-synth.wgsl` (sine-grating noise + variance matching + bilinear interpolation + multi-band reconstruction). Produces spatially coherent peripheral texture instead of Tier 2.5's colored noise.
- **Bilinear Tile Interpolation**: Variance, magnitude, and cross-scale correlation bilinearly interpolated between 4 nearest tile centers before scaling noise. Eliminates crosshatch artifact at tile boundaries where adjacent tiles had different content characteristics.
- **Isotropic 4-Orientation Noise**: Sum of 4 rotated sine gratings (0/45/90/135 degrees) per band with per-pixel phase jitter. Replaces axis-aligned `sin(x)*cos(y)` which produced diagonal fringing. Noise variance recalibrated to 0.5 for the 4-grating sum.
- **Eccentricity-Graded Content Replacement**: Synthesis alpha scales with eccentricity: near-fovea (0.15) preserves structure, far periphery (0.8) replaces content. High-variance tiles get more noise disruption than low-variance tiles, producing the crowding mechanism. *(Correction 2026-10-01: the Wave 7c crowding test has not validated this. `tests/validation/wave7c-crowding.json` is a known-failing diagnostic because the isolated-letter OCR baseline is unreadable.)*
- **Gaze-Based Stable Seed**: Noise seed derived from gaze position instead of pixel coordinates. Eliminates shimmer during fixation.
- **Subband Tiling Visualization**: 3x2 grid rendering of Laplacian pyramid bands (4 frequency bands + residual + original) with contrast-stretched bandpass for blog use.
- **Python Reference Generator**: `scripts/generate-pyramid-reference.py` generates ground-truth pyramid decomposition data via pyrtools for unit test validation.
- **Pyramid Decomposition Tests**: 30 unit tests validating decomposition against pyrtools reference data.
- **Wave 7 Validation Scaffolding**: Specs and scripts for 7a (pyramid fidelity), 7b (stats accuracy), 7c (crowding asymmetry). Crowding capture and analysis scripts for Tier 2.5 vs 2.75 comparison.
- **Tier 3 TTM Synthesis Plan**: Architecture spec (`docs/specs/tier3_ttm_synthesis_plan.md`) for content replacement within pooling regions.
- **Compute Phase in FrameTimer**: Timer mark for WebGPU compute dispatch duration.
- **Acuity-Gated Saliency**: Saliency protection decays with eccentricity (acuity falloff form from Strasburger et al. 2011; E2 tuned to 8.0° for web content).
- **Eccentricity-Weighted Congestion**: Two-scale Feature Congestion: foveal (σ=2.5) + peripheral (σ=5.0).
- **Comfort Mode**: Checkbox in Simulation → Behavior adds +1° to clear zone via shader distance offset. Approximates a hypothesized fovea + microsaccade envelope (a working convention that has not been measured; see `docs/comfort-zone-research.md`).
- **Compute Texture Comparison**: `capture-compute-texture.js` + `compare-compute-textures.js` for isolated pipeline validation. Wave 7.5: MAD=0.86 between Tier 2.5 (near-black) and Tier 2.75 (structured content).
- **Tier 3 Lessons Learned**: `docs/specs/tier3_lessons_learned.md`: failed pure-pooling attempt, fragment shader fixes identified.

### Changed
- **Default Mode**: 12 (FOVI Cortical Grid) → 14 (Pyramid Mongrel). Multi-scale pyramid synthesis replaces single-scale oriented noise for peripheral rendering. Previous default accessible via menu.
- **Mode-Switch Pipeline Recreation**: Switching between Tier 2.5 and Tier 2.75 modes now destroys and recreates the WebGPU compute pipeline with the correct buffer layout. Fixes crash when switching between mode 10/14.
- **Cross-Scale Correlation Strength**: 0.5 → 0.8 for stronger parent-child band coupling.

### Fixed
- **Bilinear Stats Interpolation**: `match_stats` shader now interpolates all tile statistics (variance, magnitude, correlation) between nearest tile centers. Eliminates crosshatch artifact at content boundaries.
- **Diagonal Fringing**: Axis-aligned noise replaced with 4-orientation isotropic sum. Diagonal artifacts at band edges eliminated.
- **Eccentricity Blend**: Synthesis was applying uniform noise strength regardless of distance from fovea. Now graded from 0.15 (foveal) to 0.8 (far peripheral).

## [2.6.1] - 2026-03-22

*(Note 2026-10-01: v2.6.1 was never published as a GitHub release, its tag was never pushed, and package.json never read 2.6.1. These changes first shipped in v2.7.0.)*

### Fixed
- **Scrollbar protection bypass**: Scrollbar detection now bypasses the full pipeline (previously only the memory mask). Prevents peripheral distortion from bleeding into native scrollbar rendering.
- **Foveal radius menu separators**: Removed separator elements from foveal radius radio group for cleaner layout.

### Changed
- **ArXiv paper**: Reframed as "Restricted Focus Viewer," 25% trim, 4 empirical claim corrections, citation audit fixes.
- **Mongrel textures spec**: Rewritten as architectural plan with Tier 3 TTM synthesis path.
- **ROADMAP**: Condensed from narrative to table format.

### Added
- **Science agent**: `.claude/agents/science-agent.md` for automated citation validation against source papers.
- **Reading span (Rayner 1998)**: Added to simulation limitations documentation.

## [2.6.0] - 2026-03-19

**Blog post:** [Isotropic Cortical Sampling](https://andyed.github.io/scrutinizer-www/blog/2026-03-21-v2.6.html) | [Release notes](docs/release_notes_v2.6.0.md)

### Added
- **FOVI Cortical Grid (Mode 12, Default)**: Isotropic cortical sampling from Blauch, Alvarez & Konkle (2026, arxiv:2602.03766) is now the default mode. Sector geometry derived from `w = log(r + a)` parameterizes the displacement pipeline: noise frequency scales inversely with sector extent, scramble cell size tracks sector extent (capped at 16px, floor 8px). Sector geometry sets the *transition rate*; the rendering mechanism is still noise displacement. 19-test geometry suite validates math against Blauch's Python to 3 decimal places.
- **Bender/Cutter Extraction**: V1 displacement components extracted as parameterized GLSL structs (`BenderConfig`, `CutterConfig`) with `applyBender()` and `applyCutter()` functions. Researchers can swap implementations by constructing different configs. Type 1 (Shredder) refactored to use extracted functions, with identical behavior.
- **Smooth Content Detection**: DoG band reconstruction artifacts on gradients (the "halo") eliminated by detecting when `pooledCol ≈ foveaCol` and snapping pooledCol to foveaCol. On structured content (text, edges), the detection is a no-op.
- **Isotropic Rendering Validation**: `scripts/validate-isotropic-rendering.js`: 12-check suite covering angular isotropy, readability destruction, texture preservation, dark mode scatter, and mode comparison. 24 comparison captures across 4 pages × 3 modes × 2 fixations.
- **Mode Graduation Spec**: `docs/specs/mode_graduation.md`: process for promoting modes to default (test baselines, toggles, docs).
- **ArXiv Figure: FOVI Geometry**: Print-quality 2×3 composite figure (`docs/arxiv-paper/figures/fig-fovi-geometry.html`) showing Gaussian → Polar → Isotropic progression with pooled-content visualization. Self-contained HTML with PNG export.
- **Interactive Grid Demo**: Side-by-side visualization of uniform, polar, and isotropic cortical sampling grids (`scrutinizer-www/demos/isotropic-grid-demo.html`). Aspect-ratio coloring, pooled-content mode with selectable stimuli (checkerboard, text, radial, noise). Interactive controls for rings, spokes, field extent.

### Changed
- **Default Mode**: 10 (Compute Mongrel) → 12 (FOVI Cortical Grid). The sector-parameterized displacement produces fewer implausible long-range pixel scatters with a smoother degradation profile. Previous default accessible via menu.
- **V4 Halo Fix**: Restored pixel-space transitions for blur blend, contrast ramp, bypass transition, and fovea protection. corticalStrength-based transitions were too wide and created visible Mach bands on smooth gradients. Widened magnocellular contrast ramp from 4.5px to 22.5px to match blur blend zone.
- **Isotropic Cutter Cell Size**: Floor raised from 4px to 8px, cap from 12px to 16px. At 4px the Cutter grid fragmented characters at the fovea, dropping OCR recognition to 56% (below the 70% threshold). At 8px, foveal recognition is 84% while far-peripheral degradation remains at 52%, passing all four OCR validation criteria. *(Correction 2026-10-01: these OCR figures come from the same non-reproducible mode-12 profile corrected under Validation below; the OCR gate was not producing data at the time. See `docs/assessments/2026-06-05-post-isotropic-release-audit.md` #4.)*

### Fixed
- **Isotropic Mode Was Inert (Ship-Blocking)**: `v1_distortion_type: 5` (cortical_isotropic) was silently overwritten to type 1 (shatter) every frame by a legacy `mongrelMode` override on `peripheral.frag` line 1806. The guard condition exempted types 2, 3, and 4 but not type 5, so mode 12's sector geometry was computed but never reached the shader's isotropic code path. All captures, demos, and validation prior to this fix were running shatter distortion with isotropic uniforms ignored. Fixed by adding `config.v1_distortion_type != 5` to the exemption list.
- **Arxiv Citation Accuracy (Science Agent)**: Corrected FOVI paper title to "A biologically-inspired foveated interface for deep vision models" across 6 files using the [science agent](.claude/agents/science-agent.md) for CrossRef/BibTeX validation. Fixed author order (Alvarez before Konkle) where reversed. AI-confabulated title variants ("Foveation of inputs...", "Foveated vision in neural networks") replaced with actual paper title.
- **Missing Uniform Declaration**: `u_num_cortical_rings` was passed from JS but not declared in the shader.
- **OCR Baseline Stale**: Re-frozen OCR baseline at 1x DPR (1920×944) after mode 12 graduation changed capture geometry. Previous baseline was frozen at 2x DPR (3840×1888), causing foveal radius mismatch.

### Validation
- **OCR Profile (Mode 12)**: _[Corrected 2026-06-05]_ The figures previously stated here (Fovea 84% / Parafovea 60% / Near 62% / Far 52%, "monotonically declining") were never machine-generated and were inaccurate: parafovea→near rises (60→62), so the profile is not monotonic. The peripheral-OCR gate that should have produced these numbers was in fact dead (see [2.8.0: peripheral-OCR readability gate revived](#fixed-peripheral-ocr-readability-gate-revived-audit-2026-06-05-b4)); it has been revived to emit real per-eccentricity curves as data to `tests/validation/ocr-accuracy-curve.json` under a declining-trend predicate.
- **OCR Profile (Mode 0, reference)**: Fovea 100% | Parafovea 67% | Near 44% | Far 31%. Overall 40%.

## [2.5.0] - 2026-03-16

### Added
- **12-Band DoG Decomposition**: Extended from 8 half-octave bands (LOD 0.0–4.0) to 12 bands (LOD 0.0–6.0), covering 5.66–0.088 cpd. The four new low-frequency bands capture panel backgrounds, hero images, and page-level color regions, the scales where peripheral color perception is strongest.
- **Swatch-Aware Chromatic Preservation**: `mip[12]` Oklab chrominance magnitude distinguishes large uniform color regions from mixed/text content. Swatches retain up to 30% more color at the same eccentricity. The boost applies only to the frequency bands. The DC residual is left unboosted to prevent color halos.
- **Color Search Validation (Wave 1)**: Three-tier validation suite against published psychophysics. 24px dots at 5 eccentricity rings (2.5°–12.4°). Tier 1: 9/9 (monotonic decrease, BY ≥ 1.5× RG). Tier 2: 2/3 (Bowers ratio pass, green tracking pass, rendered-vs-model 5/20). Tier 3: 3/3 (Hansen correlation r=1.000, BY > RG every ring). *(Correction 2026-10-01: the "Hansen" comparison data in `hansen2009_color_naming.json` do not appear in Hansen et al. 2009, which reports detection, identification and discrimination thresholds; see `docs/specs/implemented/wave1_feature_search_validation.md`.)*
- **Smoke Test Pipeline**: `npm run capture-smoke`: 6-shot sanity check across 3 Electron batches. Covers basic render, mode switch, saliency debug, scroll, off-center fixation.
- **Capture Infrastructure**: Manifest-based skip logic (`capture-manifest.js`), batch orchestrator (`capture-runner.js`). Golden captures group shots by URL and reuse Electron instances.
- **New Test Suites**: `mip-fidelity.test.js` (DoG vs rect sampling), `isotropic-sectors.test.js` (cortical grid geometry), `stimulus-domain.test.js` (spectral mismatch, gamut, crowding). 258 tests across 11 suites (was 138).
- **Reference Pages**: `color-spectrum-v2.html` (improved band layout), `chroma-uniform.html` (uniform chromaticity stimulus), `grid-comparison.html` (MIP vs cortical grid), `ocr-text-grid.html` (readability testing).
- **Mode 12 Infrastructure**: Isotropic cortical sampling mode scaffolding (grid geometry not yet active in rendering).

### Changed
- **RG Decay Calibration**: `rg_decay` 0.072 → 0.085. BY/RG sensitivity ratio at ring 5 (12.4°) now 2.59 vs Bowers et al. (2025) 2.72 at 15° (5% off, was 21%). Single-exponential cannot capture biphasic RG decay at far eccentricities (a documented limitation).
- **Base Desaturation Ramp**: `lgn_ramp_end_mult` 2.0 → 6.0 for mode 0. Extends smoothstep from 1°–2° to 1°–6°, eliminating color cliff at parafoveal boundary. When per-band chromatic pooling is active, base ramp reduced to 40% strength to prevent stacking.
- **Base Desat Stacking Fix**: Per-band attenuation and base desaturation were multiplying, over-desaturating the periphery. Base ramp now scales to 40% when per-band is active.

### Fixed
- **Analyzer Sample Offset**: `analyze-color-search.js` was sampling at `RINGS[r] + halfBand` (outer edge of band) instead of `RINGS[r]` (band center). At outer rings the sample landed in the gap between bands, causing spurious monotonicity failures.
- **Foveal Boundary LOD**: `textureGrad` callers now use V1-distorted UV derivatives (`dFdx(distortedUV)`), fixing over-blur radially and under-blur tangentially at the foveal boundary.
- **Validation Eccentricity Label**: Bowers comparison now labeled as ring 5 (12.44°); it was previously labeled "~15°".

## [2.4.0] - 2026-03-13

### Added
- **Reading Span (Rayner 1998)**: Asymmetric foveal envelope shifts protection zone in the reading direction during horizontal pursuit over text content. Three gates (speed, horizontality, text structure) prevent false activation. Fovea center shifts by up to `radius × 0.7`. Directional velocity tracking (vx/vy) in GazeModel. Menu toggle: Vision Model → Reading Span (Rayner). Per-mode config: ON for presentation/default, OFF for research modes.
- **Wave 6: COCO-Periph Validation Scaffolding**: System-level peripheral encoding validation against Harrington et al. 2024. Download, capture, analyze, validate scripts. Published psychophysics data. Validation adversary agent spec. `npm run wave6` runs the full pipeline.
- **Citation Export Fields**: `foveaDeg` and `pxPerDeg` metadata in PNG captures for angular calibration documentation.
- **Reading Span Capture Script**: 4-scenario trajectory capture (`scripts/capture-reading-span.js`) with mid-sweep screenshot timing. Tests static, LTR, RTL, and disabled conditions.
- **Isotropic Cortical Sampling Spec**: Design document for isotropic log-polar sampling.

### Changed
- **Fovea Degree Correction**: `fovea_deg` 2.0→1.0 (1° radius = 2° diameter). Default `fovealRadius` 90→45px. Settings migration via `_foveaDegMigrated` flag halves existing user radius on first launch. All shader `px_per_deg` derivations updated.
- **Saccadic Blindness Default**: Now ON by default (was OFF).
- **Menu Labels**: Foveal radius options now show px/° units. "Double Vision" renamed to "Drunken Reading".

### Fixed
- **Mid-sweep capture timing**: Trajectory-based test captures now screenshot during active motion (previously after velocity decay).

## [2.3.0] - 2026-03-11

### Added
- **WebGPU Compute Mongrel Pipeline (Tier 2.5)**: Real-time summary-statistic texture synthesis via two-pass WebGPU compute. Pass 1: tile-based Oklab statistics extraction (luminance mean and variance, chrominance mean, four orientation energies). Pass 2: oriented noise synthesis from extracted moments. ~900 lines of pipeline code, under 0.3ms on integrated GPU. Graceful fallback to Tier 1 when WebGPU is unavailable.
- **Ratio Reconstruction**: Dual-LOD structure map sampling in `processLGN()`. Sharp LOD 0 for type/density, blurred LOD 4 for rhythm via R/G ratio (stable across content boundaries). Soft density gate feeds blurred density into the crowding sigmoid so V1-stage strength tapers smoothly at DOM edges (previously a hard edge). Structure map texture upgraded to `LINEAR_MIPMAP_LINEAR` with `generateMipmap()` on upload.
- **Fovea Radius Granularity**: Three new options around the 90px sweet spot (Tight 70px, Relaxed 110px, Wide 130px), with separator-grouped menu layout.
- **Oklab Variance Metrics**: Luminance and chrominance variance computation in `compare-crowding-modes.js` for quantitative mongrel quality comparison.
- **Seeded Flanker RNG**: Deterministic `mulberry32` PRNG for crowding captures, giving identical flanker placement across runs for reproducible A/B comparison.
- **Auto-Fallback Safety Harness**: 60-frame rolling window frame budget monitor with 30fps floor. Automatically disables WebGPU compute path and falls back to fragment shader pipeline if sustained frame drops detected.

### Files
- `renderer/webgpu-crowding-compute.js`: pipeline manager (device, buffers, bind groups, dispatch)
- `renderer/shaders/crowding-stats.wgsl`: pass 1, tile statistics extraction
- `renderer/shaders/crowding-synth.wgsl`: pass 2, oriented noise synthesis
- `renderer/webgpu-probe.js`: WebGPU capability detection
- `renderer/webgpu-safety.js`: frame budget monitor and auto-fallback

## [2.2.0] - 2026-03-09

### Added
- **Oriented DoG Bands (Phase 1-4)**: Orientation-selective band attenuation in `peripheral.frag`. Phase 1: oblique effect, with cardinal edges' M-scaling cutoffs pushed ~50% further (Appelle 1972). *(Correction 2026-10-01: in the v2.2.0 shader the finest band's cardinal advantage over oblique edges is ~14% at the default bias, ~3% for the coarsest band.)* Phase 2: 4-channel oriented energy decomposition (H/V/D45/D135), a coarse approximation of V1 simple-cell orientation tuning (Hubel & Wiesel 1962), replacing `cos(2θ)`. Phase 3: radial-tangential anisotropy, with tangential edges +30% and radial -15% (Toet & Levi 1992). Phase 4: per-band eccentricity fade of the cardinal advantage (Berkley, Kitterle & Watkins 1975; Pointer 1996). 3 uniforms: `u_dog_oriented`, `u_dog_orient_bias`, `u_dog_radial_bias`. 4-tap MIP-1 gradient with BGRA-corrected luminance, gradient magnitude gate. Enabled on modes 0 and 1.
- **Orientation Diagnostics**: Debug level 4 (4-channel energy: R=H, G=V, B=diagonal) and debug level 5 (band weights + orientation tint with fovea blend). Menu: Simulation → Utility → Orientation Diagnostics.
- **Keyboard Shortcuts**: Direct keyboard access to visualization modes via Simulation menu accelerators.
- **Oriented DoG Capture Script**: A/B capture comparing oriented vs isotropic DoG output across reference pages. `TEST_DOG_ORIENTED` and `TEST_DOG_ORIENT_BIAS` env vars for parametric testing.
- **Validation Report Format**: Claim/Basis/Result structure with pass/partial/fail badge pills, replacing Published/Validation/Result.
- **Validation Regression Tests**: 23 Jest tests encoding psychophysical validation findings (Waves 1–3: chromatic decay, spatial frequency ordering, density-gated crowding) as automated guards against `modes.json` parameter regressions. Loads parameters from source of truth and validates against Bowers 2025 published data.

### Changed
- **Mongrel textures spec**: Updated for v2.1 with timestamps added to all specs.
- **Roadmap**: Spec index table with status triage added. Linguistic priming spec refreshed to v3, roadmap condensed.

### Fixed
- **Debug 5 fovea circle**: White fovea circle in orientation diagnostics mode corrected.
- **Toolbar clipping**: Fixed toolbar clipping in visualization mode keyboard shortcut additions.
- **Scroll-to-top in captures**: Capture scripts now scroll to page top before capture, eliminating scroll-position variation.
- **Arxiv table overflow**: Fixed table overflow in two-column layout.

### Docs
- README: DOM-aware rendering rationale, LGN/V1/V4 pipeline table with deep links, structure map as DOM analysis, validation case study, psychophysical validation section with published data table.
- Arxiv paper: Gaussian comparison conditions added to saliency and color-search analysis. Communications review fixes.
- Release notes (v2.1): Undefined technical terms defined inline. Blog post links, published data links, grad student project cross-links added.

## [2.1.0] - 2026-03-08

### Added
- **8 Half-Octave DoG Bands**: `peripheral.frag` upgraded from 4 octave-spaced to 8 half-octave bands. 9 MIP levels (LOD 0.0–4.0), √2 frequency spacing, smoother blur gradient. Half-integer LODs use hardware trilinear interpolation natively.
- **Five-Wave Psychophysical Validation**: Automated test suite against published data: chromatic decay (Hansen 2009), spatial frequency (Rovamo 1979), crowding geometry (Bouma 1970), saliency protection (Itti & Koch 2001), mixed-density UI (Halverson & Hornof 2011). 5 capture scripts, 5 analysis scripts, 25+ golden captures.
- **15 Experimental Stimulus Pages**: Open-source HTML psychophysical stimuli (color-search, spatial-acuity, crowding variants, saliency-popout, face-test, halverson-mixed-density). Menu: Go → Reference Pages → Experimental Stimulus.
- **Capture Infrastructure**: `TEST_LOAD_TIMEOUT` for heavy external pages, `capture-appendix-baselines.js`, appendix figures (fig-a1, fig-a2).
- **Band Weight Analysis**: `scripts/analyze-dog-bands.js`: pure math analysis of DoG band weights across eccentricity for both linear and CMF paths.

### Fixed
- **Toolbar clipping**: `getSize()` → `getContentSize()` for child view bounds. Title bar height was eating into toolbar, cropping URL bar and eye toggle.
- **Polar sector R:T ratio**: `peripheral.frag` spoke count computed from biased ring width, cancelling 2:1 radial elongation. Fixed to use unbiased width.
- **V1 far-peripheral growth**: Growth factor tuned 0.5→1.5 via capture-analyze loop against crowding reference pages.
- **Composite Rovamo correlation**: Replaced per-band Spearman with frequency-weighted composite metric (r=0.600).

### Docs
- Arxiv paper: Walton 2021 contradiction fixed, WebGPU tiered roadmap, band equations updated to half-octave.
- Developer guide, primer, foveated vision model, oriented DoG spec all updated for 8-band architecture.

## [2.0.0] - 2026-03-07

### Added
- **Minecraft Mode (Mode 4)**: CMF-driven block quantization (4-64px) with per-channel Oklab neighbor averaging. Fovea-relative grid, RG boundaries merge while YV stays sharp.
- **Minecraft Eyeball (Mode 8)**: Polar variant: wedge-shaped sectors sized by CMF, radially elongated ~2:1 approximating TTM-predicted pooling geometry. *(Correction 2026-10-01: a spoke-count bug cancelled the elongation in this release, giving ~1:1 sectors. Fixed in v2.1.0; see "Polar sector R:T ratio" under [2.1.0].)* Same Oklab chromatic decay.
- **Blueprint Mode (Mode 3)**: ARIA-typed wireframe from live DOM. Structure map alpha encodes role IDs (0–12), shader renders color-coded bounding boxes. Fovea shows original content, periphery transitions to blueprint wireframe.
- **Density-Gated Crowding**: Sigmoid gate on structure map density modulates V1 distortion strength. Dense content gets full crowding; isolated elements spared (0.3× floor). Threshold=0.6, steepness=20.0.
- **Eccentricity Scaling**: `u_ecc_scaling` uniform (default 0.75, Brown et al. 2023) modulates pooling growth rate across all CMF-enabled modes.
- **Toggle Effects On/Off**: Simulation → Behavior → Toggle Effects (Cmd+E). Provides menu access to the toolbar eye button toggle.

### Changed
- **Chromatic decay recalibrated**: RG decay 0.059→0.072, YV decay 0.004→0.014 (fit to Bowers et al. 2025 contrast-sensitivity measurements, which are detection thresholds). *(Note 2026-10-01: this recalibration first shipped in v1.9.0, release commit 18f5781.)*
- **Mode count**: 9→10 modes (5 research, 4 presentation, 1 experimental).

### Fixed
- **Toolbar URL overflow**: Long URLs now truncate with ellipsis instead of pushing the eye toggle off-screen.
- **Toolbar icon alignment**: Eye toggle and version label vertically centered in 40px toolbar.

### Docs
- Arxiv paper synced with shipped features; new Open Questions section.
- 6 stale doc status lines updated (Planned→Shipped).

## [1.9.0] - 2026-03-04

### Added
- **Per-Channel Chromatic Pooling (castleCSF)**: Replaces uniform chrominance reduction with per-channel decay modeled on castleCSF (Ashraf et al. 2024) in DoG band reconstruction. RG (red-green) attenuates ~2.5× faster than achromatic; YV (blue-yellow) persists into far periphery. Both channels now have per-band frequency-dependent attenuation: large colored regions preserve hue further than small ones for both RG (k_ef=0.003) and YV (k_ef=0.008). Suprathreshold correction (`u_supra_exponent = 0.5`) converts castleCSF detection thresholds to appearance (Jiang, Shooner & Mullen 2022). 6 uniforms. Enabled on modes 0, 1, 9.
- **Chromatic pooling on Mode 9 (Congestion-Gated Pooling)**: Mode 9 now inherits full per-channel RG/YV chromatic pooling from Mode 0.
- **Saliency vs Congestion Split View**: Side-by-side heatmap rendering: saliency (indigo-white, "What pops out?") and congestion (blue-yellow-red, "How cluttered?") with labeled divider. Menu: Simulation → Utility → Congestion Report.
- **scrutinizer-audit CLI + MCP Server**: Headless analysis pipeline (Playwright) reusing congestion-core.js scoring. CLI: positional URLs, sitemap parsing, desktop+mobile viewports, JSON/HTML output, CI fail-above gate. MCP: `analyze_url`, `analyze_urls`, `compare_pages` tools.
- **Crowding Diagnostics**: Two reference pages (`crowding.html`, `crowding-stimulus.html`), simulation limitations doc, density-gated crowding spec.
- **Saccadic Blindness**: Foveal/parafoveal regions shrink proportionally to mouse velocity (`smoothstep(4, 10, velocity)`), simulating saccadic suppression. Menu toggle, off by default. Both shaders (peripheral.frag, peripheral2.frag).
- **Golden captures**: Chromatic pooling on/off variants for color-spectrum (modes 0, 1) and dashboard pages.
- **CMF MIP mapping unit tests**: Validate logarithmic CMF→MIP level conversion.

### Fixed
- **Chromatic eccentricity decoupling**: Per-band RG/YV decay now uses true gaze eccentricity (`visual_ecc`) instead of V1 distortion-coupled eccentricity. The chromatic path previously treated a pixel at 15° as ~0.6°, so castleCSF decay was near-zero. Spatial band weights (w0-w3) still use `coupledEccentricity`.
- **Suprathreshold chromatic correction**: castleCSF k_e values describe detection thresholds, so appearance needs a separate correction. Added power-law compression (exponent 0.5): reds at 10° retain ~51% instead of ~26%.
- **Red Kill Switch gating**: Guarded with `u_chromatic_pooling < 0.5 || u_dog_enabled < 0.5`. Per-band RG decay at the correct eccentricity handles red suppression. Base desaturation always runs and complements it.
- **Chromatic pooling override**: `_chromaticPoolingOverride` flag pattern prevents `updateConfigFromMode()` from clobbering manual toggle on every frame.
- **CMF→MIP mapping**: Corrected to `ln(r+a) - ln(a)` with `cortical_max` normalization (commit 5be3b2b).

### Removed
- **Mode 8 (Gaussian Desaturation)**: Removed. castleCSF per-channel pooling (v1.9.0) supersedes the Gaussian vs smoothstep desaturation comparison. The mode was also broken: missing `chromatic_pooling` in config caused triple desaturation stacking on saturated content. The Gaussian functional form (exp(-r/σ)) is wrong for RG decay: Bowers, Gegenfurtner & Goettker (2025) showed RG attenuation is biphasic (steep to ~15°, then shallower). Gaussian color decay remains in Mode 6 (CMF standalone) where it serves a different purpose.

### Changed
- **Mode 4: Cyberpunk → Minecraft (Block Pooling)**: Blocks sized to CMF MIP level (4-64px), fovea-relative grid, channel-independent neighbor color averaging in Oklab. Demonstrates customizing the baseline simulation: the same CMF math, visible as block geometry.
- **Rename `fovi_*` → `cmf_*`**: Config keys, shader uniforms, and JS variables renamed from `fovi_` prefix to `cmf_`. "FOVI" is the name of a specific model; the feature is the general cortical magnification function (CMF).
- **CMF log path default for Modes 0 and 1**: Research modes now use logarithmic MIP scaling via CMF instead of legacy linear `normalizedEcc * 2.5`. Mode 7 retains `cmf_enabled: false` as frozen comparison baseline.
- **Doc terminology scrub**: Replaced "desaturation" with "chromatic pooling" / "chrominance reduction" across 8 docs where describing biology. Peripheral color is pooled, with mean chromaticity preserved.
- **Hansen et al. 2009 citation correction**: The paper measures detection, identification and discrimination thresholds. It does not measure suprathreshold appearance. Separated from Jiang et al. 2022 citation. PDF archived in `docs/research/`.

## [1.8.0] - 2026-03-03

### Added
- **Feature Congestion Pipeline (Rosenholtz 2007)**: Simplified Oklab-space Feature Congestion: local variance across L, |a|, |b| channels with fixed σ=2.5. Dual-worker architecture: saliency (256px real-time) + congestion (1024px on-demand). Scoring: `sqrt(congestion_p90 × 0.7 + edgeDensity_p90 × 0.3) × 100`. Validated against Python reference (Spearman ρ = 0.93 at 768px).
- **ComplexityHUD**: Interactive draggable overlay with Score / Stats / Spatial tabs. Congestion heatmap on TEXTURE4 (blue → yellow → red). Scroll/navigation-aware: hides on scroll, restores when fresh results arrive.
- **Mode 9: Congestion-Gated Pooling**: High-congestion regions get up to 2× MIP pooling boost via `coupledEccentricity × (1 + congestion)`. Auto-starts high-res congestion worker on mode selection; recomputes on scroll/navigation. Tests Rosenholtz (2012) prediction that clutter and crowding share the same summary-statistic computation. Tagged `experimental` category.
- **Validation pipeline**: Three-script architecture (`validate-congestion.py`, `extract-congestion.js`, `compare-congestion.js`) for Spearman rank correlation against `visual-clutter`, a third-party Python port of Rosenholtz's Feature Congestion measure.

### Fixed
- **Parafoveal blur band**: Replaced flat `eccentricityScale = 0.15` across the entire parafovea with a `smoothstep` ramp from 0.0 (inner) to 0.15 (outer boundary). Inner parafovea stays sharp, so word-length cues survive (Rayner 1998). Widened fovea-to-pooled MIP blend from `fovea_radius × 0.1` to `× 0.5` to eliminate the abrupt soft step.

### Changed
- **Linear M-scaling**: Replaced geometric 2x band cutoffs (0.3, 0.6, 1.2, 2.4 × E2) with Rovamo & Virsu (1979) formula. New cutoffs: `E2 × (2^k − 1)` giving 1, 3, 7, 15 × E2. Coarse structure persists further into periphery.
- **E2 recalibration**: High-Key 0.5→0.15, Biological 0.4→0.12 to preserve band-0 onset under linear cutoffs.
- **Approximate Laplacian pyramid**: Qualified "Laplacian pyramid" terminology across all docs, arxiv paper, and shader comments. Hardware MIP filtering is box/bilinear, while a Laplacian pyramid uses Gaussian filtering (Burt & Adelson 1983). Added citation to `references.bib`.
- **Output clamping**: Final color clamped to [0,1] to prevent negative-going band artifacts.
- **Golden captures**: Removed 348MB bulk captures from tracking, gitignored. Curated mode-comparison captures in `docs/golden/`.
- **.claude config**: Checked in settings, skills, and agent memory.

## [1.7.1] - 2026-02-28

*(Note 2026-10-01: v1.7.1 was never tagged or published. These changes are already in the v1.7.0 tag and GitHub release.)*

### Changed
- **Simulation Menu Reorganization**: Restructured the Simulation menu to foreground behavioral simulation over rendering presentation.
    - **Behavior** submenu is now first and contains Visual Memory, Enable Structure Map, Enable Saliency Modulation (the cognitive processes being modeled).
    - Experimental simulation models (FOVI, Legacy v1.6, Gaussian Desaturation) moved from Utility to Behavior, since they are alternative pipelines for testing.
    - **Utility** submenu replaces the old "Aesthetic Mode" nesting and contains the 6 rendering/presentation modes plus Show Structure Map / Show Saliency Map debug views.
    - **Content Analysis** submenu removed. Its items were redistributed to Behavior (Enable toggles) and Utility (Show toggles).
    - Foveal, Peripheral, and Visual Overlay submenus unchanged.
    - Aesthetic mode radio buttons now sync across Behavior and Utility submenus via menu rebuild on selection.
    - Menu organization only; shaders and modes.json are unchanged.

## [1.7.0] - 2026-02-28

### Added
- **FOVI Cortical Magnification Function**: Added FOVI's CMF (Blauch, Alvarez & Konkle, 2026, arxiv:2602.03766) as a switchable MIP-sampling mode. This implements one component of FOVI, the spatial resolution falloff. The kNN sensor manifold and neural network pipeline are not implemented.
    - New uniforms: `u_cmf_enabled`, `u_cmf_a`, `u_cmf_color_sigma`.
    - When enabled: logarithmic MIP scaling via CMF (log2((r_deg + a) / a)) and CMF-derived DoG band cutoffs.
    - Modes 0 & 1 retain the legacy pipeline (`cmf_enabled: false`). FOVI's CMF models cortical magnification only and omits other sources of peripheral detail loss (crowding, RF growth, contrast sensitivity). Existing parameters already approximate the combined perceptual effect.
- **Mode 6: FOVI (Cortical Magnification)**: FOVI's CMF as a standalone MIP-sampling mode, orthogonal to Scrutinizer pipeline.
    - Single CMF-driven MIP blur (no DoG band decomposition).
    - Gaussian color decay (V4 style 6) is Scrutinizer's own addition for perceptual comparison. FOVI is purely spatial and has no color decay.
    - No LGN gating or V1 distortion, giving a clean comparison baseline.
- **Mode 7: Legacy v1.6 (Comparison)**: Frozen v1.6 pipeline snapshot for A/B dogfooding.
    - Linear MIP scaling, hand-tuned DoG cutoffs, `cmf_enabled: false`.
    - Identical to pre-v1.7 mode 0 behavior.
- **Mode 8: Gaussian Desaturation (Experimental)**: Controlled experiment isolating desaturation curve shape.
    - Identical pipeline to mode 0 (same DoG, LGN gating, V1 distortion, MIP).
    - Replaces smoothstep ramp with Gaussian exponential decay: `1 - exp(-r_deg / sigma)`.
    - Single variable changed for perceptual matching study: which curve better models the rod-cone transition?
    - Sigma (4.0 default) maps to effective cone density falloff distance in degrees.

### Changed
- modes.json metadata version bumped to 2.0.0 (new `cmf_*` pipeline params).

## [1.6.0] - 2026-02-28

### Changed
- **De-Monolith Refactor**: Extracted three domain modules from the 969-line `scrutinizer.js` monolith:
    - `gaze-model.js` (166 lines): oculomotor system proxy (velocity tracking, fixation detection, saccadic suppression)
    - `visual-memory.js` (254 lines): visuospatial working memory model (fixation buffer, mask rendering, decay)
    - `content-analysis.js` (356 lines): pre-cortical feature extraction stage (structure map scanning, saliency, DOM observation)
    - `scrutinizer.js` is now a thin Pipeline Orchestrator (535 lines) with backward-compatible property proxies.
- **Unit Tests**: Added 138 unit tests for pure-function modules (oklab-utils: 73, gestalt-processor: 41, color-saliency-map: 24).

### Added
- **DoG Peripheral Reconstruction**: New biologically-inspired peripheral rendering mode replacing simple MIP pooling with Difference-of-Gaussians band decomposition.
    - Decomposes hardware MIP chain into 4 approximate Laplacian pyramid bands (box/bilinear filtering, which approximates Gaussian) with M-scaling rolloff per band.
    - Preserves low-frequency structure (layout, buttons, large text) while filtering high-frequency detail (serifs, fine textures).
    - Gated by the `dog_enabled` uniform. Legacy MIP pooling is preserved when disabled.
    - New uniforms: `u_dog_enabled`, `u_dog_e2` (M-scaling half-resolution eccentricity), `u_dog_sharpness` (band rolloff sharpness).
    - Enabled by default in High-Key and Biological modes; other modes unchanged.
    - Near-zero additional cost: reuses existing hardware MIP chain from `gl.generateMipmap()`.

## [1.5.0] - 2026-01-30

### Added
- **Mobile Emulation**: New "Mobile Emulation" submenu in View menu.
    - Simulates iPhone viewport (390x844), scale factor (3.0), and User Agent.
    - Automatically resizes and locks window to phone dimensions.
    - Restores previous window size and desktop mode when disabled.
- **Touch Simulation (Alpha)**: Added support for synthesizing touch events.
    - Hold `Option` (Alt) + Click while in Mobile Emulation mode to trigger `touchStart` sequence instead of mouse events.
    - *Note: This is an experimental feature to unblock testing of touch-only interactions.*
- **Responsive Toolbar**: Redesigned toolbar URL input for better usability on narrow (mobile) screens.
    - Replaced inline text input with a clickable trigger button.
    - Added dedicated URL entry dialog window.

### Changed
- **Window Management**: Adjusted window bounds saving logic to ignore mobile emulation resizing, preserving user's desktop window preference.
- **Toolbar**: Updated toolbar layout to prevent overflow artifacts in small windows.
