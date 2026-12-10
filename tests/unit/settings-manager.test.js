/**
 * Settings load and one-time migrations.
 *
 * The migrations rewrite the stored foveal radius, so each must run once per
 * settings file and never on a fresh install.
 */
const fs = require('fs');
const os = require('os');
const path = require('path');

let dir;
jest.mock('electron', () => ({ app: { getPath: () => global.__settingsDir } }), { virtual: true });

function load() {
    jest.resetModules();
    const manager = require('../../settings-manager');
    manager.init();
    return manager;
}
const file = () => path.join(dir, 'settings.json');
const stored = () => JSON.parse(fs.readFileSync(file(), 'utf8'));

beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'scrutinizer-settings-'));
    global.__settingsDir = dir;
});
afterEach(() => fs.rmSync(dir, { recursive: true, force: true }));

describe('settings migrations', () => {
    test('a fresh install keeps the default radius across launches', () => {
        const first = load();
        expect(first.get('radius')).toBe(45);
        first.set('intensity', 0.8); // first write creates the file
        expect(load().get('radius')).toBe(45);
        expect(load().get('radius')).toBe(45);
    });

    test('a file from before the fovea_deg change is halved once', () => {
        fs.writeFileSync(file(), JSON.stringify({ radius: 90 }));
        expect(load().get('radius')).toBe(45);
        expect(stored()._foveaDegMigrated).toBe(true);
        expect(load().get('radius')).toBe(45);
    });

    test('an old oversized radius is reset, then halved, once', () => {
        fs.writeFileSync(file(), JSON.stringify({ radius: 300 }));
        expect(load().get('radius')).toBe(23); // 300 -> 45 -> 23, as before this change
        expect(load().get('radius')).toBe(23);
    });

    test('a large radius chosen after migration survives a restart', () => {
        const manager = load();
        manager.set('radius', 450);
        expect(load().get('radius')).toBe(450);
        expect(load().get('radius')).toBe(450);
    });
});
