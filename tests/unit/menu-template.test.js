/**
 * Unit tests for menu-template.js
 *
 * Targets a specific regression: the Visual Memory radio group used to
 * hardcode `checked: true` on "Off", so the menu display lied about the
 * actual saved/active setting. v2.7.2 fixed the runtime bug; this test
 * pins the menu-sync fix so it cannot silently regress again.
 */

'use strict';

jest.mock('electron', () => ({
    app: { getVersion: () => 'test', quit: jest.fn() },
    shell: { openExternal: jest.fn() },
    BrowserWindow: { getAllWindows: () => [], getFocusedWindow: () => null }
}), { virtual: true });

const path = require('path');
const { buildMenuTemplate } = require(path.resolve(__dirname, '../../menu-template.js'));

function findSubmenu(template, label) {
    for (const item of template) {
        if (item.label === label) return item.submenu;
        if (item.submenu) {
            const found = findSubmenu(item.submenu, label);
            if (found) return found;
        }
    }
    return null;
}

function buildVisualMemoryRadios(currentVisualMemory) {
    const noop = () => {};
    const template = buildMenuTemplate(
        noop, noop,
        180, 10, false, 0, 0, 0, false, false, 256, 512,
        currentVisualMemory
    );
    const submenu = findSubmenu(template, 'Visual Memory');
    expect(submenu).not.toBeNull();
    return submenu.filter(i => i.type === 'radio');
}

describe('buildMenuTemplate — Visual Memory radio sync', () => {
    it('checks "Off" when currentVisualMemory is 0', () => {
        const radios = buildVisualMemoryRadios(0);
        const off = radios.find(r => r.label.startsWith('Off'));
        expect(off.checked).toBe(true);
        expect(radios.filter(r => r.checked).length).toBe(1);
    });

    it('checks "Limited (5 fixations)" when currentVisualMemory is 5', () => {
        const radios = buildVisualMemoryRadios(5);
        const limited = radios.find(r => r.label.includes('Limited'));
        expect(limited.checked).toBe(true);
        expect(radios.filter(r => r.checked).length).toBe(1);
    });

    it('checks "Extended (10 fixations)" when currentVisualMemory is 10', () => {
        const radios = buildVisualMemoryRadios(10);
        const extended = radios.find(r => r.label.includes('Extended'));
        expect(extended.checked).toBe(true);
        expect(radios.filter(r => r.checked).length).toBe(1);
    });

    it('checks "Infinite" when currentVisualMemory is -1', () => {
        const radios = buildVisualMemoryRadios(-1);
        const infinite = radios.find(r => r.label === 'Infinite');
        expect(infinite.checked).toBe(true);
        expect(radios.filter(r => r.checked).length).toBe(1);
    });

    it('checks "Inhibition of Return" when currentVisualMemory is 20', () => {
        const radios = buildVisualMemoryRadios(20);
        const inhibition = radios.find(r => r.label.includes('Inhibition'));
        expect(inhibition.checked).toBe(true);
        expect(radios.filter(r => r.checked).length).toBe(1);
    });

    it('defaults to "Off" when currentVisualMemory is omitted', () => {
        const noop = () => {};
        const template = buildMenuTemplate(noop, noop);
        const submenu = findSubmenu(template, 'Visual Memory');
        const radios = submenu.filter(i => i.type === 'radio');
        const off = radios.find(r => r.label.startsWith('Off'));
        expect(off.checked).toBe(true);
    });

    it('regression: never hardcodes Off as checked when a non-zero value is active', () => {
        // This is the exact failure mode of the original bug. With the old
        // hardcoded `checked: true` on Off, the Off radio would read checked
        // even when currentVisualMemory was 20 (Inhibition of Return).
        const radios = buildVisualMemoryRadios(20);
        const off = radios.find(r => r.label.startsWith('Off'));
        expect(off.checked).toBe(false);
    });
});

describe('buildMenuTemplate — Study mode lock', () => {
    it('disables navigation and simulation menus while a task is active', () => {
        const noop = () => {};
        const template = buildMenuTemplate(
            noop, noop,
            45, 10, false, 12, 0, 0, false, false, 256, 512, 5,
            true
        );

        const file = template.find((item) => item.label === 'File');
        const view = template.find((item) => item.label === 'View');
        const go = template.find((item) => item.label === 'Go');
        const simulation = template.find((item) => item.label === 'Simulation');

        expect(file.submenu.find((item) => item.label === 'New Window').enabled).toBe(false);
        expect(file.submenu.find((item) => item.label === 'Open URL...').enabled).toBe(false);
        expect(view.enabled).toBe(false);
        expect(go.enabled).toBe(false);
        expect(simulation.enabled).toBe(false);
    });

    // Spec (usability-study-deep-links.md:229): the researcher escape path is
    // Done plus an application-menu Exit Study Mode command.
    it('offers Exit Study Mode while a task is active', () => {
        const noop = () => {};
        const template = buildMenuTemplate(
            noop, noop,
            45, 10, false, 12, 0, 0, false, false, 256, 512, 5,
            true
        );
        const file = template.find((item) => item.label === 'File');
        const exit = file.submenu.find((item) => item.label === 'Exit Study Mode');
        expect(exit).toBeDefined();
        expect(exit.visible).toBe(true);
        expect(exit.enabled).toBe(true);
    });

    it('hides Exit Study Mode outside study mode', () => {
        const noop = () => {};
        const template = buildMenuTemplate(
            noop, noop,
            45, 10, false, 12, 0, 0, false, false, 256, 512, 5,
            false
        );
        const file = template.find((item) => item.label === 'File');
        const exit = file.submenu.find((item) => item.label === 'Exit Study Mode');
        expect(exit.visible).toBe(false);
        expect(exit.enabled).toBe(false);
    });
});

describe('buildMenuTemplate — Go → Back / Forward', () => {
    it('navigates through the action main passes in', () => {
        const calls = [];
        const noop = () => {};
        const { BrowserWindow } = require('electron');
        const win = {};
        const original = BrowserWindow.getFocusedWindow;
        BrowserWindow.getFocusedWindow = () => win;
        try {
            const template = buildMenuTemplate(noop, noop, 45, 10, false, 0, 0, 0, false, false, 256, 512, 0, false,
                { navigateHistory: (w, direction) => calls.push([w, direction]) });
            const go = findSubmenu(template, 'Go');
            go.find(i => i.label === 'Back').click();
            go.find(i => i.label === 'Forward').click();
        } finally {
            BrowserWindow.getFocusedWindow = original;
        }
        expect(calls).toEqual([[win, 'back'], [win, 'forward']]);
    });
});

describe('buildMenuTemplate — Chromatic Pooling check mark follows the mode', () => {
    const { chromaticPoolingForMode } = require(path.resolve(__dirname, '../../menu-template.js'));

    function chromaticItem(modeId, actions = {}) {
        const noop = () => {};
        const template = buildMenuTemplate(
            noop, noop,
            180, 10, false, modeId, 0, 0, false, false, 256, 512, 0, false, actions
        );
        let found = null;
        (function walk(items) {
            for (const item of items) {
                if (item.label === 'Chromatic Pooling (RG/YV)') found = item;
                if (item.submenu) walk(item.submenu);
            }
        })(template);
        expect(found).not.toBeNull();
        return found;
    }

    it('is checked for a mode with chromatic_pooling: true (12, FOVI)', () => {
        expect(chromaticPoolingForMode(12)).toBe(true);
        expect(chromaticItem(12).checked).toBe(true);
    });

    it('is unchecked for a mode that leaves chromatic_pooling unset (2)', () => {
        expect(chromaticPoolingForMode(2)).toBe(false);
        expect(chromaticItem(2).checked).toBe(false);
    });

    it('shows a manual override instead of the mode value', () => {
        expect(chromaticItem(12, { chromaticPoolingOverride: false }).checked).toBe(false);
        expect(chromaticItem(2, { chromaticPoolingOverride: true }).checked).toBe(true);
    });

    it('treats a null override as "follow the mode"', () => {
        expect(chromaticItem(2, { chromaticPoolingOverride: null }).checked).toBe(false);
    });

    it('agrees with modes.json for every registered mode', () => {
        const modes = require(path.resolve(__dirname, '../../shared/modes.json')).modes;
        for (const m of Object.values(modes)) {
            expect(chromaticItem(m.id).checked).toBe(m.pipeline?.chromatic_pooling ?? false);
        }
    });
});
