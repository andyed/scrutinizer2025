'use strict';

/**
 * Counterbalancing for protocol-driven studies.
 *
 * Turns a protocol's conditions into the ordered trial list for one
 * participant. Pure logic: no Electron, DOM or filesystem access, so the
 * future protocol runner (docs/sprucing/phase-3-usability-foundation.md, P3-1)
 * can call it from either process and tests can run it directly.
 *
 * Schemes
 *   'none'          Conditions in the order given, for every participant.
 *   'latin_square'  Williams design.
 *       Even N conditions: N rows. Across N consecutive participants each
 *         condition appears in each position once, and each condition is
 *         immediately followed by every other condition once (first-order
 *         carry-over balance).
 *       Odd N conditions: no single N-row square has carry-over balance, so
 *         the cycle is 2N rows: the N rows of the Williams square, then the
 *         same rows reversed. Each block of N consecutive participants
 *         starting at a multiple of N is position-balanced; a full cycle of
 *         2N participants is also carry-over balanced (each ordered pair
 *         appears twice).
 *       Participant indices past the cycle wrap around.
 *
 * Trial order within a participant: conditions in the row's order, each as
 * one contiguous run of `trialsPerCondition` trials. `trialIndex` counts
 * 0..trialsPerCondition-1 within its condition. Interleaved, blocked and
 * randomised designs are out of scope here; they arrive with the runner.
 */

const SCHEMES = Object.freeze(['none', 'latin_square']);

function fieldError(field, message) {
    const err = new Error(`counterbalance: invalid ${field}: ${message}`);
    err.field = field;
    return err;
}

function validate({ conditions, trialsPerCondition, counterbalance, participantIndex }) {
    if (!Array.isArray(conditions) || conditions.length === 0) {
        throw fieldError('conditions', 'expected a non-empty array');
    }
    conditions.forEach((c, i) => {
        if (typeof c !== 'string' || c.trim() === '') {
            throw fieldError('conditions', `entry ${i} is not a non-empty string`);
        }
    });
    if (new Set(conditions).size !== conditions.length) {
        throw fieldError('conditions', 'contains duplicates');
    }
    if (!Number.isInteger(trialsPerCondition) || trialsPerCondition < 1) {
        throw fieldError('trialsPerCondition', `expected a positive integer, got ${String(trialsPerCondition)}`);
    }
    if (!SCHEMES.includes(counterbalance)) {
        throw fieldError('counterbalance', `unknown scheme ${JSON.stringify(counterbalance)}; expected one of ${SCHEMES.join(', ')}`);
    }
    if (!Number.isInteger(participantIndex) || participantIndex < 0) {
        throw fieldError('participantIndex', `expected a non-negative integer, got ${String(participantIndex)}`);
    }
}

/**
 * Row `row` of the Williams square for n conditions, as condition indices.
 * First row is 0, 1, n-1, 2, n-2, ...; row r adds r to every entry mod n.
 */
function williamsRow(n, row) {
    const first = [];
    let lo = 0;
    let hi = n - 1;
    for (let k = 0; k < n; k++) {
        // Alternate low and high: 0, 1, n-1, 2, n-2, ...
        if (k === 0) first.push(lo++);
        else if (k % 2 === 1) first.push(lo++);
        else first.push(hi--);
    }
    return first.map(c => (c + row) % n);
}

/** Number of participants after which the latin_square order repeats. */
function cycleLength(n) {
    return n % 2 === 0 ? n : 2 * n;
}

/** Condition order (names) for one participant. */
function conditionOrder({ conditions, counterbalance, participantIndex }) {
    validate({ conditions, trialsPerCondition: 1, counterbalance, participantIndex });
    if (counterbalance === 'none') return conditions.slice();

    const n = conditions.length;
    const p = participantIndex % cycleLength(n);
    const indices = p < n ? williamsRow(n, p) : williamsRow(n, p - n).reverse();
    return indices.map(i => conditions[i]);
}

/**
 * Ordered trial list for one participant.
 * @param {{conditions: string[], trialsPerCondition: number,
 *          counterbalance: 'none'|'latin_square', participantIndex: number}} opts
 * @returns {{condition: string, trialIndex: number}[]}
 */
function buildTrialOrder(opts) {
    validate(opts || {});
    const trials = [];
    for (const condition of conditionOrder(opts)) {
        for (let t = 0; t < opts.trialsPerCondition; t++) {
            trials.push({ condition, trialIndex: t });
        }
    }
    return trials;
}

module.exports = {
    SCHEMES,
    buildTrialOrder,
    conditionOrder,
    cycleLength,
    williamsRow
};
