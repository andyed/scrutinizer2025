const { app } = require('electron');
const path = require('path');
const fs = require('fs');

class SettingsManager {
    constructor() {
        this.settings = null;
        this.settingsFile = null;
        this.defaults = {
            radius: 45,  // ~1° foveal radius (2° diameter) on MBP Retina @ 20" (see docs/foveal-calibration-logic.md §7)
            blur: 10,
            intensity: 0.6,
            enabled: true, // Default to enabled
            comfortMode: false, // Comfort mode: +1° clear zone (microsaccade envelope)
            showWelcomePopup: true, // Default to showing popup
            startPage: 'https://github.com/andyed/scrutinizer2025?tab=readme-ov-file#what-is-scrutinizer',
            windowBounds: { width: 1200, height: 900 },
            // Migration flags. A fresh install starts on the current defaults, so it
            // has nothing to migrate; without these, its first saved file looked like
            // an old one and the next launch halved the radius.
            _radiusClampMigrated: true,
            _foveaDegMigrated: true
        };
    }

    init() {
        this.userDataPath = app.getPath('userData');
        this.settingsFile = path.join(this.userDataPath, 'settings.json');
        this.settings = this.load();
    }

    load() {
        try {
            if (fs.existsSync(this.settingsFile)) {
                const data = fs.readFileSync(this.settingsFile, 'utf8');
                const userSettings = JSON.parse(data);
                // Merge defaults to ensure all keys exist
                const mergedSettings = { ...this.defaults, ...userSettings };

                // Both migrations read their flag from the file, not from the merged
                // settings: the defaults carry the flags so that a fresh install saves
                // them, and merging would make every old file look migrated.
                let migrated = false;

                // Migration v1 (once): the old default radii (180, 300, 450) were too
                // large — 180px maps to ~4° on MBP Retina, compressing eccentricity and
                // under-attenuating all peripheral models. Run once only: the menu still
                // offers 300 and 450 as deliberate choices, and they must survive a restart.
                if (!userSettings._radiusClampMigrated) {
                    if (mergedSettings.radius > 200) {
                        mergedSettings.radius = 45;
                    }
                    mergedSettings._radiusClampMigrated = true;
                    migrated = true;
                }

                // Migration v2 (once): fovea_deg 2.0→1.0 — halve stored radius to preserve ppd.
                // Old default 90px assumed fovea_deg=2.0 (2° radius). Correct anatomy is
                // 1° radius (2° diameter). Halving radius keeps ppd = radius/fovea_deg = 45.
                if (!userSettings._foveaDegMigrated) {
                    mergedSettings.radius = Math.round(mergedSettings.radius / 2);
                    mergedSettings._foveaDegMigrated = true;
                    migrated = true;
                }

                if (migrated) {
                    this.settings = mergedSettings;
                    this.save();
                }

                return mergedSettings;
            }
        } catch (error) {
            console.error('Failed to load settings:', error);
        }
        return { ...this.defaults };
    }

    save() {
        try {
            fs.writeFileSync(this.settingsFile, JSON.stringify(this.settings, null, 2));
        } catch (error) {
            console.error('Failed to save settings:', error);
        }
    }

    get(key) {
        return this.settings[key];
    }

    set(key, value) {
        this.settings[key] = value;
        this.save();
    }

    getAll() {
        return { ...this.settings };
    }
}

module.exports = new SettingsManager();
