/**
 * WebGL Renderer for Scrutinizer
 * Implements GPU-accelerated foveal rendering with "Mongrel" receptive field simulation.
 */

(() => {
    try {
        const { ipcRenderer } = require('electron');
        const fs = require('fs');
        const path = require('path');
        ipcRenderer.send('log:renderer', '[WebGLRenderer] Script execution started');

        const Logger = require('./logger');
        const { FOVEA_ASPECT_RATIO_DEFAULT } = require('./config');
        const { MAX_SCROLL_LOCK_RECTS } = require('../shared/scroll-registration');

        // Load mode registry from shared/modes.json
        let modesRegistry = null;
        try {
            const modesPath = path.join(__dirname, '..', 'shared', 'modes.json');
            modesRegistry = JSON.parse(fs.readFileSync(modesPath, 'utf8'));
            ipcRenderer.send('log:renderer', `[WebGLRenderer] Loaded ${Object.keys(modesRegistry.modes).length} modes from registry`);
        } catch (e) {
            console.warn('[WebGLRenderer] Could not load modes.json, using built-in defaults:', e.message);
        }

        class WebGLRenderer {
            constructor(canvas) {
                this.canvas = canvas;

                // Initialize WebGL 2 Context
                const gl = canvas.getContext('webgl2', {
                    alpha: true,
                    antialias: false,
                    preserveDrawingBuffer: true
                });
                this.gl = gl;

                if (!this.gl) {
                    Logger.error('[WebGL] WebGL 2 is required but not supported by this browser. Please use Chrome 56+, Firefox 51+, or Safari 15+.');
                    throw new Error('WebGL 2 not supported');
                }

                // Load shaders from file
                const vsSource = fs.readFileSync(path.join(__dirname, 'shaders', 'peripheral.vert'), 'utf8');
                const fsSource = fs.readFileSync(path.join(__dirname, 'shaders', 'peripheral.frag'), 'utf8');

                const { ipcRenderer } = require('electron');
                ipcRenderer.send('log:renderer', `[WebGLRenderer] WebGL context created: ${this.gl.constructor.name}`);

                this.program = null;
                this.texture = null;
                this.maskTexture = null;
                this.positionBuffer = null;
                this.texCoordBuffer = null;

                // Uniform locations
                this.resolutionLocation = null;
                this.mouseLocation = null;
                this.mouseStableLocation = null;
                this.foveaRadiusLocation = null; // Renamed to match shader concept (foveaRadius)
                this.pixelationLocation = null;
                this.intensityLocation = null;
                this.caStrengthLocation = null;
                this.debugBoundaryLocation = null;
                this.textureLocation = null;
                this.maskTextureLocation = null;
                this.useMaskLocation = null;
                this.velocityLocation = null;
                this.mongrelModeLocation = null;
                this.scrollbarWidthLocation = null;
                // this.aestheticModeLocation = null; // Removed in favor of granular uniforms

                // Granular Uniform Locations
                this.lgnUseStructureMaskLocation = null;
                this.lgnUseSaliencyGateLocation = null;
                this.v1DistortionTypeLocation = null;
                this.v1StrengthMultLocation = null;
                this.v4StyleIdLocation = null;
                this.lgnRampEndMultLocation = null;
                this.v1AnimateLocation = null;
                this.crowdingRadialBiasLocation = null;

                // DoG uniform locations
                this.dogEnabledLocation = null;
                this.dogE2Location = null;
                this.dogSharpnessLocation = null;

                // Gaussian blur comparison mode
                this.gaussianBlurModeLocation = null;

                // Cortical Magnification Function (CMF) uniform locations
                this.cmfEnabledLocation = null;
                this.cmfALocation = null;
                this.corticalMaxLocation = null;
                this.cmfColorSigmaLocation = null;
                this.eccScalingLocation = null;
                this.desatFloorLocation = null;

                // Chromatic pooling (castleCSF per-channel decay)
                this.chromaticPoolingLocation = null;
                this.rgDecayLocation = null;
                this.yvDecayLocation = null;
                this.yvFreqDecayLocation = null;
                this.supraExponentLocation = null;

                // Congestion overlay uniform location
                this.showCongestionLocation = null;

                // Saccadic blindness (suppress fovea during movement)
                this.saccadicBlindnessLocation = null;

                // Hard foveal passthrough (Band 0 invariant)
                this.foveaProtectLocation = null;

                // Reading span (Rayner asymmetric foveal envelope)
                this.velocityDirLocation = null;
                this.readingSpanLocation = null;
                this.readingSpanStrengthLocation = null;

                // Comfort mode (microsaccade dead zone)
                this.comfortRadiusLocation = null;

                // Congestion-gated pooling (hypothesis mode)
                this.congestionPoolingLocation = null;

                // Density-gated crowding (Bouma 1970)
                this.crowdingDensityThresholdLocation = null;
                this.crowdingDensitySteepnessLocation = null;

                // High-res congestion map (from dedicated congestion worker)
                this.congestionMapLocation = null;
                this.hasCongestionMapLocation = null;
                this.congestionMapSizeLocation = null;
                this._hasCongestionMapData = false;
                this._congestionMapWidth = 1;
                this._congestionMapHeight = 1;

                // WebGPU compute texture (Tier 2.5 metamer synthesis)
                this.computeTextureLocation = null;
                this.computeTierLocation = null;
                this.computeFrameScaleLocation = null;
                this.v4EccentricitySourceLocation = null;
                this._hasComputeData = false;
                this._computeTier = 0;
                this._computeFrameScale = [1.0, 1.0];

                // Default Configuration
                this.config = {
                    dom_aware_enabled: false,
                    lgn_use_structure_mask: true,
                    lgn_use_saliency_gate: true,
                    v1_distortion_type: 1, // Shatter
                    v1_strength_mult: 1.0,
                    v4_style_id: 0, // High-Key
                    lgn_ramp_end_mult: 3.0,
                    v1_animate: false,
                    num_cortical_rings: 0,
                    show_sector_grid: false,
                    dog_enabled: false,
                    dog_e2: 0.5,
                    dog_sharpness: 0.0,
                    dog_oriented: false,
                    dog_orient_bias: 1.0,
                    dog_radial_bias: 0.0,
                    length_tuning_enabled: false,
                    length_tuning_strength: 0.7,
                    length_tuning_midpoint: 0.5,
                    length_tuning_steepness: 8.0,
                    gaussian_blur_mode: false,
                    cmf_enabled: false,
                    cmf_a: 2.78,
                    cmf_color_sigma: 0.0,
                    chromatic_pooling: false,
                    rg_decay: 0.072,     // RG decay fit to Bowers 2025 detection sensitivity (29% at 15°, after supra_exponent)
                    rg_freq_decay: 0.003, // RG frequency-dependent decay (suprathreshold spatial summation)
                    yv_decay: 0.014,     // YV decay fit to Bowers 2025 detection sensitivity (79% at 15°, after supra_exponent)
                    yv_freq_decay: 0.008, // castleCSF k_ef for YV
                    supra_exponent: 0.5, // Threshold→appearance compression (Jiang et al. 2022)
                    show_congestion: 0,  // 0=off, 1=congestion heatmap, 2=saliency vs congestion
                    congestion_pooling: true,
                    saliency_acuity_e2: 8.0, // Half-sensitivity eccentricity (deg) for saliency gating
                    saccadic_blindness: true,
                    fovea_protect: true, // Hard inner-fovea passthrough — Band 0 invariant
                    reading_span: true,
                    reading_span_strength: 1.0,
                    compute_tier: 0
                };

                this.init(vsSource, fsSource);
                this.warmup();
            }

            warmup() {
                // Run async to avoid blocking main thread on startup
                setTimeout(() => {
                    // Save original canvas size
                    const originalWidth = this.canvas.width;
                    const originalHeight = this.canvas.height;

                    const dummyData = new Uint8Array(4 * 4 * 4);
                    dummyData.fill(128);
                    const dummyImage = new ImageData(new Uint8ClampedArray(dummyData), 4, 4);
                    this.uploadTexture(dummyImage);

                    // Render a single frame to force shader compilation
                    this.render(100, 100, 50, 50, 30);

                    // Restore original canvas size
                    if (originalWidth > 0 && originalHeight > 0) {
                        this.canvas.width = originalWidth;
                        this.canvas.height = originalHeight;
                    }

                    console.log('[WebGL] Shader warmup complete (Async)');
                }, 100);
            }

            init(vsSource, fsSource) {
                const gl = this.gl;

                this.program = this.createProgram(gl, vsSource, fsSource);
                const { ipcRenderer: ipc2 } = require('electron');
                ipc2.send('log:renderer', `[WebGLRenderer] Shaders compiled and program created successfully`);

                // Look up locations
                this.positionLocation = gl.getAttribLocation(this.program, "a_position");
                this.texCoordLocation = gl.getAttribLocation(this.program, "a_texCoord");

                this.resolutionLocation = gl.getUniformLocation(this.program, "u_resolution");
                this.mouseLocation = gl.getUniformLocation(this.program, "u_mouse");
                this.mouseStableLocation = gl.getUniformLocation(this.program, "u_mouse_stable");
                this.foveaRadiusLocation = gl.getUniformLocation(this.program, "u_foveaRadius");
                this.foveaAspectRatioLocation = gl.getUniformLocation(this.program, "u_fovea_aspect_ratio");
                if (!this.foveaAspectRatioLocation && this.foveaAspectRatioLocation !== 0) {
                    // Note: getUniformLocation returns null if not found. It might return an object (WebGLUniformLocation).
                    // In some browsers/implementations it might be strict.
                    // If it's null, the uniform is optimized away or missing.
                    console.warn('[WebGLRenderer] Warning: u_fovea_aspect_ratio uniform not found (may be optimized away if unused)');
                }
                this.pixelationLocation = gl.getUniformLocation(this.program, "u_pixelation");
                this.intensityLocation = gl.getUniformLocation(this.program, "u_intensity");
                this.caStrengthLocation = gl.getUniformLocation(this.program, "u_ca_strength");
                this.debugBoundaryLocation = gl.getUniformLocation(this.program, "u_debug_boundary");
                this.debugStructureLocation = gl.getUniformLocation(this.program, "u_debug_structure");
                this.textureLocation = gl.getUniformLocation(this.program, "u_texture");
                this.maskTextureLocation = gl.getUniformLocation(this.program, "u_maskTexture");
                this.structureMapLocation = gl.getUniformLocation(this.program, "u_structureMap");
                this.primitiveMapLocation = gl.getUniformLocation(this.program, "u_primitiveMap");
                this.primitiveMetaLocation = gl.getUniformLocation(this.program, "u_primitiveMeta");
                this.domAwareEnabledLocation = gl.getUniformLocation(this.program, "u_dom_aware_enabled");
                this.saliencyMapLocation = gl.getUniformLocation(this.program, "u_saliencyMap");
                this.hasStructureLocation = gl.getUniformLocation(this.program, "u_has_structure");
                this.enableSaliencyModulationLocation = gl.getUniformLocation(this.program, "u_enable_saliency_modulation");
                this.useMaskLocation = gl.getUniformLocation(this.program, "u_useMask");
                this.velocityLocation = gl.getUniformLocation(this.program, "u_velocity");
                this.mongrelModeLocation = gl.getUniformLocation(this.program, "u_mongrel_mode");
                this.scrollbarWidthLocation = gl.getUniformLocation(this.program, "u_scrollbarWidth");
                this.timeLocation = gl.getUniformLocation(this.program, "u_time");
                // this.aestheticModeLocation = gl.getUniformLocation(this.program, "u_aesthetic_mode");

                // Granular Uniforms
                this.lgnUseStructureMaskLocation = gl.getUniformLocation(this.program, "u_lgn_use_structure_mask");
                this.lgnUseSaliencyGateLocation = gl.getUniformLocation(this.program, "u_lgn_use_saliency_gate");
                this.v1DistortionTypeLocation = gl.getUniformLocation(this.program, "u_v1_distortion_type");
                this.v1StrengthMultLocation = gl.getUniformLocation(this.program, "u_v1_strength_mult");
                this.v4StyleIdLocation = gl.getUniformLocation(this.program, "u_v4_style_id");
                this.lgnRampEndMultLocation = gl.getUniformLocation(this.program, "u_lgn_ramp_end_mult");
                this.v1AnimateLocation = gl.getUniformLocation(this.program, "u_v1_animate");
                this.crowdingRadialBiasLocation = gl.getUniformLocation(this.program, "u_crowding_radial_bias");
                this.numCorticalRingsLocation = gl.getUniformLocation(this.program, "u_num_cortical_rings");
                this.showSectorGridLocation = gl.getUniformLocation(this.program, "u_show_sector_grid");

                // DoG uniform lookups
                this.dogEnabledLocation = gl.getUniformLocation(this.program, "u_dog_enabled");
                this.dogE2Location = gl.getUniformLocation(this.program, "u_dog_e2");
                this.dogSharpnessLocation = gl.getUniformLocation(this.program, "u_dog_sharpness");
                this.dogOrientedLocation = gl.getUniformLocation(this.program, "u_dog_oriented");
                this.dogOrientBiasLocation = gl.getUniformLocation(this.program, "u_dog_orient_bias");
                this.dogRadialBiasLocation = gl.getUniformLocation(this.program, "u_dog_radial_bias");

                // V1 length-tuning / end-stopping (Hubel-Wiesel 1965, CBM 2002).
                // See docs/specs/length_tuned_edge_suppression.md.
                this.lengthTuningEnabledLocation = gl.getUniformLocation(this.program, "u_length_tuning_enabled");
                this.lengthTuningStrengthLocation = gl.getUniformLocation(this.program, "u_length_tuning_strength");
                this.lengthTuningMidpointLocation = gl.getUniformLocation(this.program, "u_length_tuning_midpoint");
                this.lengthTuningSteepnessLocation = gl.getUniformLocation(this.program, "u_length_tuning_steepness");

                // Gaussian blur comparison mode
                this.gaussianBlurModeLocation = gl.getUniformLocation(this.program, "u_gaussian_blur_mode");

                // Cortical Magnification Function (CMF) uniform lookups
                this.cmfEnabledLocation = gl.getUniformLocation(this.program, "u_cmf_enabled");
                this.cmfALocation = gl.getUniformLocation(this.program, "u_cmf_a");
                this.corticalMaxLocation = gl.getUniformLocation(this.program, "u_cortical_max");
                this.cmfColorSigmaLocation = gl.getUniformLocation(this.program, "u_cmf_color_sigma");
                this.eccScalingLocation = gl.getUniformLocation(this.program, "u_ecc_scaling");
                this.desatFloorLocation = gl.getUniformLocation(this.program, "u_desat_floor");

                // Chromatic pooling uniform lookup
                this.chromaticPoolingLocation = gl.getUniformLocation(this.program, "u_chromatic_pooling");
                this.rgDecayLocation = gl.getUniformLocation(this.program, "u_rg_decay");
                this.rgFreqDecayLocation = gl.getUniformLocation(this.program, "u_rg_freq_decay");
                this.yvDecayLocation = gl.getUniformLocation(this.program, "u_yv_decay");
                this.yvFreqDecayLocation = gl.getUniformLocation(this.program, "u_yv_freq_decay");
                this.supraExponentLocation = gl.getUniformLocation(this.program, "u_supra_exponent");

                // Congestion overlay uniform lookup
                this.showCongestionLocation = gl.getUniformLocation(this.program, "u_show_congestion");

                // Saccadic blindness uniform lookup
                this.saccadicBlindnessLocation = gl.getUniformLocation(this.program, "u_saccadic_blindness");
                this.foveaProtectLocation = gl.getUniformLocation(this.program, "u_fovea_protect");

                // Reading span (Rayner asymmetric foveal envelope) uniform lookups
                this.velocityDirLocation = gl.getUniformLocation(this.program, "u_velocity_dir");
                this.readingSpanLocation = gl.getUniformLocation(this.program, "u_reading_span");
                this.readingSpanStrengthLocation = gl.getUniformLocation(this.program, "u_reading_span_strength");

                // Comfort mode (microsaccade dead zone)
                this.comfortRadiusLocation = gl.getUniformLocation(this.program, "u_comfort_radius");

                // Congestion-gated pooling uniform lookup
                this.congestionPoolingLocation = gl.getUniformLocation(this.program, "u_congestion_pooling");

                // Resolution-gated saliency: acuity decay (Strasburger et al. 2011)
                this.saliencyAcuityE2Location = gl.getUniformLocation(this.program, "u_saliency_acuity_e2");

                // Density-gated crowding uniform lookups
                this.crowdingDensityThresholdLocation = gl.getUniformLocation(this.program, "u_crowding_density_threshold");
                this.crowdingDensitySteepnessLocation = gl.getUniformLocation(this.program, "u_crowding_density_steepness");

                // High-res congestion map uniform lookups
                this.congestionMapLocation = gl.getUniformLocation(this.program, "u_congestionMap");
                this.hasCongestionMapLocation = gl.getUniformLocation(this.program, "u_hasCongestionMap");
                this.congestionMapSizeLocation = gl.getUniformLocation(this.program, "u_congestionMapSize");

                // WebGPU compute texture uniform lookups (Tier 2.5)
                this.computeTextureLocation = gl.getUniformLocation(this.program, "u_computeStatTexture");
                this.computeTierLocation = gl.getUniformLocation(this.program, "u_compute_tier");
                this.computeFrameScaleLocation = gl.getUniformLocation(this.program, "u_compute_frame_scale");
                // Option A: V4 eccentricity source (0.0=v1_coupled, 1.0=eccentricity)
                this.v4EccentricitySourceLocation = gl.getUniformLocation(this.program, "u_v4_eccentricity_source");
                // Scroll registration offsets (see setContentOffsets)
                this.frameOffsetLocation = gl.getUniformLocation(this.program, "u_frame_offset");
                this.structureOffsetLocation = gl.getUniformLocation(this.program, "u_structure_offset");
                this.saliencyOffsetLocation = gl.getUniformLocation(this.program, "u_saliency_offset");
                this.congestionOffsetLocation = gl.getUniformLocation(this.program, "u_congestion_offset");
                this.computeOffsetLocation = gl.getUniformLocation(this.program, "u_compute_offset");
                this.scrollLockLocation = gl.getUniformLocation(this.program, "u_scroll_lock");
                this.scrollLockCountLocation = gl.getUniformLocation(this.program, "u_scroll_lock_count");
                // Inner-scroller pane: its rect and per-texture offsets (see setPaneRegistration)
                this.paneRectLocation = gl.getUniformLocation(this.program, "u_pane_rect");
                this.paneOffsetLocations = {
                    frame: gl.getUniformLocation(this.program, "u_frame_pane_offset"),
                    structure: gl.getUniformLocation(this.program, "u_structure_pane_offset"),
                    saliency: gl.getUniformLocation(this.program, "u_saliency_pane_offset"),
                    congestion: gl.getUniformLocation(this.program, "u_congestion_pane_offset"),
                    compute: gl.getUniformLocation(this.program, "u_compute_pane_offset")
                };

                // Create buffers
                this.positionBuffer = gl.createBuffer();
                gl.bindBuffer(gl.ARRAY_BUFFER, this.positionBuffer);
                gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([
                    -1, -1,
                    1, -1,
                    -1, 1,
                    -1, 1,
                    1, -1,
                    1, 1,
                ]), gl.STATIC_DRAW);

                this.texCoordBuffer = gl.createBuffer();
                gl.bindBuffer(gl.ARRAY_BUFFER, this.texCoordBuffer);
                gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([
                    0, 1,
                    1, 1,
                    0, 0,
                    0, 0,
                    1, 1,
                    1, 0,
                ]), gl.STATIC_DRAW);

                // Create texture with MIP-map support for Mongrel pooling
                // MIP-maps enable textureLod() in shader for eccentricity-based sampling
                this.texture = gl.createTexture();
                gl.bindTexture(gl.TEXTURE_2D, this.texture);
                gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
                gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
                // LINEAR_MIPMAP_LINEAR = trilinear filtering across MIP levels
                gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
                gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);

                // Create mask texture
                this.maskTexture = gl.createTexture();
                gl.bindTexture(gl.TEXTURE_2D, this.maskTexture);
                gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
                gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
                gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
                gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
                const dummyMask = new Uint8Array([0, 0, 0, 255]);
                gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, dummyMask);

                // Create structure map texture
                this.structureMapTexture = gl.createTexture();
                gl.bindTexture(gl.TEXTURE_2D, this.structureMapTexture);
                gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
                gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
                // LINEAR_MIPMAP_LINEAR = trilinear filtering for ratio reconstruction
                // textureLod() samples sharp (LOD 0) and blurred (LOD 4) structure independently
                gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
                gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
                // Initialize to WHITE (Full Density) so effects are visible by default before first scan
                const dummyStructure = new Uint8Array([255, 255, 255, 255]);
                gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, dummyStructure);

                // Create primitive map texture (GL_TEXTURE6) — DOM-aware perception
                // path. R=primitive_type_id; id 0 = ui_surface / baseline fallback,
                // so the default dummy routes shader dispatch to the existing
                // pipeline until a real map is uploaded.
                this.primitiveMapTexture = gl.createTexture();
                gl.activeTexture(gl.TEXTURE6);
                gl.bindTexture(gl.TEXTURE_2D, this.primitiveMapTexture);
                gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
                gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
                gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
                gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
                const dummyPrimitive = new Uint8Array([0, 0, 0, 0]);
                gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, dummyPrimitive);

                // Create primitive meta texture (GL_TEXTURE7) — geometry metadata
                // (x-height in R). Dummy x-height=0 means "no text metadata," so
                // the compositor falls through to baseline.
                this.primitiveMetaTexture = gl.createTexture();
                gl.activeTexture(gl.TEXTURE7);
                gl.bindTexture(gl.TEXTURE_2D, this.primitiveMetaTexture);
                gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
                gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
                gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
                gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
                const dummyMeta = new Uint8Array([0, 0, 0, 0]);
                gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, dummyMeta);

                // Create saliency map texture (GL_TEXTURE3)
                this.saliencyMapTexture = gl.createTexture();
                gl.activeTexture(gl.TEXTURE3);
                gl.bindTexture(gl.TEXTURE_2D, this.saliencyMapTexture);
                gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
                gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
                // Initialize to BLACK (0.0 Saliency)
                const dummySaliency = new Uint8Array([0, 0, 0, 255]);
                gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, dummySaliency);
                // MIP-enabled for Bouma-scaled fallback path (textureLod in shader)
                gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
                gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
                gl.generateMipmap(gl.TEXTURE_2D);

                // Create high-res congestion map texture (GL_TEXTURE4)
                // MIP-enabled for Bouma-scaled edge density sampling (textureLod in shader)
                this.congestionMapTexture = gl.createTexture();
                gl.activeTexture(gl.TEXTURE4);
                gl.bindTexture(gl.TEXTURE_2D, this.congestionMapTexture);
                gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
                gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
                // Initialize to BLACK (no congestion data)
                const dummyCongestion = new Uint8Array([0, 0, 0, 255]);
                gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, dummyCongestion);
                gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
                gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
                gl.generateMipmap(gl.TEXTURE_2D);
                this._congestionMapWidth = 1;
                this._congestionMapHeight = 1;

                // Create WebGPU compute texture (GL_TEXTURE5) — Tier 2.5 metamer output
                this.computeTexture = gl.createTexture();
                gl.activeTexture(gl.TEXTURE5);
                gl.bindTexture(gl.TEXTURE_2D, this.computeTexture);
                gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
                gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
                gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
                gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
                // Dummy 1x1 black pixel
                const dummyCompute = new Uint8Array([0, 0, 0, 0]);
                gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, dummyCompute);
            }

            createProgram(gl, vsSource, fsSource) {
                const vs = this.compileShader(gl, gl.VERTEX_SHADER, vsSource);
                const fs = this.compileShader(gl, gl.FRAGMENT_SHADER, fsSource);

                const program = gl.createProgram();
                gl.attachShader(program, vs);
                gl.attachShader(program, fs);
                gl.linkProgram(program);

                if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
                    throw new Error('Program link error: ' + gl.getProgramInfoLog(program));
                }
                return program;
            }

            compileShader(gl, type, source) {
                const shader = gl.createShader(type);
                gl.shaderSource(shader, source);
                gl.compileShader(shader);

                if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
                    const info = gl.getShaderInfoLog(shader);
                    gl.deleteShader(shader);
                    throw new Error('Shader compile error: ' + info);
                }
                return shader;
            }

            uploadTexture(image) {
                const gl = this.gl;
                gl.activeTexture(gl.TEXTURE0);
                gl.bindTexture(gl.TEXTURE_2D, this.texture);
                // Use RGBA (raw) instead of sRGB to prevent automatic linearization.
                // This ensures the shader receives the exact color values from the source,
                // avoiding gamma shifts (darkening) when outputting directly to the screen.
                gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);

                // Generate MIP-maps for Mongrel pooling (Tier 1)
                // This enables textureLod() to sample different resolution levels
                // based on eccentricity from fovea, simulating receptive field growth
                gl.generateMipmap(gl.TEXTURE_2D);
            }

            uploadMask(image) {
                const gl = this.gl;
                gl.activeTexture(gl.TEXTURE1);
                gl.bindTexture(gl.TEXTURE_2D, this.maskTexture);
                gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
            }

            uploadStructureMap(image) {
                const gl = this.gl;
                gl.activeTexture(gl.TEXTURE2);
                gl.bindTexture(gl.TEXTURE_2D, this.structureMapTexture);
                // CRITICAL: Disable alpha premultiplication to preserve RGB values
                // Alpha channel stores saliency and must not affect RGB (rhythm, density, type)
                gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
                gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
                gl.generateMipmap(gl.TEXTURE_2D); // MIP chain for ratio reconstruction (LOD 4 blur)
                gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true); // Restore default
            }

            uploadPrimitiveMap(image) {
                const gl = this.gl;
                gl.activeTexture(gl.TEXTURE6);
                gl.bindTexture(gl.TEXTURE_2D, this.primitiveMapTexture);
                // Disable alpha premultiplication — alpha carries extentPresence,
                // RGB carries type_id + fidelity channels, all must survive intact.
                gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
                gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
                gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
            }

            uploadPrimitiveMeta(image) {
                const gl = this.gl;
                gl.activeTexture(gl.TEXTURE7);
                gl.bindTexture(gl.TEXTURE_2D, this.primitiveMetaTexture);
                gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
                gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
                gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
            }

            uploadSaliencyMap(image) {
                const gl = this.gl;
                gl.activeTexture(gl.TEXTURE3);
                gl.bindTexture(gl.TEXTURE_2D, this.saliencyMapTexture);
                gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
                gl.generateMipmap(gl.TEXTURE_2D);
            }

            uploadCongestionMap(image) {
                const gl = this.gl;
                gl.activeTexture(gl.TEXTURE4);
                gl.bindTexture(gl.TEXTURE_2D, this.congestionMapTexture);
                gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
                gl.generateMipmap(gl.TEXTURE_2D);
                this._congestionMapWidth = image.width || image.naturalWidth || 1;
                this._congestionMapHeight = image.height || image.naturalHeight || 1;
                this._hasCongestionMapData = true;
            }

            clearCongestionMap() {
                const gl = this.gl;
                gl.activeTexture(gl.TEXTURE4);
                gl.bindTexture(gl.TEXTURE_2D, this.congestionMapTexture);
                const empty = new Uint8Array([0, 0, 0, 255]);
                gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, empty);
                gl.generateMipmap(gl.TEXTURE_2D);
                this._congestionMapWidth = 1;
                this._congestionMapHeight = 1;
                this._hasCongestionMapData = false;
            }

            /**
             * Upload WebGPU compute result to TEXTURE5.
             * @param {Uint8Array} data - RGBA pixel data (alpha = blend weight, NOT premultiplied)
             * @param {number} width
             * @param {number} height
             * @param {number} canvasWidth - full canvas width for UV scale
             * @param {number} canvasHeight - full canvas height for UV scale
             */
            uploadComputeTexture(data, width, height, canvasWidth, canvasHeight) {
                const gl = this.gl;
                gl.activeTexture(gl.TEXTURE5);
                gl.bindTexture(gl.TEXTURE_2D, this.computeTexture);
                // Disable premultiply — alpha encodes blend weight, not transparency
                gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
                gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, width, height, 0, gl.RGBA, gl.UNSIGNED_BYTE, data);
                gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true); // Restore
                this._hasComputeData = true;

                // Both source and compute textures cover the same frame content
                // and are stretched by the GPU to fill the canvas quad identically.
                // No UV correction needed — 1:1 mapping.
                this._computeFrameScale = [1.0, 1.0];
            }

            /**
             * Per-texture scroll registration offsets in UV units: how far the
             * live page has scrolled past the position each texture was made
             * at, as a fraction of the canvas. Keys: frame, structure,
             * saliency, congestion, compute. Missing keys keep their value.
             * @param {Object<string, {x:number, y:number}>} offsets
             */
            setContentOffsets(offsets) {
                if (!this._contentOffsets) this._contentOffsets = {};
                for (const key of ['frame', 'structure', 'saliency', 'congestion', 'compute']) {
                    const o = offsets && offsets[key];
                    if (!o) continue;
                    this._contentOffsets[key] = [
                        Number.isFinite(o.x) ? o.x : 0,
                        Number.isFinite(o.y) ? o.y : 0
                    ];
                }
            }

            /**
             * Scroll-locked boxes (fixed, stuck sticky) as UV rects
             * [x0, y0, x1, y1]; the shader zeroes every content offset inside
             * them. At most MAX_SCROLL_LOCK_RECTS (the shader's array size).
             * @param {Array<number[]>} rects
             */
            setScrollLock(rects) {
                if (!this._scrollLock) this._scrollLock = new Float32Array(MAX_SCROLL_LOCK_RECTS * 4);
                const n = Array.isArray(rects) ? Math.min(rects.length, MAX_SCROLL_LOCK_RECTS) : 0;
                for (let i = 0; i < n; i++) this._scrollLock.set(rects[i], i * 4);
                this._scrollLockCount = n;
            }

            /**
             * Inner-scroller registration: the pane's live viewport rect in UV
             * ([x0, y0, x1, y1]; null = no pane) and, per texture, how far the
             * pane has scrolled past the state that texture was made at (UV).
             * Samples inside the rect shift by the pane offset on top of the
             * window offset (setContentOffsets).
             * @param {number[]|null} rect
             * @param {Object<string, {x:number, y:number}>} [offsets]
             */
            setPaneRegistration(rect, offsets) {
                const ok = Array.isArray(rect) && rect.length === 4 && rect.every(Number.isFinite);
                this._paneRect = ok ? rect.slice() : [0, 0, 0, 0];
                this._paneOffsets = {};
                for (const key of ['frame', 'structure', 'saliency', 'congestion', 'compute']) {
                    const o = ok && offsets && offsets[key];
                    this._paneOffsets[key] = o
                        ? [Number.isFinite(o.x) ? o.x : 0, Number.isFinite(o.y) ? o.y : 0]
                        : [0, 0];
                }
            }

            /**
             * Set the compute tier level (0 = disabled, 2.5 = active).
             */
            setComputeTier(tier) {
                this._computeTier = tier;
                if (tier === 0) {
                    this._hasComputeData = false;
                }
            }

            /**
             * Mark compute texture as stale — shader falls back to MIP chain
             * until next uploadComputeTexture() call with fresh data.
             */
            invalidateComputeTexture() {
                this._hasComputeData = false;
            }

            updateConfigFromMode(modeId) {
                // Preserve runtime toggles that aren't mode-specific.
                // show_congestion is set by setShowCongestion() and must survive
                // the per-frame config reset — it's a user toggle, not a mode property.
                const savedShowCongestion = this.config.show_congestion;
                // chromatic_pooling can be overridden by menu toggle or TEST_CHROMATIC_POOLING.
                // Only preserve if explicitly overridden (flag set by toggleChromaticPooling).
                const savedChromaticOverride = this._chromaticPoolingOverride;
                const savedCongestionPooling = this._congestionPoolingOverride;
                const savedSaccadicBlindness = this._saccadicBlindnessOverride;
                const savedReadingSpan = this._readingSpanOverride;
                const savedGaussianBlurMode = this._gaussianBlurModeOverride;
                const savedDogE2 = this._dogE2Override;
                const savedDogOriented = this._dogOrientedOverride;
                const savedDogOrientBias = this._dogOrientBiasOverride;

                // Default: High-Key (0)
                const defaults = {
                    dom_aware_enabled: false,
                    lgn_use_structure_mask: true,
                    lgn_use_saliency_gate: true,
                    v1_distortion_type: 1, // Shatter
                    v1_strength_mult: 1.0,
                    v4_style_id: 0,
                    lgn_ramp_end_mult: 2.0,
                    v1_animate: false,
                    num_cortical_rings: 0,
                    show_sector_grid: false,
                    dog_enabled: false,
                    dog_e2: 0.5,
                    dog_sharpness: 0.0,
                    dog_oriented: false,
                    dog_orient_bias: 1.0,
                    dog_radial_bias: 0.0,
                    length_tuning_enabled: false,
                    length_tuning_strength: 0.7,
                    length_tuning_midpoint: 0.5,
                    length_tuning_steepness: 8.0,
                    gaussian_blur_mode: false,
                    cmf_enabled: false,
                    cmf_a: 2.78,
                    cmf_color_sigma: 0.0,
                    congestion_pooling: true,
                    reading_span: true,
                    reading_span_strength: 1.0,
                    compute_tier: 0,
                    // Chromatic keys: seven modes carry none, and a missing default
                    // here reached the uniform as NaN once chromatic pooling was on.
                    chromatic_pooling: false,
                    rg_decay: 0.072,
                    rg_freq_decay: 0.003,
                    yv_decay: 0.014,
                    yv_freq_decay: 0.008,
                    supra_exponent: 0.5,
                    ecc_scaling: 0.75,
                    crowding_density_threshold: 0.3,
                    crowding_density_steepness: 20.0
                };

                // Runtime state that is not a mode property and has no override flag.
                // This rebuild runs every frame; without carrying these, Foveal
                // Passthrough was off whatever the menu said, and Comfort Mode's
                // radius was wiped between scrutinizer.js setting it and the upload.
                const savedFoveaProtect = this.config.fovea_protect;
                const savedComfortRadius = this.config.comfort_radius;

                this.config = { ...defaults };
                this.config.show_congestion = savedShowCongestion;
                this.config.fovea_protect = savedFoveaProtect ?? true;
                this.config.comfort_radius = Number.isFinite(savedComfortRadius) ? savedComfortRadius : 0.0;
                // Defer chromatic override restore until after mode config loads (below)

                // Try registry-based lookup first
                if (modesRegistry && modesRegistry.modes) {
                    // Find mode by ID
                    const modeEntry = Object.values(modesRegistry.modes).find(m =>
                        m.id === Math.round(modeId)
                    );

                    if (modeEntry && modeEntry.pipeline) {
                        const p = modeEntry.pipeline;
                        this.config.dom_aware_enabled = p.dom_aware_enabled ?? defaults.dom_aware_enabled;
                        this.config.lgn_use_structure_mask = p.lgn_use_structure_mask ?? defaults.lgn_use_structure_mask;
                        this.config.lgn_use_saliency_gate = p.lgn_use_saliency_gate ?? defaults.lgn_use_saliency_gate;
                        this.config.lgn_ramp_end_mult = p.lgn_ramp_end_mult ?? defaults.lgn_ramp_end_mult;
                        this.config.v1_distortion_type = p.v1_distortion_type ?? defaults.v1_distortion_type;
                        this.config.v1_strength_mult = p.v1_strength_mult ?? defaults.v1_strength_mult;
                        this.config.v1_animate = p.v1_animate ?? defaults.v1_animate;
                        this.config.num_cortical_rings = p.num_cortical_rings ?? defaults.num_cortical_rings;
                        this.config.show_sector_grid = p.show_sector_grid ?? defaults.show_sector_grid;
                        this.config.v4_style_id = p.v4_style_id ?? defaults.v4_style_id;
                        this.config.dog_enabled = p.dog_enabled ?? defaults.dog_enabled;
                        this.config.dog_e2 = p.dog_e2 ?? defaults.dog_e2;
                        this.config.dog_sharpness = p.dog_sharpness ?? defaults.dog_sharpness;
                        this.config.dog_oriented = p.dog_oriented ?? defaults.dog_oriented;
                        this.config.dog_orient_bias = p.dog_orient_bias ?? defaults.dog_orient_bias;
                        this.config.dog_radial_bias = p.dog_radial_bias ?? defaults.dog_radial_bias;
                        this.config.length_tuning_enabled = p.length_tuning_enabled ?? defaults.length_tuning_enabled;
                        this.config.length_tuning_strength = p.length_tuning_strength ?? defaults.length_tuning_strength;
                        this.config.length_tuning_midpoint = p.length_tuning_midpoint ?? defaults.length_tuning_midpoint;
                        this.config.length_tuning_steepness = p.length_tuning_steepness ?? defaults.length_tuning_steepness;
                        this.config.gaussian_blur_mode = p.gaussian_blur_mode ?? defaults.gaussian_blur_mode;
                        this.config.cmf_enabled = p.cmf_enabled ?? defaults.cmf_enabled;
                        this.config.cmf_a = p.cmf_a ?? defaults.cmf_a;
                        this.config.cmf_color_sigma = p.cmf_color_sigma ?? defaults.cmf_color_sigma;
                        this.config.ecc_scaling = p.ecc_scaling ?? defaults.ecc_scaling;
                        this.config.crowding_density_threshold = p.crowding_density_threshold ?? defaults.crowding_density_threshold;
                        this.config.crowding_density_steepness = p.crowding_density_steepness ?? defaults.crowding_density_steepness;
                        this.config.congestion_pooling = p.congestion_pooling ?? defaults.congestion_pooling;
                        this.config.chromatic_pooling = p.chromatic_pooling ?? defaults.chromatic_pooling;
                        this.config.rg_decay = p.rg_decay ?? defaults.rg_decay;
                        this.config.rg_freq_decay = p.rg_freq_decay ?? defaults.rg_freq_decay;
                        this.config.yv_decay = p.yv_decay ?? defaults.yv_decay;
                        this.config.yv_freq_decay = p.yv_freq_decay ?? defaults.yv_freq_decay;
                        this.config.supra_exponent = p.supra_exponent ?? defaults.supra_exponent;
                        this.config.compute_tier = p.compute_tier ?? defaults.compute_tier;
                        this.config.v4_eccentricity_source = p.v4_eccentricity_source ?? 0;
                        this.config.reading_span = p.reading_span ?? defaults.reading_span;
                        this.config.reading_span_strength = p.reading_span_strength ?? defaults.reading_span_strength;

                        // Store current mode metadata for export
                        this.currentMode = modeEntry;
                        // Restore manual chromatic pooling override if set
                        if (savedChromaticOverride !== undefined) {
                            this.config.chromatic_pooling = savedChromaticOverride;
                        }
                        if (savedCongestionPooling !== undefined) {
                            this.config.congestion_pooling = savedCongestionPooling;
                        }
                        if (savedSaccadicBlindness !== undefined) {
                            this.config.saccadic_blindness = savedSaccadicBlindness;
                        }
                        if (savedReadingSpan !== undefined) {
                            this.config.reading_span = savedReadingSpan;
                        }
                        if (savedGaussianBlurMode !== undefined) {
                            this.config.gaussian_blur_mode = savedGaussianBlurMode;
                        }
                        if (savedDogE2 !== undefined) {
                            this.config.dog_e2 = savedDogE2;
                        }
                        if (savedDogOriented !== undefined) {
                            this.config.dog_oriented = savedDogOriented;
                        }
                        if (savedDogOrientBias !== undefined) {
                            this.config.dog_orient_bias = savedDogOrientBias;
                        }
                        return;
                    }
                }

                // Fallback: Original hardcoded logic (for backward compatibility)
                if (modeId > 0.5 && modeId < 1.5) { // Lab (1)
                    this.config.v4_style_id = 1;
                    this.config.lgn_ramp_end_mult = 3.0;
                } else if (modeId > 1.5 && modeId < 2.5) { // Frosted (2)
                    this.config.v4_style_id = 2;
                    this.config.lgn_ramp_end_mult = 3.0;
                } else if (modeId > 2.5 && modeId < 3.5) { // Blueprint (3)
                    this.config.v1_distortion_type = 2; // None
                    this.config.v4_style_id = 3;
                    this.config.lgn_ramp_end_mult = 2.0;
                } else if (modeId > 3.5 && modeId < 4.5) { // Minecraft (4)
                    this.config.v1_distortion_type = 3; // Pixelate (Saliency-Guided)
                    this.config.v4_style_id = 4;
                    this.config.lgn_ramp_end_mult = 2.0;
                } else if (modeId > 7.5 && modeId < 8.5) { // Minecraft Eyeball (8)
                    this.config.v1_distortion_type = 4;
                    this.config.v4_style_id = 8;
                    this.config.lgn_ramp_end_mult = 2.0;
                } else if (modeId > 4.5) { // Trippy (5)
                    this.config.lgn_use_structure_mask = false;
                    this.config.v1_distortion_type = 0; // Noise
                    this.config.v1_strength_mult = 3.0;
                    this.config.v4_style_id = 5;
                    this.config.lgn_ramp_end_mult = 1.5;
                    this.config.v1_animate = true;
                }
            }

            clear() {
                const gl = this.gl;
                gl.clearColor(0.0, 0.0, 0.0, 0.0);
                gl.clear(gl.COLOR_BUFFER_BIT);
            }
            render(width, height, mouseX, mouseY, foveaRadius, foveaAspectRatio = FOVEA_ASPECT_RATIO_DEFAULT, intensity = 0.6, caStrength = 1.0, debugBoundary = 0.0, debugStructure = 0.0, useMask = 0.0, mongrelMode = 1.0, aestheticMode = 0.0, velocity = 0.0, stableMouseX = 0.0, stableMouseY = 0.0, hasStructure = 0.0, enableSaliencyModulation = 1.0, time = 0.0, scrollbarWidth = 17.0, velocityDirX = 0.0, velocityDirY = 0.0) {
                if (!this.program) {
                    console.error('[WebGLRenderer] render() called but program is null!');
                    return;
                }

                // Log first render
                if (!this.renderCallCount) {
                    this.renderCallCount = 0;
                }
                this.renderCallCount++;
                if (this.renderCallCount === 1) {
                    const { ipcRenderer } = require('electron');
                    ipcRenderer.send('log:renderer', `[WebGLRenderer] First render: ${width}x${height}, radius=${foveaRadius}, mode=${mongrelMode}`);
                }

                // Safety check for aspect ratio to prevent division by zero in shader.
                // Default sourced from FOVEA_ASPECT_RATIO_DEFAULT in renderer/config.js
                // (single source of truth — see citation TODO there).
                if (!foveaAspectRatio || foveaAspectRatio < 0.1) {
                    foveaAspectRatio = FOVEA_ASPECT_RATIO_DEFAULT;
                }

                const gl = this.gl;

                if (this.canvas.width !== width || this.canvas.height !== height) {
                    this.canvas.width = width;
                    this.canvas.height = height;
                }
                gl.viewport(0, 0, width, height);

                // Enable blending for transparent window composition
                gl.enable(gl.BLEND);
                gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

                gl.useProgram(this.program);

                gl.enableVertexAttribArray(this.positionLocation);
                gl.bindBuffer(gl.ARRAY_BUFFER, this.positionBuffer);
                gl.vertexAttribPointer(this.positionLocation, 2, gl.FLOAT, false, 0, 0);

                gl.enableVertexAttribArray(this.texCoordLocation);
                gl.bindBuffer(gl.ARRAY_BUFFER, this.texCoordBuffer);
                gl.vertexAttribPointer(this.texCoordLocation, 2, gl.FLOAT, false, 0, 0);

                gl.activeTexture(gl.TEXTURE0);
                gl.bindTexture(gl.TEXTURE_2D, this.texture);
                gl.uniform1i(this.textureLocation, 0);

                gl.activeTexture(gl.TEXTURE1);
                gl.bindTexture(gl.TEXTURE_2D, this.maskTexture);
                gl.uniform1i(this.maskTextureLocation, 1);

                gl.activeTexture(gl.TEXTURE2);
                gl.bindTexture(gl.TEXTURE_2D, this.structureMapTexture);
                gl.uniform1i(this.structureMapLocation, 2);

                gl.activeTexture(gl.TEXTURE3);
                gl.bindTexture(gl.TEXTURE_2D, this.saliencyMapTexture);
                gl.uniform1i(this.saliencyMapLocation, 3);

                gl.activeTexture(gl.TEXTURE4);
                gl.bindTexture(gl.TEXTURE_2D, this.congestionMapTexture);
                gl.uniform1i(this.congestionMapLocation, 4);
                gl.uniform1f(this.hasCongestionMapLocation, this._hasCongestionMapData ? 1.0 : 0.0);
                gl.uniform2f(this.congestionMapSizeLocation, this._congestionMapWidth || 1, this._congestionMapHeight || 1);

                // Tier 2.5: WebGPU compute metamer texture
                gl.activeTexture(gl.TEXTURE5);
                gl.bindTexture(gl.TEXTURE_2D, this.computeTexture);
                gl.uniform1i(this.computeTextureLocation, 5);

                // DOM-aware primitive map (Stage 3 plumbing; compositor reads in Stage 4)
                gl.activeTexture(gl.TEXTURE6);
                gl.bindTexture(gl.TEXTURE_2D, this.primitiveMapTexture);
                gl.uniform1i(this.primitiveMapLocation, 6);

                // DOM-aware primitive meta (per-primitive geometry: x-height)
                gl.activeTexture(gl.TEXTURE7);
                gl.bindTexture(gl.TEXTURE_2D, this.primitiveMetaTexture);
                gl.uniform1i(this.primitiveMetaLocation, 7);
                // For Tier 3+, always pass the config compute_tier so the shader can
                // bypass V1 displacement even when compute texture isn't ready yet.
                // For Tier 2.x, gate on _hasComputeData to avoid sampling empty texture.
                const effectiveTier = (this.config.compute_tier >= 3.0)
                    ? this.config.compute_tier
                    : (this._hasComputeData ? this._computeTier : 0.0);
                gl.uniform1f(this.computeTierLocation, effectiveTier);
                gl.uniform2f(this.computeFrameScaleLocation, this._computeFrameScale[0], this._computeFrameScale[1]);
                gl.uniform1f(this.v4EccentricitySourceLocation, this.config.v4_eccentricity_source || 0.0);

                const offsets = this._contentOffsets || {};
                const zero = [0, 0];
                gl.uniform2fv(this.frameOffsetLocation, offsets.frame || zero);
                gl.uniform2fv(this.structureOffsetLocation, offsets.structure || zero);
                gl.uniform2fv(this.saliencyOffsetLocation, offsets.saliency || zero);
                gl.uniform2fv(this.congestionOffsetLocation, offsets.congestion || zero);
                gl.uniform2fv(this.computeOffsetLocation, offsets.compute || zero);
                if (this._scrollLock) gl.uniform4fv(this.scrollLockLocation, this._scrollLock);
                gl.uniform1i(this.scrollLockCountLocation, this._scrollLockCount || 0);
                gl.uniform4fv(this.paneRectLocation, this._paneRect || [0, 0, 0, 0]);
                const paneOffsets = this._paneOffsets || {};
                for (const key of Object.keys(this.paneOffsetLocations || {})) {
                    gl.uniform2fv(this.paneOffsetLocations[key], paneOffsets[key] || zero);
                }

                gl.uniform2f(this.resolutionLocation, width, height);
                gl.uniform2f(this.mouseLocation, mouseX, mouseY);
                gl.uniform2f(this.mouseStableLocation, stableMouseX, stableMouseY);
                gl.uniform1f(this.foveaRadiusLocation, foveaRadius);
                gl.uniform1f(this.foveaAspectRatioLocation, foveaAspectRatio);
                gl.uniform1f(this.pixelationLocation, 0.15 * intensity);
                gl.uniform1f(this.intensityLocation, intensity);
                gl.uniform1f(this.caStrengthLocation, caStrength);
                gl.uniform1f(this.debugBoundaryLocation, debugBoundary);
                gl.uniform1f(this.debugStructureLocation, debugStructure);
                gl.uniform1f(this.useMaskLocation, useMask);

                if (Math.random() < 0.005) {
                    const { ipcRenderer } = require('electron');
                    ipcRenderer.send('log:renderer', `[WebGLRenderer] Render: useMask=${useMask}`);
                }

                gl.uniform1f(this.velocityLocation, velocity);
                gl.uniform1f(this.mongrelModeLocation, mongrelMode);
                gl.uniform1f(this.timeLocation, time);
                gl.uniform1f(this.scrollbarWidthLocation, scrollbarWidth);
                // gl.uniform1f(this.aestheticModeLocation, aestheticMode);

                // Update Config based on Mode (Legacy Support / Preset Logic)
                this.updateConfigFromMode(aestheticMode);

                // Compute cortical_max from screen geometry + foveal calibration
                // Foveal radius encodes pixels-per-degree (fovea ≈ 1° radius, 2° diameter).
                // r_max in degrees = (screen_half_diagonal / fovea_radius) × 1°.
                // cortical_max = ln(r_max + a) - ln(a), the total cortical distance range.
                const foveaDeg = 1.0;
                const halfDiag = Math.sqrt(width * width + height * height) / 2;
                const rMaxDeg = (halfDiag / foveaRadius) * foveaDeg;
                const cmfA = this.config.cmf_a || 2.78;
                const corticalMax = Math.log1p(rMaxDeg / cmfA);

                if (!this._lastCorticalMax || Math.abs(corticalMax - this._lastCorticalMax) > 0.01) {
                    console.log(`[WebGLRenderer] CMF cortical_max=${corticalMax.toFixed(3)} (r_max=${rMaxDeg.toFixed(1)}° a=${cmfA} fovea=${foveaRadius}px ${width}×${height})`);
                    this._lastCorticalMax = corticalMax;
                }

                // Upload Granular Uniforms
                gl.uniform1f(this.lgnUseStructureMaskLocation, this.config.lgn_use_structure_mask ? 1.0 : 0.0);
                gl.uniform1f(this.domAwareEnabledLocation, this.config.dom_aware_enabled ? 1.0 : 0.0);
                gl.uniform1f(this.lgnUseSaliencyGateLocation, this.config.lgn_use_saliency_gate ? 1.0 : 0.0);
                gl.uniform1i(this.v1DistortionTypeLocation, this.config.v1_distortion_type);
                gl.uniform1f(this.v1StrengthMultLocation, this.config.v1_strength_mult);
                gl.uniform1i(this.v4StyleIdLocation, this.config.v4_style_id);
                gl.uniform1f(this.lgnRampEndMultLocation, this.config.lgn_ramp_end_mult);
                gl.uniform1f(this.v1AnimateLocation, this.config.v1_animate ? 1.0 : 0.0);
                gl.uniform1f(this.numCorticalRingsLocation, this.config.num_cortical_rings ?? 0.0);
                gl.uniform1f(this.showSectorGridLocation, this.config.show_sector_grid ? 1.0 : 0.0);
                gl.uniform1f(this.crowdingRadialBiasLocation, this.config.crowdingRadialBias ?? 2.0);
                gl.uniform1f(this.dogEnabledLocation, this.config.dog_enabled ? 1.0 : 0.0);
                gl.uniform1f(this.dogE2Location, this.config.dog_e2);
                gl.uniform1f(this.dogSharpnessLocation, this.config.dog_sharpness);
                gl.uniform1f(this.dogOrientedLocation, this.config.dog_oriented ? 1.0 : 0.0);
                gl.uniform1f(this.dogOrientBiasLocation, this.config.dog_orient_bias);
                gl.uniform1f(this.dogRadialBiasLocation, this.config.dog_radial_bias);
                // Length-tuning suppression for structural chrome.
                gl.uniform1f(this.lengthTuningEnabledLocation, this.config.length_tuning_enabled ? 1.0 : 0.0);
                gl.uniform1f(this.lengthTuningStrengthLocation, this.config.length_tuning_strength ?? 0.7);
                gl.uniform1f(this.lengthTuningMidpointLocation, this.config.length_tuning_midpoint ?? 0.5);
                gl.uniform1f(this.lengthTuningSteepnessLocation, this.config.length_tuning_steepness ?? 8.0);
                gl.uniform1f(this.gaussianBlurModeLocation, this.config.gaussian_blur_mode ? 1.0 : 0.0);
                gl.uniform1f(this.cmfEnabledLocation, this.config.cmf_enabled ? 1.0 : 0.0);
                gl.uniform1f(this.cmfALocation, this.config.cmf_a);
                gl.uniform1f(this.corticalMaxLocation, corticalMax);
                gl.uniform1f(this.cmfColorSigmaLocation, this.config.cmf_color_sigma);
                gl.uniform1f(this.eccScalingLocation, this.config.ecc_scaling ?? 0.75);
                gl.uniform1f(this.desatFloorLocation, this.config.desat_floor ?? 1.0);
                gl.uniform1f(this.chromaticPoolingLocation, this.config.chromatic_pooling ? 1.0 : 0.0);
                gl.uniform1f(this.rgDecayLocation, this.config.rg_decay);
                gl.uniform1f(this.rgFreqDecayLocation, this.config.rg_freq_decay);
                gl.uniform1f(this.yvDecayLocation, this.config.yv_decay);
                gl.uniform1f(this.yvFreqDecayLocation, this.config.yv_freq_decay);
                gl.uniform1f(this.supraExponentLocation, this.config.supra_exponent);
                gl.uniform1f(this.hasStructureLocation, hasStructure);
                gl.uniform1f(this.enableSaliencyModulationLocation, enableSaliencyModulation);
                gl.uniform1i(this.showCongestionLocation, this.config.show_congestion);
                gl.uniform1f(this.saccadicBlindnessLocation, this.config.saccadic_blindness ? 1.0 : 0.0);
                gl.uniform1f(this.foveaProtectLocation, this.config.fovea_protect ? 1.0 : 0.0);
                gl.uniform2f(this.velocityDirLocation, velocityDirX, velocityDirY);
                gl.uniform1f(this.readingSpanLocation, this.config.reading_span ? 1.0 : 0.0);
                gl.uniform1f(this.readingSpanStrengthLocation, this.config.reading_span_strength);
                gl.uniform1f(this.comfortRadiusLocation, this.config.comfort_radius || 0.0);
                gl.uniform1f(this.congestionPoolingLocation, this.config.congestion_pooling ? 1.0 : 0.0);
                gl.uniform1f(this.saliencyAcuityE2Location, this.config.saliency_acuity_e2 ?? 8.0);
                gl.uniform1f(this.crowdingDensityThresholdLocation, this.config.crowding_density_threshold ?? 0.3);
                gl.uniform1f(this.crowdingDensitySteepnessLocation, this.config.crowding_density_steepness ?? 20.0);

                if (Math.random() < 0.01) {
                    // console.log(`[WebGL] Render Mode: ${ mongrelMode }, Res: ${ width }x${ height }, Mouse: ${ mouseX },${ mouseY } `);
                }

                // Log first drawArrays call
                if (!this.drawCallCount) {
                    this.drawCallCount = 0;
                }
                this.drawCallCount++;
                if (this.drawCallCount === 10) {
                    const { ipcRenderer: ipc3 } = require('electron');
                    ipc3.send('log:renderer', `[WebGLRenderer] drawArrays called(10th call), canvas = ${this.canvas.width}x${this.canvas.height} `);
                    // Check for WebGL errors
                    const error = gl.getError();
                    if (error !== gl.NO_ERROR) {
                        ipc3.send('log:renderer', `[WebGLRenderer] WebGL Error: ${error} `);
                    }
                }

                gl.drawArrays(gl.TRIANGLES, 0, 6);
            }
        }

        if (typeof module !== 'undefined' && module.exports) {
            module.exports = WebGLRenderer;
        }
        // Always expose to window for script tag loading
        window.WebGLRenderer = WebGLRenderer;
    } catch (err) {
        const { ipcRenderer } = require('electron');
        ipcRenderer.send('log:renderer', `[WebGLRenderer] CRITICAL ERROR: ${err.message} `);
        if (err.stack) ipcRenderer.send('log:renderer', err.stack);
    }
})();
