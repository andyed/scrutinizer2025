/**
 * updateConfigFromMode() rebuilds the renderer config every frame. Runtime
 * toggles must survive it, and every mode must yield finite uniform values.
 */
'use strict';

jest.mock('electron', () => ({ ipcRenderer: { send: () => {}, on: () => {} } }), { virtual: true });

const path = require('path');
global.window = global.window || {};
const WebGLRenderer = require(path.resolve(__dirname, '../../renderer/webgl-renderer.js'));
const modes = require(path.resolve(__dirname, '../../shared/modes.json'));

// The method only reads and writes `this.config` and the override flags, so a
// bare object stands in for a renderer with a GL context.
const rebuild = (state, modeId) => { WebGLRenderer.prototype.updateConfigFromMode.call(state, modeId); return state.config; };
const modeIds = Object.values(modes.modes).map(m => m.id);

describe('updateConfigFromMode', () => {
    it('exports the class without a GL context', () => {
        expect(typeof WebGLRenderer.prototype.updateConfigFromMode).toBe('function');
        expect(modeIds.length).toBeGreaterThan(10);
    });

    it('keeps Foveal Passthrough as the user set it', () => {
        expect(rebuild({ config: { fovea_protect: true } }, 12).fovea_protect).toBe(true);
        expect(rebuild({ config: { fovea_protect: false } }, 12).fovea_protect).toBe(false);
        // First frame: nothing set yet, so the menu's default (on) applies.
        expect(rebuild({ config: {} }, 12).fovea_protect).toBe(true);
    });

    it('keeps the Comfort Mode radius across the rebuild', () => {
        const state = { config: { comfort_radius: 0.05 } };
        expect(rebuild(state, 0).comfort_radius).toBe(0.05);
        expect(rebuild(state, 0).comfort_radius).toBe(0.05);
        expect(rebuild({ config: { comfort_radius: NaN } }, 0).comfort_radius).toBe(0);
    });

    it.each(modeIds)('mode %i has finite chromatic and crowding values', (id) => {
        const config = rebuild({ config: {} }, id);
        for (const key of ['rg_decay', 'rg_freq_decay', 'yv_decay', 'yv_freq_decay', 'supra_exponent', 'ecc_scaling', 'crowding_density_threshold', 'crowding_density_steepness']) {
            expect(Number.isFinite(config[key])).toBe(true);
        }
    });
});
