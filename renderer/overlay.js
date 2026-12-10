/**
 * Overlay view - handles toolbar UI + canvas rendering
 */

(() => {
    const { ipcRenderer } = require('electron');
    const CONFIG = require('./config');
    const {
        normalizeScrollPosition,
        isFrameAtScrollPosition
    } = require('../shared/scroll-freshness');
    const { FrameScrollRegistrar, PaneScrollRegistrar, scrollZoom } = require('../shared/scroll-registration');

    const SCROLL_IDLE_MS = 90;

    let scrutinizer;
    let captureInterval = null;
    let fovealEnabled = false;
    let studyModeActive = false;

    // Helper to forward logs to main process terminal
    const log = (msg) => {
        console.log(msg);
        ipcRenderer.send('log:renderer', msg);
    };

    document.addEventListener('DOMContentLoaded', () => {
        log('[Overlay] Initializing (no toolbar - menu only)');

        // Initialize Scrutinizer for canvas rendering
        // Scrutinizer should be available on window now
        if (typeof Scrutinizer === 'undefined') {
            log('[Overlay] Error: Scrutinizer class not found!');
            return;
        }

        scrutinizer = new Scrutinizer(CONFIG);
        window._scrutinizer = scrutinizer; // Expose for test harness queries

        // REMOVED local mouse listener to prevent conflict with IPC stream
        // document.addEventListener('mousemove', (e) => {
        //     if (scrutinizer) {
        //         scrutinizer.handleMouseMove(e);
        //     }
        // });

        // Also listen for mouse position from content view
        ipcRenderer.on('browser:mousemove', (event, screenX, screenY, zoom = 1.0) => {
            // Update foveal center when mouse moves in browser below
            if (scrutinizer) {
                // Convert Screen Coordinates -> Local HUD Coordinates
                // This bypasses any zoom/DPI scaling confusion in the source webview
                const localX = screenX - window.screenX;
                const localY = screenY - window.screenY; // HUD is frameless, so this is content area

                if (Math.random() < 0.001) { // 0.1% sample rate (reduced from 5%)
                    log(`[Overlay] Mouse Sync: Screen(${screenX}, ${screenY}) - Win(${window.screenX}, ${window.screenY}) = Local(${localX}, ${localY}). HUD: ${window.innerWidth}x${window.innerHeight}, DPR=${window.devicePixelRatio}`);
                }

                const syntheticEvent = { clientX: localX, clientY: localY, zoom: zoom };
                scrutinizer.handleMouseMove(syntheticEvent);

                // Check if cursor is over the ComplexityHUD for interactivity toggle
                if (scrutinizer.complexityHud) {
                    scrutinizer.complexityHud.handleMousePosition(localX, localY);
                }
            }
        });

        // Listen for zoom changes
        ipcRenderer.on('browser:zoom-changed', (event, zoom) => {
            if (scrutinizer) {
                scrutinizer.handleZoomChanged(zoom);
            }
        });

        // Start/stop capture loop
        let isCapturing = false;
        let isWaitingForFrame = false;
        let currentScroll = { x: 0, y: 0 };
        let frameScroll = null;
        // A frame has been drawn since capture started. Navigation clears
        // frameScroll, not this: the last frame stays up until the next page's.
        let frameShown = false;
        let scrollIdle = true;
        let scrollIdleTimer = null;
        let lastFrameSequence = 0;
        const overlayCanvas = document.getElementById('overlay-canvas');
        // Names the page scroll each captured frame shows; the renderer
        // shifts the frame by the live scroll minus that position.
        const frameRegistrar = new FrameScrollRegistrar();
        // The same for the page's inner scroller (overflow:auto pane), whose
        // region shifts by its own scroll.
        const paneRegistrar = new PaneScrollRegistrar();

        // Hide the canvas only until the first frame after capture starts.
        // While the page scrolls, the renderer keeps the last frame registered
        // with the live scroll (scrutinizer.setLiveScroll), and across a
        // navigation it keeps the old page's frame until the new page's
        // arrives; hiding it would expose the unfoveated page underneath the
        // transparent HUD. scrollFreshness stays as a diagnostic ('waiting'
        // until this document's first frame, 'stale' while a scroll is ahead
        // of the newest frame).
        const updateScrollFreshness = () => {
            if (!overlayCanvas || !isCapturing) return;
            const hasFrame = frameScroll !== null;
            const fresh = hasFrame && scrollIdle &&
                isFrameAtScrollPosition(frameScroll, currentScroll);
            overlayCanvas.style.visibility = frameShown ? 'visible' : 'hidden';
            overlayCanvas.dataset.scrollFreshness = !hasFrame ? 'waiting' : (fresh ? 'fresh' : 'stale');
        };

        const handleBrowserScroll = (position) => {
            currentScroll = { ...normalizeScrollPosition(position), zoom: scrollZoom(position) };
            // The first frame of a scroll was labelled before main heard of it.
            frameRegistrar.reviseForScroll(currentScroll);
            if (scrutinizer) scrutinizer.setLiveScroll(currentScroll);
            scrollIdle = false;
            updateScrollFreshness();
            if (scrollIdleTimer) clearTimeout(scrollIdleTimer);
            scrollIdleTimer = setTimeout(() => {
                scrollIdleTimer = null;
                scrollIdle = true;
                updateScrollFreshness();
            }, SCROLL_IDLE_MS);
        };

        const requestNextFrame = () => {
            if (!isCapturing) return;
            if (isWaitingForFrame) return; // Backpressure control

            isWaitingForFrame = true;
            // log('[Overlay] Sending hud:capture:request');
            ipcRenderer.send('hud:capture:request');
        };

        const startCapturing = () => {
            if (isCapturing) return;
            log('[Overlay] Starting capture loop (self-clocking)');
            isCapturing = true;
            isWaitingForFrame = false;
            frameScroll = null;
            frameShown = false;
            frameRegistrar.reset();
            paneRegistrar.reset();
            if (overlayCanvas) {
                overlayCanvas.style.visibility = 'hidden';
                overlayCanvas.dataset.scrollFreshness = 'waiting';
            }
            requestNextFrame();
        };

        const stopCapturing = () => {
            if (!isCapturing) return;
            log('[Overlay] Stopping capture loop');
            isCapturing = false;
            isWaitingForFrame = false;
            if (scrollIdleTimer) clearTimeout(scrollIdleTimer);
            scrollIdleTimer = null;
            scrollIdle = true;
            frameScroll = null;
            frameRegistrar.reset();
            paneRegistrar.reset();
            if (overlayCanvas) {
                overlayCanvas.style.visibility = 'visible';
                overlayCanvas.dataset.scrollFreshness = 'inactive';
            }
        };

        ipcRenderer.on('browser:inner-scroll', (event, pane) => {
            // The pane's scroll-onset frame was labelled before main heard of it.
            if (pane) paneRegistrar.reviseForScroll(pane);
            if (scrutinizer) scrutinizer.setLivePane(pane || null);
        });

        ipcRenderer.on('browser:scroll', (event, position) => {
            handleBrowserScroll(position);
        });

        // Listen for frame data from main process
        ipcRenderer.on('hud:frame-captured', (event, data) => {
            // Mark as ready for next frame
            isWaitingForFrame = false;

            const frameSequence = Number.isFinite(data.frameSequence)
                ? data.frameSequence : lastFrameSequence + 1;
            if (frameSequence <= lastFrameSequence) {
                if (isCapturing) requestAnimationFrame(requestNextFrame);
                return;
            }
            lastFrameSequence = frameSequence;
            const buffer = data.width > 0 && data.height > 0 ? new Uint8Array(data.buffer) : null;
            const zoom = scrollZoom({ zoom: data.scrollZoom });
            const registered = frameRegistrar.register({
                buffer,
                width: data.width,
                height: data.height,
                viewWidth: data.viewWidth || window.innerWidth,
                stamp: { ...normalizeScrollPosition(data), zoom },
                stampBefore: {
                    ...normalizeScrollPosition({ x: data.scrollBeforeX, y: data.scrollBeforeY }),
                    zoom
                }
            });

            // The pane's scroll registers over the pane's rows; while the window
            // itself scrolls, the pane's stamp stands.
            registered.pane = paneRegistrar.register({
                buffer,
                width: data.width,
                height: data.height,
                viewWidth: data.viewWidth || window.innerWidth,
                pane: data.pane,
                paneBefore: data.paneBefore
            }, frameRegistrar.moving);

            if (Math.random() < 0.05) {
                log(`[Overlay] Received frame: ${data.width}x${data.height}`);
            }

            // A frame whose scroll (window or pane) could not be registered
            // mid-scroll would be drawn a scroll step off. Keep the registered
            // frame up instead (the live offsets keep it on the page) and use
            // the next capture.
            if (registered.trusted && (!registered.pane || registered.pane.trusted)) {
                frameScroll = registered;
                frameShown = true;
                if (scrutinizer && buffer) {
                    scrutinizer.processFrame(buffer, data.width, data.height, frameScroll);
                }
            }
            updateScrollFreshness();

            // Request next frame if still capturing
            if (isCapturing) {
                // Use requestAnimationFrame to sync with display refresh
                // and prevent tight loops if capture is instant
                requestAnimationFrame(requestNextFrame);
            }
        });

        // Keyboard shortcuts coming from content view (preload forwards as webview:keydown)
        ipcRenderer.on('webview:keydown', (event, keyEvent) => {
            if (!keyEvent || !keyEvent.code) return;

            // ESC is handled in main.js to toggle HUD window visibility
            // Arrow keys to adjust radius (when enabled)
            if (fovealEnabled && !studyModeActive) {
                if (keyEvent.code === 'ArrowRight') {
                    if (scrutinizer) {
                        scrutinizer.updateFovealRadius(10, true);
                        ipcRenderer.send('settings:radius-changed', scrutinizer.config.fovealRadius);
                    }
                } else if (keyEvent.code === 'ArrowLeft') {
                    if (scrutinizer) {
                        scrutinizer.updateFovealRadius(-10, true);
                        ipcRenderer.send('settings:radius-changed', scrutinizer.config.fovealRadius);
                    }
                }
            }
        });

        // Toggle foveal effect (called from menu)
        const toggleFoveal = (forceState = null, { notifySettings = true } = {}) => {
            if (forceState !== null) {
                fovealEnabled = forceState;
            } else {
                fovealEnabled = !fovealEnabled;
            }

            if (notifySettings) {
                ipcRenderer.send('settings:enabled-changed', fovealEnabled);
            }

            if (fovealEnabled) {
                scrutinizer.enable();
                startCapturing();
            } else {
                scrutinizer.disable();
                stopCapturing();
            }
        };

        // A new document in the main frame (not a subframe load or pushState):
        // the old page's scroll registration no longer applies. Its last frame
        // stays up, drawn as captured, until the new page's first frame.
        ipcRenderer.on('browser:new-document', () => {
            log('[Overlay] New document');
            frameScroll = null;
            frameRegistrar.reset();
            paneRegistrar.reset();
            if (scrutinizer) scrutinizer.resetScrollRegistration();
            updateScrollFreshness();
        });

        ipcRenderer.on('browser:did-finish-load', () => {
            log('[Overlay] Page loading finished');
        });

        ipcRenderer.on('browser:did-navigate', (event, url) => {
            log(`[Overlay] Browser navigated to: ${url}`);
        });

        // Listen for init state from main process
        ipcRenderer.on('settings:init-state', (event, state) => {
            log(`[Overlay] Received init-state: ${JSON.stringify(state)}`);
            studyModeActive = state.studyActive === true;
            if (state.enabled !== undefined) toggleFoveal(state.enabled, { notifySettings: false });
            if (state.radius !== undefined) {
                scrutinizer.updateFovealRadius(state.radius, false);
            }
            if (state.visualMemory !== undefined) {
                log(`[Overlay] Initializing visual memory: ${state.visualMemory}`);
                if (scrutinizer) scrutinizer.setVisualMemoryLimit(state.visualMemory);
            }
            if (state.intensity !== undefined) {
                if (scrutinizer) scrutinizer.updateIntensity(state.intensity);
            }
            if (state.enableSaliencyModulation !== undefined) {
                if (scrutinizer) scrutinizer.toggleSaliencyModulation(state.enableSaliencyModulation);
            }
            if (state.comfortMode !== undefined) {
                if (scrutinizer) scrutinizer.toggleComfortMode(state.comfortMode, { notifySettings: false });
            }
            if (state.aestheticMode !== undefined) {
                if (scrutinizer) scrutinizer.setAestheticMode(state.aestheticMode);
            }
        });

        ipcRenderer.on('study:apply-runtime-settings', (event, state) => {
            studyModeActive = state.studyActive === true;
            if (state.enabled !== undefined) toggleFoveal(state.enabled, { notifySettings: false });
            if (state.radius !== undefined) scrutinizer.updateFovealRadius(state.radius, false);
            if (state.intensity !== undefined) scrutinizer.updateIntensity(state.intensity);
            if (state.visualMemory !== undefined) scrutinizer.setVisualMemoryLimit(state.visualMemory);
            if (state.comfortMode !== undefined) scrutinizer.toggleComfortMode(state.comfortMode, { notifySettings: false });
            if (state.aestheticMode !== undefined) scrutinizer.setAestheticMode(state.aestheticMode);
        });

        ipcRenderer.on('study:reset-visual-memory', () => {
            if (scrutinizer) scrutinizer.resetVisualMemory();
        });

        // Menu IPC handlers
        ipcRenderer.on('menu:toggle-foveal', () => {
            toggleFoveal();
        });

        ipcRenderer.on('menu:set-radius', (event, radius) => {
            if (scrutinizer) scrutinizer.updateFovealRadius(radius, false);
        });

        // Simulation → Foveal Shape. The render loop reads config.fovealAspectRatio each frame.
        ipcRenderer.on('menu:set-aspect', (event, aspect) => {
            if (scrutinizer && Number.isFinite(aspect) && aspect > 0) scrutinizer.config.fovealAspectRatio = aspect;
        });

        // Listen for global enable/disable from toolbar or other windows
        ipcRenderer.on('settings:enabled-changed', (event, enabled) => {
            if (fovealEnabled !== enabled) {
                toggleFoveal(enabled, { notifySettings: false });
            }
        });

        ipcRenderer.on('menu:set-intensity', (event, intensity) => {
            if (scrutinizer) {
                scrutinizer.updateIntensity(intensity);
                ipcRenderer.send('settings:intensity-changed', intensity);
            }
        });

        ipcRenderer.on('menu:toggle-ca', (event, enabled) => {
            if (scrutinizer) scrutinizer.toggleCA(enabled);
        });

        ipcRenderer.on('menu:set-debug-boundary', (e, mode) => {
            scrutinizer.setDebugBoundaryMode(mode);
        });

        ipcRenderer.on('menu:toggle-structure-map', (e, enabled) => {
            log(`[Overlay] IPC received: menu:toggle-structure-map -> ${enabled}`);
            scrutinizer.toggleStructureMap(enabled);
        });

        ipcRenderer.on('menu:toggle-saliency-map', (e, enabled) => {
            scrutinizer.toggleSaliencyMap(enabled);
        });

        ipcRenderer.on('menu:toggle-saliency-modulation', (e, enabled) => {
            scrutinizer.toggleSaliencyModulation(enabled);
        });

        ipcRenderer.on('menu:set-debug-level', (e, level) => {
            scrutinizer.setDebugLevel(level);
        });

        ipcRenderer.on('menu:toggle-enable-structure-map', (e, enabled) => {
            scrutinizer.toggleEnableStructureMap(enabled);
        });

        ipcRenderer.on('menu:toggle-saliency-map', (e, enabled) => {
            scrutinizer.toggleSaliencyMap(enabled);
        });

        ipcRenderer.on('menu:set-visual-memory', (event, limit) => {
            log(`[Overlay] Setting visual memory limit: ${limit}`);
            if (scrutinizer) scrutinizer.setVisualMemoryLimit(limit);

            // Notify main process to persist setting
            ipcRenderer.send('settings:visual-memory-changed', limit);
        });

        ipcRenderer.on('menu:set-mongrel-mode', (event, mode) => {
            log(`[Overlay] IPC received menu:set-mongrel-mode: ${mode}`);
            if (scrutinizer) scrutinizer.setMongrelMode(mode);
        });

        ipcRenderer.on('menu:toggle-congestion-pooling', (event, enabled) => {
            log(`[Overlay] IPC received menu:toggle-congestion-pooling: ${enabled}`);
            if (scrutinizer) scrutinizer.toggleCongestionPooling(enabled);
        });

        ipcRenderer.on('menu:toggle-chromatic-pooling', (e, enabled) => {
            scrutinizer.toggleChromaticPooling(enabled);
        });

        ipcRenderer.on('menu:toggle-saccadic-blindness', (e, enabled) => {
            scrutinizer.toggleSaccadicBlindness(enabled);
        });

        ipcRenderer.on('menu:toggle-fovea-protect', (e, enabled) => {
            scrutinizer.toggleFoveaProtect(enabled);
        });

        ipcRenderer.on('menu:toggle-reading-span', (e, enabled) => {
            scrutinizer.toggleReadingSpan(enabled);
        });

        ipcRenderer.on('menu:toggle-comfort-mode', (e, enabled) => {
            scrutinizer.toggleComfortMode(enabled);
        });

        ipcRenderer.on('menu:toggle-gaussian-blur-mode', (e, enabled) => {
            scrutinizer.toggleGaussianBlurMode(enabled);
        });

        ipcRenderer.on('menu:set-dog-e2', (e, value) => {
            scrutinizer.setDogE2(value);
        });

        ipcRenderer.on('menu:toggle-dog-oriented', (e, enabled) => {
            scrutinizer.setDogOriented(enabled);
        });

        ipcRenderer.on('menu:set-dog-orient-bias', (e, value) => {
            scrutinizer.setDogOrientBias(value);
        });

        ipcRenderer.on('menu:set-aesthetic-mode', (event, mode) => {
            if (scrutinizer) scrutinizer.setAestheticMode(mode);
        });

        ipcRenderer.on('menu:set-show-congestion', (event, mode) => {
            log(`[Overlay] IPC received menu:set-show-congestion: ${mode}`);
            if (scrutinizer) scrutinizer.setShowCongestion(mode);
        });

        ipcRenderer.on('menu:set-saliency-resolution', (event, maxDim) => {
            log(`[Overlay] IPC received menu:set-saliency-resolution: ${maxDim}`);
            if (scrutinizer) scrutinizer.setSaliencyResolution(maxDim);
        });

        ipcRenderer.on('menu:set-congestion-resolution', (event, maxDim) => {
            log(`[Overlay] IPC received menu:set-congestion-resolution: ${maxDim}`);
            if (scrutinizer) scrutinizer.setCongestionResolution(maxDim);
        });

        // Toggle congestion report (from menu keyboard shortcut)
        ipcRenderer.on('menu:toggle-congestion-report', () => {
            if (scrutinizer) {
                const current = scrutinizer._congestionReportMode || 0;
                const next = current > 0 ? 0 : 1;
                scrutinizer.setShowCongestion(next);
            }
        });

        ipcRenderer.on('hud:reset-visual-memory', () => {
            if (scrutinizer && scrutinizer.visualMemoryLimit !== 0) {
                log('[Overlay] Resetting visual memory due to navigation');
                scrutinizer.resetVisualMemory();
            }
        });

        // ── Scanpath Replay IPC ────────────────────────────────────
        ipcRenderer.on('scanpath:load', (event, data) => {
            log(`[Overlay] Loading scanpath: ${data.scanpathData.fixations.length} fixations`);
            if (scrutinizer) scrutinizer.loadScanpath(data.scanpathData);
        });

        ipcRenderer.on('scanpath:play', (event, data) => {
            if (data && data.speed && scrutinizer) scrutinizer.scanpathSetSpeed(data.speed);
            if (scrutinizer) scrutinizer.scanpathPlay();
        });

        ipcRenderer.on('scanpath:pause', () => {
            if (scrutinizer) scrutinizer.scanpathPause();
        });

        ipcRenderer.on('scanpath:seek', (event, data) => {
            if (scrutinizer && data && data.timeMs !== undefined) scrutinizer.scanpathSeek(data.timeMs);
        });

        ipcRenderer.on('scanpath:step', (event, data) => {
            if (scrutinizer && data && data.n !== undefined) scrutinizer.scanpathStep(data.n);
        });

        ipcRenderer.on('scanpath:reset', () => {
            if (scrutinizer) scrutinizer.scanpathReset();
        });

        log('[Overlay] Ready (menu-only mode)');
    });
})();
