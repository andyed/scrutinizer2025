'use strict';

/*
 * Moderator packet: a printable Markdown sheet for one study file.
 *
 * It holds what the moderator needs beside the participant: the link to open,
 * the settings, each task's wording to read aloud, and space to record what
 * happened. The success and notes fields from the study file appear only
 * here; they are not in the link.
 *
 * Pure: takes a validated study and the links built for it, returns text.
 */

const { OVERRIDE_FIELDS } = require('../../shared/study-file');

const SETTING_LABELS = {
    fovea_radius_px: 'Foveal radius',
    mode: 'Rendering mode',
    enabled: 'Peripheral rendering',
    comfort_mode: 'Comfort Mode',
    visual_memory_limit: 'Visual Memory'
};

// Table cells and list lines are single-line; fold line breaks and escape pipes.
function inline(text) {
    return String(text).replace(/\s*\n\s*/g, ' ').replace(/\|/g, '\\|');
}

function describeSetting(field, value, modeLabels) {
    if (field === 'fovea_radius_px') return `${value} px`;
    if (field === 'mode') return modeLabels[value] ? `${value}, ${modeLabels[value]}` : String(value);
    if (field === 'enabled' || field === 'comfort_mode') return value ? 'on' : 'off';
    return String(value);
}

function settingLines(source, modeLabels) {
    return Object.keys(OVERRIDE_FIELDS)
        .filter((field) => source[field] !== undefined)
        .map((field) => `- ${SETTING_LABELS[field]}: ${describeSetting(field, source[field], modeLabels)}`);
}

/**
 * study       a study that passed validateStudyFile
 * links       [{ participantId: string|null, link: string }], one per participant
 * modeLabels  { [modeId]: label } from shared/modes.json
 * sourceName  the study file's name, printed so the sheet can be traced back
 */
function buildModeratorPacket({ study, links, modeLabels = {}, sourceName = null }) {
    const lines = [];
    const push = (...text) => lines.push(...text);

    push(`# ${inline(study.title || study.session_id || 'Study session')}`, '');
    push('Moderator packet. Keep this sheet out of the participant\'s view.', '');
    if (study.session_id) push(`- Session ID: \`${study.session_id}\``);
    if (sourceName) push(`- Study file: \`${inline(sourceName)}\``);
    push(`- Tasks: ${study.tasks.length}`, '');
    if (study.notes) push(inline(study.notes), '');

    push('## Links', '');
    push('Open one link on the participant\'s machine to start the session.', '');
    for (const { participantId, link } of links) {
        push(participantId ? `**Participant \`${participantId}\`**` : '**No participant code in the link** (the consent screen asks for one)', '');
        push('```', link, '```', '');
    }

    const defaults = settingLines(study.defaults || {}, modeLabels);
    push('## Settings', '');
    if (defaults.length > 0) {
        push('Session defaults. Each task below lists only the settings it sets for itself.', '', ...defaults, '');
    } else {
        push('The study file sets no session defaults.', '');
    }

    push('## Tasks', '');
    study.tasks.forEach((task, index) => {
        push(`### Task ${index + 1} of ${study.tasks.length}${task.task_id ? `: \`${task.task_id}\`` : ''}`, '');
        push(`- Page: ${task.url}`);
        push(...settingLines(task, modeLabels));
        push('');
        if (task.instructions) {
            push('Instructions, shown to the participant before the task:', '', `> ${inline(task.instructions)}`, '');
        } else {
            push('No instructions in the study file for this task.', '');
        }
        if (task.success) push(`Counts as success: ${inline(task.success)}`, '');
        if (task.notes) push(`Moderator notes: ${inline(task.notes)}`, '');
        push('Outcome: [ ] success  [ ] partial  [ ] failed  [ ] abandoned', '');
        push('Observations:', '', '&nbsp;', '', '&nbsp;', '');
    });

    return `${lines.join('\n').replace(/\n{3,}/g, '\n\n').trimEnd()}\n`;
}

module.exports = { buildModeratorPacket };
