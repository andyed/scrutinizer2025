'use strict';

/*
 * Keeps docs/study-file-reference.md true to the code it documents. An agent
 * writes study files from that page alone, so a mode id, radius or error code
 * that drifts out of it produces files that fail for no visible reason.
 */

const fs = require('fs');
const path = require('path');
const { run, schema } = require('../../cli/scrutinizer-study');

const ROOT = path.join(__dirname, '..', '..');
const read = (relative) => fs.readFileSync(path.join(ROOT, relative), 'utf8');
const DOC = read('docs/study-file-reference.md');

// Every code the validator or the app's parser can return, read from source.
function codesIn(relative, call) {
    const pattern = new RegExp(`${call}\\('([A-Z_]+)'`, 'g');
    return [...read(relative).matchAll(pattern)].map((match) => match[1]);
}

describe('study file reference doc', () => {
    const examples = [...DOC.matchAll(/<!-- example: (\S+) -->\n```json\n([\s\S]*?)\n```/g)]
        .map((match) => ({ file: match[1], text: match[2] }));

    test('has three worked studies', () => {
        expect(examples).toHaveLength(3);
    });

    test.each(examples.map((example) => [example.file, example]))('%s matches the doc and validates', (file, example) => {
        expect(JSON.parse(example.text)).toEqual(JSON.parse(read(file)));
        const output = [];
        const io = { readFile: (name) => read(name), writeFile: () => {}, stdout: (text) => output.push(text), stderr: (text) => output.push(text) };
        expect(run(['validate', file], io)).toBe(0);
    });

    test('lists every error code', () => {
        const codes = new Set([
            ...codesIn('shared/study-file.js', 'error'),
            ...codesIn('shared/study-deep-link.js', 'failure')
        ]);
        expect(codes.size).toBeGreaterThanOrEqual(20);
        for (const code of codes) expect(DOC).toContain(`\`${code}\``);
    });

    test('lists every mode with its id and label', () => {
        const rows = [...DOC.matchAll(/^\| (\d+) \| (.+?) \| (\w+) \|$/gm)]
            .map((match) => ({ id: Number(match[1]), label: match[2], category: match[3] }));
        expect(rows).toEqual(schema().allowed.mode);
    });

    test('lists the allowed radii and Visual Memory values', () => {
        const allowed = schema().allowed;
        const listed = (values) => values.map((value) => `\`${value}\``).join(', ');
        expect(DOC).toContain(listed(allowed.fovea_radius_px));
        expect(DOC).toContain(listed(allowed.visual_memory_limit));
    });

    test('documents every field', () => {
        const fields = schema();
        for (const name of [...Object.keys(fields.study_fields), ...Object.keys(fields.task_fields)]) {
            expect(DOC).toContain(`\`${name}\``);
        }
    });
});
