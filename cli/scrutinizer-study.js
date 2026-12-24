#!/usr/bin/env node
/**
 * scrutinizer-study — check a study file and turn it into a Study Link.
 *
 * A study file is JSON: 2 to 8 ordered tasks, optional session defaults, and
 * moderator-only notes. See shared/study-file.js for the format.
 *
 * Usage:
 *   scrutinizer-study validate <study.json> [--json]
 *   scrutinizer-study link <study.json> [--participant <code>]... [--packet <out.md>] [--json]
 *   scrutinizer-study schema [--json]
 *
 * Exit codes: 0 valid, 1 the study file has errors, 2 bad usage or unreadable file.
 */

'use strict';

const fs = require('fs');
const path = require('path');
const { RADIUS_OPTIONS } = require('../shared/constants.json');
const modesRegistry = require('../shared/modes.json');
const { MAX_RAW_LINK_LENGTH, MIN_SESSION_TASKS, MAX_SESSION_TASKS } = require('../shared/study-deep-link');
const {
    STUDY_FILE_VERSION,
    TASK_LINK_FIELDS,
    TASK_PACKET_FIELDS,
    STUDY_PACKET_FIELDS,
    OVERRIDE_FIELDS,
    parseStudyFile,
    linkForParticipant
} = require('../shared/study-file');
const { buildModeratorPacket } = require('./lib/study-packet');

const EXIT_OK = 0;
const EXIT_INVALID = 1;
const EXIT_USAGE = 2;

// Not exported by the parser; mirrors VISUAL_MEMORY_LIMITS there. The schema
// test fails if the parser stops accepting any of these.
const VISUAL_MEMORY_LIMITS = [0, 5, 10, -1, 20];

const MODES = Object.values(modesRegistry.modes)
    .map((mode) => ({ id: mode.id, label: mode.label, category: mode.category }))
    .sort((a, b) => a.id - b.id);

// The same allowed values main.js passes to the parser, so this CLI and the
// installed app of the same version accept the same files.
const PARSER_OPTIONS = {
    radiusOptions: RADIUS_OPTIONS,
    modeIds: MODES.map((mode) => mode.id)
};

const USAGE = `Usage:
  scrutinizer-study validate <study.json> [--json]
  scrutinizer-study link <study.json> [--participant <code>]... [--packet <out.md>] [--json]
  scrutinizer-study schema [--json]

validate  Check a study file. Prints each error with the field it is in.
link      Print the Study Link. With --participant, one link per code.
          --packet writes a printable moderator sheet (Markdown).
schema    Print the fields a study file accepts and their allowed values.

Exit codes: 0 valid, 1 the study file has errors, 2 bad usage or unreadable file.
`;

class UsageError extends Error {}

function parseArgs(argv) {
    const args = { command: argv[0] || null, file: null, json: false, participants: [], packet: null, help: false };
    const rest = argv.slice(1);
    for (let i = 0; i < rest.length; i++) {
        const arg = rest[i];
        const value = () => {
            if (i + 1 >= rest.length) throw new UsageError(`${arg} needs a value.`);
            return rest[++i];
        };
        if (arg === '--json') args.json = true;
        else if (arg === '--help' || arg === '-h') args.help = true;
        else if (arg === '--participant') args.participants.push(value());
        else if (arg === '--packet') args.packet = value();
        else if (arg.startsWith('-')) throw new UsageError(`Unknown option: ${arg}`);
        else if (args.file === null) args.file = arg;
        else throw new UsageError(`Unexpected argument: ${arg}`);
    }
    if (args.command === '--help' || args.command === '-h') args.help = true;
    return args;
}

function schema() {
    return {
        study_file: STUDY_FILE_VERSION,
        tasks: { min: MIN_SESSION_TASKS, max: MAX_SESSION_TASKS },
        link_max_length: MAX_RAW_LINK_LENGTH,
        study_fields: {
            study_file: 'integer, required',
            session_id: 'string, optional',
            participant_id: 'string, optional',
            defaults: 'object of setting fields, optional',
            tasks: 'array of task objects, required',
            ...Object.fromEntries(Object.keys(STUDY_PACKET_FIELDS).map((name) => [name, 'string, optional, moderator packet only']))
        },
        task_fields: {
            url: 'string, required',
            task_id: 'string, optional',
            instructions: 'string, optional',
            ...Object.fromEntries(Object.keys(OVERRIDE_FIELDS).map((name) => [name, `${OVERRIDE_FIELDS[name]}, optional, overrides the session default`])),
            ...Object.fromEntries(Object.keys(TASK_PACKET_FIELDS).map((name) => [name, 'string, optional, moderator packet only']))
        },
        setting_fields: Object.keys(OVERRIDE_FIELDS),
        link_fields: Object.keys(TASK_LINK_FIELDS),
        allowed: {
            fovea_radius_px: RADIUS_OPTIONS,
            mode: MODES,
            visual_memory_limit: VISUAL_MEMORY_LIMITS,
            enabled: [true, false],
            comfort_mode: [true, false]
        }
    };
}

function printSchema(io) {
    const s = schema();
    const out = [];
    out.push(`Study file version ${s.study_file}: ${s.tasks.min} to ${s.tasks.max} tasks, link at most ${s.link_max_length} characters.`, '');
    out.push('Study fields:');
    for (const [name, rule] of Object.entries(s.study_fields)) out.push(`  ${name.padEnd(20)} ${rule}`);
    out.push('', 'Task fields:');
    for (const [name, rule] of Object.entries(s.task_fields)) out.push(`  ${name.padEnd(20)} ${rule}`);
    out.push('', `fovea_radius_px: ${s.allowed.fovea_radius_px.join(', ')}`);
    out.push(`visual_memory_limit: ${s.allowed.visual_memory_limit.join(', ')}`);
    out.push('mode:');
    for (const mode of s.allowed.mode) out.push(`  ${String(mode.id).padStart(2)}  ${mode.label} (${mode.category})`);
    io.stdout(`${out.join('\n')}\n`);
}

function printErrors(io, file, errors) {
    io.stderr(`${file}: ${errors.length} error${errors.length === 1 ? '' : 's'}\n`);
    for (const { code, path: fieldPath, message } of errors) {
        io.stderr(`  ${fieldPath || '(file)'}  ${code}  ${message}\n`);
    }
}

function readStudy(args, io) {
    if (!args.file) throw new UsageError(`${args.command} needs a study file.`);
    let text;
    try {
        text = io.readFile(args.file);
    } catch (cause) {
        throw new UsageError(`Cannot read ${args.file}: ${cause.message}`);
    }
    return parseStudyFile(text, PARSER_OPTIONS);
}

function runValidate(args, io) {
    const result = readStudy(args, io);
    if (args.json) {
        io.stdout(`${JSON.stringify(result.ok
            ? { ok: true, file: args.file, tasks: result.study.tasks.length, link_length: result.linkLength, link_max_length: MAX_RAW_LINK_LENGTH }
            : { ok: false, file: args.file, errors: result.errors }, null, 2)}\n`);
    } else if (result.ok) {
        io.stdout(`${args.file}: valid. ${result.study.tasks.length} tasks, link ${result.linkLength} of ${MAX_RAW_LINK_LENGTH} characters.\n`);
    } else {
        printErrors(io, args.file, result.errors);
    }
    return result.ok ? EXIT_OK : EXIT_INVALID;
}

function runLink(args, io) {
    const result = readStudy(args, io);
    if (!result.ok) {
        if (args.json) io.stdout(`${JSON.stringify({ ok: false, file: args.file, errors: result.errors }, null, 2)}\n`);
        else printErrors(io, args.file, result.errors);
        return EXIT_INVALID;
    }

    // No --participant: one link exactly as the file describes it.
    const links = [];
    const errors = [];
    if (args.participants.length === 0) {
        links.push({ participantId: result.study.participant_id ?? null, link: result.link });
    }
    for (const participantId of args.participants) {
        const built = linkForParticipant(result.study, participantId, PARSER_OPTIONS);
        if (built.ok) links.push({ participantId, link: built.link });
        else errors.push(...built.errors.map((e) => ({ ...e, message: `Participant ${participantId}: ${e.message}` })));
    }
    if (errors.length > 0) {
        if (args.json) io.stdout(`${JSON.stringify({ ok: false, file: args.file, errors }, null, 2)}\n`);
        else printErrors(io, args.file, errors);
        return EXIT_INVALID;
    }

    if (args.packet) {
        const modeLabels = Object.fromEntries(MODES.map((mode) => [mode.id, mode.label]));
        const packet = buildModeratorPacket({ study: result.study, links, modeLabels, sourceName: path.basename(args.file) });
        try {
            io.writeFile(args.packet, packet);
        } catch (cause) {
            throw new UsageError(`Cannot write ${args.packet}: ${cause.message}`);
        }
    }

    if (args.json) {
        io.stdout(`${JSON.stringify({
            ok: true,
            file: args.file,
            links: links.map(({ participantId, link }) => ({ participant_id: participantId, link })),
            packet: args.packet
        }, null, 2)}\n`);
    } else {
        // Links alone on stdout, one per line, so the output pipes cleanly.
        for (const { link } of links) io.stdout(`${link}\n`);
        if (args.packet) io.stderr(`Wrote moderator packet: ${args.packet}\n`);
    }
    return EXIT_OK;
}

const DEFAULT_IO = {
    readFile: (file) => fs.readFileSync(file, 'utf8'),
    writeFile: (file, text) => fs.writeFileSync(file, text),
    stdout: (text) => process.stdout.write(text),
    stderr: (text) => process.stderr.write(text)
};

/** Runs the CLI. Returns the exit code; io is injectable for tests. */
function run(argv, io = DEFAULT_IO) {
    try {
        const args = parseArgs(argv);
        if (args.help || !args.command) {
            io.stdout(USAGE);
            return args.help ? EXIT_OK : EXIT_USAGE;
        }
        if (args.command === 'validate') return runValidate(args, io);
        if (args.command === 'link') return runLink(args, io);
        if (args.command === 'schema') {
            if (args.json) io.stdout(`${JSON.stringify(schema(), null, 2)}\n`);
            else printSchema(io);
            return EXIT_OK;
        }
        throw new UsageError(`Unknown command: ${args.command}`);
    } catch (cause) {
        if (!(cause instanceof UsageError)) throw cause;
        io.stderr(`${cause.message}\n\n${USAGE}`);
        return EXIT_USAGE;
    }
}

if (require.main === module) {
    process.exitCode = run(process.argv.slice(2));
}

module.exports = { run, schema, PARSER_OPTIONS, VISUAL_MEMORY_LIMITS };
