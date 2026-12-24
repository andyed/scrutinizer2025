'use strict';

/*
 * Study file: a JSON description of one moderated session, kept and reviewed
 * as a file and compiled to a scrutinizer://v1/session/start Study Link.
 *
 * The file's field names are the link's parameter names, so one table
 * documents both. This module checks only what a link cannot express
 * (JSON shape, types, unknown fields). Every value rule is delegated to
 * parseStudyDeepLink, the parser the installed app runs, so a file that
 * validates here is a link the app accepts.
 *
 * Pure: no fs, no process. The CLI in cli/scrutinizer-study.js does the I/O.
 */

const {
    STUDY_SCHEME,
    STUDY_VERSION,
    SESSION_START_PATH,
    TASK_START_PATH,
    MIN_SESSION_TASKS,
    MAX_SESSION_TASKS,
    parseStudyDeepLink
} = require('./study-deep-link');

const STUDY_FILE_VERSION = 1;

// Settings shared by the session defaults and each task, in link order.
const OVERRIDE_FIELDS = {
    fovea_radius_px: 'integer',
    mode: 'integer',
    enabled: 'boolean',
    comfort_mode: 'boolean',
    visual_memory_limit: 'integer'
};

// Fields that travel in the link.
const TASK_LINK_FIELDS = {
    url: 'string',
    task_id: 'string',
    instructions: 'string',
    ...OVERRIDE_FIELDS
};

// Fields for the moderator packet only. They never reach the link, so they
// cost none of its 8192 characters and the participant's machine never sees them.
const TASK_PACKET_FIELDS = { success: 'string', notes: 'string' };
const STUDY_PACKET_FIELDS = { title: 'string', notes: 'string' };

const STUDY_FIELDS = {
    study_file: 'integer',
    session_id: 'string',
    participant_id: 'string',
    defaults: 'object',
    tasks: 'array',
    ...STUDY_PACKET_FIELDS
};

// Maps the parser's result property names back to the file's field names.
const OVERRIDE_PROPERTIES = {
    fovea_radius_px: 'foveaRadiusPx',
    mode: 'mode',
    enabled: 'enabled',
    comfort_mode: 'comfortMode',
    visual_memory_limit: 'visualMemoryLimit'
};

// A stand-in page, so one field can be checked without the rest of the study.
const PLACEHOLDER_URL = 'https://placeholder.invalid/';

function isPlainObject(value) {
    return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function typeOf(value) {
    if (Array.isArray(value)) return 'array';
    if (value === null) return 'null';
    if (typeof value === 'number') return Number.isSafeInteger(value) ? 'integer' : 'number';
    return typeof value;
}

function withArticle(word) {
    return `${/^[aeiou]/.test(word) ? 'an' : 'a'} ${word}`;
}

function error(code, path, message) {
    return { code, path, message };
}

// Reports unknown keys and wrong JSON types for one object. The link carries
// every value as text, so without this a string "12" and the number 12 would
// both pass; the file accepts only the number.
function checkShape(object, fields, path, errors) {
    for (const [key, value] of Object.entries(object)) {
        const fieldPath = path ? `${path}.${key}` : key;
        const expected = fields[key];
        if (!expected) {
            errors.push(error('UNKNOWN_FIELD', fieldPath, `${fieldPath} is not a study file field.`));
            continue;
        }
        const actual = typeOf(value);
        if (actual !== expected) {
            errors.push(error('WRONG_TYPE', fieldPath, `${fieldPath} must be ${withArticle(expected)}, not ${withArticle(actual)}.`));
        }
    }
}

function setFields(searchParams, source, names, prefix) {
    for (const name of names) {
        if (source[name] !== undefined) searchParams.set(`${prefix}${name}`, String(source[name]));
    }
}

// Builds the session link. Does not validate; call validateStudyFile for that.
function buildSessionLink(study, { participantId } = {}) {
    const link = new URL(`${STUDY_SCHEME}://${STUDY_VERSION}${SESSION_START_PATH}`);
    const participant = participantId !== undefined ? participantId : study.participant_id;

    setFields(link.searchParams, { session_id: study.session_id, participant_id: participant }, ['session_id', 'participant_id'], '');
    setFields(link.searchParams, study.defaults || {}, Object.keys(OVERRIDE_FIELDS), '');
    (study.tasks || []).forEach((task, index) => {
        setFields(link.searchParams, task, Object.keys(TASK_LINK_FIELDS), `t${index + 1}.`);
    });
    return link.toString();
}

function buildTaskLink(task) {
    const link = new URL(`${STUDY_SCHEME}://${STUDY_VERSION}${TASK_START_PATH}`);
    setFields(link.searchParams, task, Object.keys(TASK_LINK_FIELDS), '');
    return link.toString();
}

function overridesFromParser(overrides) {
    const result = {};
    for (const [field, property] of Object.entries(OVERRIDE_PROPERTIES)) {
        if (property in overrides) result[field] = overrides[property];
    }
    return result;
}

function pickOverrides(source) {
    const result = {};
    for (const field of Object.keys(OVERRIDE_FIELDS)) {
        if (source[field] !== undefined) result[field] = source[field];
    }
    return result;
}

function sameOverrides(a, b) {
    return JSON.stringify(a) === JSON.stringify(b);
}

// Confirms the parser read back what the file said. A mismatch means the
// serializer and the parser disagree, which is a bug here, not in the file.
function roundTripErrors(study, parsed) {
    const errors = [];
    const mismatch = (path) => errors.push(error('ROUND_TRIP_MISMATCH', path, `${path} did not survive the trip through the Study Link.`));

    if (parsed.session.id !== (study.session_id ?? null)) mismatch('session_id');
    if (parsed.session.participantId !== (study.participant_id ?? null)) mismatch('participant_id');
    if (!sameOverrides(overridesFromParser(parsed.session.defaults), pickOverrides(study.defaults || {}))) mismatch('defaults');

    study.tasks.forEach((task, index) => {
        const read = parsed.tasks[index];
        const path = `tasks[${index}]`;
        if (!read) return mismatch(path);
        if (read.targetUrl !== new URL(task.url).toString()) mismatch(`${path}.url`);
        if (read.id !== (task.task_id ?? null)) mismatch(`${path}.task_id`);
        if (read.instructions !== (task.instructions ?? null)) mismatch(`${path}.instructions`);
        if (!sameOverrides(overridesFromParser(read.overrides), pickOverrides(task))) mismatch(path);
    });
    return errors;
}

/**
 * Validates a parsed study file.
 *
 * options.radiusOptions and options.modeIds are the values the app accepts
 * (shared/constants.json RADIUS_OPTIONS and the ids in shared/modes.json).
 *
 * Returns { ok: true, study, link, linkLength } or { ok: false, errors }.
 * Each error is { code, path, message }; path names the field in the file.
 * Shape errors (unknown fields, wrong JSON types, task count) are reported
 * together and returned before any value is checked; once the shape is
 * right, every field with a bad value is reported.
 */
function validateStudyFile(study, options = {}) {
    if (!isPlainObject(study)) {
        return { ok: false, errors: [error('NOT_AN_OBJECT', '', 'A study file is a JSON object.')] };
    }

    const errors = [];
    checkShape(study, STUDY_FIELDS, '', errors);

    if (study.study_file === undefined) {
        errors.push(error('MISSING_FIELD', 'study_file', `study_file is required and must be ${STUDY_FILE_VERSION}.`));
    } else if (typeOf(study.study_file) === 'integer' && study.study_file !== STUDY_FILE_VERSION) {
        errors.push(error('UNSUPPORTED_STUDY_FILE_VERSION', 'study_file', `This version reads study_file ${STUDY_FILE_VERSION}, not ${study.study_file}.`));
    }

    if (isPlainObject(study.defaults)) checkShape(study.defaults, OVERRIDE_FIELDS, 'defaults', errors);

    const tasks = Array.isArray(study.tasks) ? study.tasks : null;
    if (study.tasks === undefined) {
        errors.push(error('MISSING_FIELD', 'tasks', 'tasks is required.'));
    }
    if (tasks) {
        tasks.forEach((task, index) => {
            const path = `tasks[${index}]`;
            if (!isPlainObject(task)) {
                errors.push(error('WRONG_TYPE', path, `${path} must be an object, not ${withArticle(typeOf(task))}.`));
                return;
            }
            checkShape(task, { ...TASK_LINK_FIELDS, ...TASK_PACKET_FIELDS }, path, errors);
        });
        // Same codes and limits as the parser, checked here because a ninth
        // task would otherwise surface as an unknown t9.* link parameter.
        if (tasks.length < MIN_SESSION_TASKS) {
            errors.push(error('TOO_FEW_TASKS', 'tasks', `A study session needs at least ${MIN_SESSION_TASKS} tasks.`));
        } else if (tasks.length > MAX_SESSION_TASKS) {
            errors.push(error('TOO_MANY_TASKS', 'tasks', `A study session supports at most ${MAX_SESSION_TASKS} tasks.`));
        }
    }

    // Value checks need well-typed input: a wrong type would be stringified
    // into the link and could pass by accident.
    if (errors.length > 0) return { ok: false, errors };

    // One field at a time, each through the app's parser, so every bad value
    // is reported with the field it is in. The parser stops at its first
    // failure, so checking the whole link alone would report one per run.
    const check = (link, path) => {
        const result = parseStudyDeepLink(link, options);
        if (!result.ok && result.error.code !== 'LINK_TOO_LONG') {
            errors.push(error(result.error.code, path, result.error.message));
        }
    };
    const placeholderTasks = [{ url: PLACEHOLDER_URL }, { url: PLACEHOLDER_URL }];

    for (const field of ['session_id', 'participant_id']) {
        if (study[field] !== undefined) check(buildSessionLink({ [field]: study[field], tasks: placeholderTasks }), field);
    }
    for (const field of Object.keys(OVERRIDE_FIELDS)) {
        const defaults = study.defaults || {};
        if (defaults[field] !== undefined) {
            check(buildSessionLink({ defaults: { [field]: defaults[field] }, tasks: placeholderTasks }), `defaults.${field}`);
        }
    }
    tasks.forEach((task, index) => {
        // A missing url is reported by the parser too (MISSING_TARGET_URL).
        check(buildTaskLink({ url: task.url }), `tasks[${index}].url`);
        for (const field of Object.keys(TASK_LINK_FIELDS)) {
            if (field === 'url' || task[field] === undefined) continue;
            check(buildTaskLink({ url: PLACEHOLDER_URL, [field]: task[field] }), `tasks[${index}].${field}`);
        }
    });
    if (errors.length > 0) return { ok: false, errors };

    // The whole study, as the link the app will open.
    const link = buildSessionLink(study);
    const result = parseStudyDeepLink(link, options);
    if (!result.ok) {
        return { ok: false, errors: [error(result.error.code, '', result.error.message)] };
    }
    const tripErrors = roundTripErrors(study, result.value);
    if (tripErrors.length > 0) return { ok: false, errors: tripErrors };

    return { ok: true, study, link, linkLength: link.length };
}

/**
 * Parses study file text and validates it. Same result shape as
 * validateStudyFile, plus INVALID_JSON for text that does not parse.
 */
function parseStudyFile(text, options = {}) {
    let study;
    try {
        study = JSON.parse(text);
    } catch (cause) {
        return { ok: false, errors: [error('INVALID_JSON', '', `The study file is not valid JSON: ${cause.message}`)] };
    }
    return validateStudyFile(study, options);
}

/**
 * Builds the link for one participant from a study that already validated.
 * Returns { ok: true, link } or { ok: false, errors }, since a participant
 * code can be invalid or push the link past its length limit.
 */
function linkForParticipant(study, participantId, options = {}) {
    const link = buildSessionLink(study, { participantId });
    const result = parseStudyDeepLink(link, options);
    if (!result.ok) {
        return { ok: false, errors: [error(result.error.code, 'participant_id', result.error.message)] };
    }
    return { ok: true, link };
}

module.exports = {
    STUDY_FILE_VERSION,
    OVERRIDE_FIELDS,
    TASK_LINK_FIELDS,
    TASK_PACKET_FIELDS,
    STUDY_PACKET_FIELDS,
    validateStudyFile,
    parseStudyFile,
    buildSessionLink,
    linkForParticipant
};
