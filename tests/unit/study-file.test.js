'use strict';

const fs = require('fs');
const path = require('path');
const { parseStudyDeepLink, MAX_RAW_LINK_LENGTH } = require('../../shared/study-deep-link');
const {
    validateStudyFile,
    parseStudyFile,
    buildSessionLink,
    linkForParticipant
} = require('../../shared/study-file');
const { run, schema, PARSER_OPTIONS, VISUAL_MEMORY_LIMITS } = require('../../cli/scrutinizer-study');
const { buildModeratorPacket } = require('../../cli/lib/study-packet');

const OPTIONS = { radiusOptions: [20, 45, 70, 90], modeIds: [0, 12, 20] };
const EXAMPLE_PATH = path.join(__dirname, '../../cli/examples/example-study.json');

function study(overrides = {}) {
    return {
        study_file: 1,
        session_id: 'nav-study',
        defaults: { mode: 12, fovea_radius_px: 45 },
        tasks: [
            { url: 'https://example.com/account?tab=billing#card', task_id: 'find-billing', instructions: 'Change the billing address.' },
            { url: 'https://example.com/', task_id: 'find-export', fovea_radius_px: 90, comfort_mode: true }
        ],
        ...overrides
    };
}

function codes(result) {
    return result.errors.map((e) => `${e.path}:${e.code}`);
}

describe('study file validation', () => {
    it('accepts a study and returns the link the app parser reads back', () => {
        const result = validateStudyFile(study(), OPTIONS);

        expect(result.ok).toBe(true);
        expect(result.linkLength).toBe(result.link.length);

        const parsed = parseStudyDeepLink(result.link, OPTIONS);
        expect(parsed.ok).toBe(true);
        expect(parsed.value.route).toBe('session/start');
        expect(parsed.value.session).toEqual({
            id: 'nav-study',
            participantId: null,
            defaults: { foveaRadiusPx: 45, mode: 12 }
        });
        expect(parsed.value.tasks).toEqual([
            {
                id: 'find-billing',
                instructions: 'Change the billing address.',
                targetUrl: 'https://example.com/account?tab=billing#card',
                origin: 'https://example.com',
                overrides: {}
            },
            {
                id: 'find-export',
                instructions: null,
                targetUrl: 'https://example.com/',
                origin: 'https://example.com',
                overrides: { foveaRadiusPx: 90, comfortMode: true }
            }
        ]);
    });

    it('carries instructions with reserved characters through the link unchanged', () => {
        const instructions = 'Find "A & B" = 100% + tax? Then go #home.\nSecond line; émoji ✓';
        const tasks = study().tasks;
        tasks[0].instructions = instructions;
        const result = validateStudyFile(study({ tasks }), OPTIONS);

        expect(result.ok).toBe(true);
        expect(parseStudyDeepLink(result.link, OPTIONS).value.tasks[0].instructions).toBe(instructions);
    });

    it('keeps moderator-only fields out of the link', () => {
        const tasks = study().tasks;
        tasks[0].success = 'Reaches the SECRET-SUCCESS form';
        tasks[0].notes = 'SECRET-NOTE';
        const result = validateStudyFile(study({ tasks, title: 'SECRET-TITLE', notes: 'SECRET-STUDY-NOTE' }), OPTIONS);

        expect(result.ok).toBe(true);
        expect(result.link).not.toMatch(/SECRET/);
    });

    it('reports unknown fields and wrong types together, with paths', () => {
        const result = validateStudyFile({
            study_file: 1,
            sesion_id: 'typo',
            defaults: { mode: '12', radius: 45 },
            tasks: [{ url: 'https://example.com/', enabled: 'true' }, 'not-a-task']
        }, OPTIONS);

        expect(result.ok).toBe(false);
        expect(codes(result)).toEqual([
            'sesion_id:UNKNOWN_FIELD',
            'defaults.mode:WRONG_TYPE',
            'defaults.radius:UNKNOWN_FIELD',
            'tasks[0].enabled:WRONG_TYPE',
            'tasks[1]:WRONG_TYPE'
        ]);
    });

    it('rejects a number that the link would have accepted as text', () => {
        // "12" and 12 serialize to the same link; only the integer is a valid file.
        const result = validateStudyFile(study({ defaults: { mode: '12' } }), OPTIONS);
        expect(codes(result)).toEqual(['defaults.mode:WRONG_TYPE']);

        const fractional = validateStudyFile(study({ defaults: { fovea_radius_px: 45.5 } }), OPTIONS);
        expect(codes(fractional)).toEqual(['defaults.fovea_radius_px:WRONG_TYPE']);
    });

    it('reports every field with a bad value, using the parser\'s codes', () => {
        const result = validateStudyFile({
            study_file: 1,
            session_id: 'bad id',
            participant_id: 'p 1',
            defaults: { visual_memory_limit: 7 },
            tasks: [
                { url: 'ftp://example.com/', task_id: 'a b' },
                { url: 'https://example.com/', mode: 99, fovea_radius_px: 46 },
                { url: 'https://user:pw@example.com/', instructions: '' },
                { task_id: 'no-url' }
            ]
        }, OPTIONS);

        expect(result.ok).toBe(false);
        expect(codes(result)).toEqual([
            'session_id:INVALID_PARAMETER',
            'participant_id:INVALID_PARAMETER',
            'defaults.visual_memory_limit:INVALID_PARAMETER',
            'tasks[0].url:UNSAFE_TARGET_URL',
            'tasks[0].task_id:INVALID_PARAMETER',
            'tasks[1].fovea_radius_px:INVALID_PARAMETER',
            'tasks[1].mode:INVALID_PARAMETER',
            'tasks[2].url:UNSAFE_TARGET_URL',
            'tasks[2].instructions:INVALID_PARAMETER',
            'tasks[3].url:MISSING_TARGET_URL'
        ]);
    });

    it('requires study_file 1 and 2 to 8 tasks', () => {
        const { study_file: _omitted, ...unversioned } = study();
        expect(codes(validateStudyFile(unversioned, OPTIONS))).toEqual(['study_file:MISSING_FIELD']);
        expect(codes(validateStudyFile(study({ study_file: 2 }), OPTIONS))).toEqual(['study_file:UNSUPPORTED_STUDY_FILE_VERSION']);

        const task = { url: 'https://example.com/' };
        expect(codes(validateStudyFile(study({ tasks: [task] }), OPTIONS))).toEqual(['tasks:TOO_FEW_TASKS']);
        expect(codes(validateStudyFile(study({ tasks: Array(9).fill(task) }), OPTIONS))).toEqual(['tasks:TOO_MANY_TASKS']);
        expect(validateStudyFile(study({ tasks: Array(8).fill(task) }), OPTIONS).ok).toBe(true);

        const { tasks: _tasks, ...taskless } = study();
        expect(codes(validateStudyFile(taskless, OPTIONS))).toEqual(['tasks:MISSING_FIELD']);
    });

    it('rejects a study whose link is too long to deliver', () => {
        const tasks = Array.from({ length: 8 }, (_, i) => ({
            url: `https://example.com/${'p'.repeat(900)}`,
            task_id: `task-${i}`,
            instructions: 'x'.repeat(500)
        }));
        const result = validateStudyFile(study({ tasks }), OPTIONS);

        expect(buildSessionLink(study({ tasks })).length).toBeGreaterThan(MAX_RAW_LINK_LENGTH);
        expect(codes(result)).toEqual([':LINK_TOO_LONG']);
    });

    it('rejects input that is not a JSON object', () => {
        expect(codes(parseStudyFile('{ "study_file": 1,', OPTIONS))).toEqual([':INVALID_JSON']);
        expect(codes(parseStudyFile('[]', OPTIONS))).toEqual([':NOT_AN_OBJECT']);
        expect(codes(parseStudyFile('null', OPTIONS))).toEqual([':NOT_AN_OBJECT']);
    });

    it('builds a link per participant and rejects a bad participant code', () => {
        const valid = validateStudyFile(study(), OPTIONS);
        const built = linkForParticipant(valid.study, 'p04', OPTIONS);

        expect(built.ok).toBe(true);
        expect(parseStudyDeepLink(built.link, OPTIONS).value.session.participantId).toBe('p04');

        const bad = linkForParticipant(valid.study, 'Jane Doe', OPTIONS);
        expect(codes(bad)).toEqual(['participant_id:INVALID_PARAMETER']);
    });
});

describe('scrutinizer-study CLI', () => {
    function harness(files = {}) {
        const out = [];
        const err = [];
        const written = {};
        const io = {
            readFile: (file) => {
                if (!(file in files)) throw new Error(`ENOENT: ${file}`);
                return files[file];
            },
            writeFile: (file, text) => { written[file] = text; },
            stdout: (text) => out.push(text),
            stderr: (text) => err.push(text)
        };
        return { io, written, stdout: () => out.join(''), stderr: () => err.join('') };
    }

    const example = fs.readFileSync(EXAMPLE_PATH, 'utf8');

    it('validates the shipped example against the app\'s real modes and radii', () => {
        const h = harness({ 'study.json': example });

        expect(run(['validate', 'study.json'], h.io)).toBe(0);
        expect(h.stdout()).toMatch(/^study\.json: valid\. 3 tasks, link \d+ of 8192 characters\.\n$/);
    });

    it('reports errors as JSON and exits 1', () => {
        const h = harness({ 'bad.json': JSON.stringify(study({ defaults: { mode: 999 } })) });

        expect(run(['validate', 'bad.json', '--json'], h.io)).toBe(1);
        expect(JSON.parse(h.stdout())).toEqual({
            ok: false,
            file: 'bad.json',
            errors: [{
                code: 'INVALID_PARAMETER',
                path: 'defaults.mode',
                message: 'The requested Scrutinizer mode is not supported.'
            }]
        });
    });

    it('prints one link per participant and nothing else on stdout', () => {
        const h = harness({ 'study.json': example });

        expect(run(['link', 'study.json', '--participant', 'p01', '--participant', 'p02'], h.io)).toBe(0);
        const lines = h.stdout().trimEnd().split('\n');
        expect(lines).toHaveLength(2);
        lines.forEach((link, i) => {
            const parsed = parseStudyDeepLink(link, PARSER_OPTIONS);
            expect(parsed.ok).toBe(true);
            expect(parsed.value.session.participantId).toBe(`p0${i + 1}`);
            expect(parsed.value.tasks).toHaveLength(3);
        });
    });

    it('writes a moderator packet holding the links, wording and moderator-only fields', () => {
        const h = harness({ 'study.json': example });

        expect(run(['link', 'study.json', '--participant', 'p01', '--packet', 'packet.md'], h.io)).toBe(0);
        const packet = h.written['packet.md'];
        expect(packet).toContain(h.stdout().trim());
        expect(packet).toContain('Participant `p01`');
        expect(packet).toContain('### Task 2 of 3: `find-export`');
        expect(packet).toContain('> You want a copy of everything this service has stored about you.');
        expect(packet).toContain('Counts as success: Reaches the data export page.');
        expect(packet).toContain('- Rendering mode: 12, ');
        expect(packet).toContain('- Foveal radius: 90 px');
    });

    it('exits 2 for bad usage and unreadable files, 1 for a bad participant code', () => {
        expect(run([], harness().io)).toBe(2);
        expect(run(['validate'], harness().io)).toBe(2);
        expect(run(['validate', 'missing.json'], harness().io)).toBe(2);
        expect(run(['frobnicate', 'x.json'], harness().io)).toBe(2);
        expect(run(['link', 'study.json', '--participant'], harness({ 'study.json': example }).io)).toBe(2);
        expect(run(['link', 'study.json', '--participant', 'Jane Doe'], harness({ 'study.json': example }).io)).toBe(1);
        expect(run(['--help'], harness().io)).toBe(0);
    });

    it('publishes allowed values that the app parser accepts', () => {
        const s = schema();
        const base = { study_file: 1, tasks: [{ url: 'https://example.com/' }, { url: 'https://example.com/' }] };

        expect(s.allowed.visual_memory_limit).toEqual(VISUAL_MEMORY_LIMITS);
        for (const limit of s.allowed.visual_memory_limit) {
            expect(validateStudyFile({ ...base, defaults: { visual_memory_limit: limit } }, PARSER_OPTIONS).ok).toBe(true);
        }
        for (const radius of s.allowed.fovea_radius_px) {
            expect(validateStudyFile({ ...base, defaults: { fovea_radius_px: radius } }, PARSER_OPTIONS).ok).toBe(true);
        }
        for (const mode of s.allowed.mode) {
            expect(validateStudyFile({ ...base, defaults: { mode: mode.id } }, PARSER_OPTIONS).ok).toBe(true);
        }
        // A limit the schema omits must be one the parser rejects, or the list is stale.
        for (const limit of [1, 2, 3, 15, 30, -2]) {
            expect(validateStudyFile({ ...base, defaults: { visual_memory_limit: limit } }, PARSER_OPTIONS).ok).toBe(false);
        }
    });
});

describe('moderator packet', () => {
    it('folds multi-line text and says when the link carries no participant code', () => {
        const s = study({ title: 'Checkout | findability' });
        s.tasks[0].instructions = 'Line one.\nLine two.';
        const packet = buildModeratorPacket({ study: s, links: [{ participantId: null, link: 'scrutinizer://v1/session/start?x' }] });

        expect(packet).toContain('# Checkout \\| findability');
        expect(packet).toContain('> Line one. Line two.');
        expect(packet).toContain('No participant code in the link');
        expect(packet).toContain('No instructions in the study file for this task.');
    });
});
