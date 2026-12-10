/**
 * Every channel the main process sends to a renderer has a listener in a
 * renderer file the app loads.
 *
 * A send with no listener fails silently: the menu item does nothing, or a
 * capture is stamped with an override that never applied (TEST_RADIUS was sent
 * on a channel the HUD did not listen on).
 */
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..', '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');

// renderer/app.js belongs to the pre-HUD single-window UI; nothing loads it.
const UNLOADED = new Set(['app.js']);

function sentChannels() {
    const sent = new Map();
    for (const file of ['main.js', 'menu-template.js']) {
        const source = read(file);
        const pattern = /(?:sendToOverlays|webContents\.send)\(\s*'([^']+)'/g;
        for (const match of source.matchAll(pattern)) {
            if (!sent.has(match[1])) sent.set(match[1], file);
        }
    }
    return sent;
}

function heardChannels() {
    const heard = new Set();
    const dir = path.join(root, 'renderer');
    for (const file of fs.readdirSync(dir)) {
        if (!/\.(js|html)$/.test(file) || UNLOADED.has(file)) continue;
        for (const match of fs.readFileSync(path.join(dir, file), 'utf8').matchAll(/ipcRenderer\.on\(\s*'([^']+)'/g)) heard.add(match[1]);
    }
    return heard;
}

describe('main → renderer channels', () => {
    it('finds the channels it is meant to check', () => {
        expect(sentChannels().size).toBeGreaterThan(40);
        expect(heardChannels().has('menu:set-radius')).toBe(true);
    });

    it('every sent channel has a listener', () => {
        const heard = heardChannels();
        const unheard = [...sentChannels()].filter(([channel]) => !heard.has(channel)).map(([channel, file]) => `${channel} (${file})`);
        expect(unheard).toEqual([]);
    });
});
