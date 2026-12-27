'use strict';

const path = require('path');
const {
    buildTrialOrder, conditionOrder, cycleLength, williamsRow
} = require(path.resolve(__dirname, '../../shared/counterbalance.js'));

const names = n => Array.from({ length: n }, (_, i) => `c${i}`);

function orders(n, participants, start = 0) {
    const conditions = names(n);
    return Array.from({ length: participants }, (_, i) =>
        conditionOrder({ conditions, counterbalance: 'latin_square', participantIndex: start + i }));
}

function expectPositionBalance(rows, n) {
    for (let pos = 0; pos < n; pos++) {
        const counts = new Map();
        for (const row of rows) counts.set(row[pos], (counts.get(row[pos]) || 0) + 1);
        expect(counts.size).toBe(n);
        expect(new Set(counts.values())).toEqual(new Set([rows.length / n]));
    }
}

function carryOverCounts(rows) {
    const counts = new Map();
    for (const row of rows) {
        for (let i = 0; i + 1 < row.length; i++) {
            const key = `${row[i]}>${row[i + 1]}`;
            counts.set(key, (counts.get(key) || 0) + 1);
        }
    }
    return counts;
}

describe('counterbalance — latin_square', () => {
    it('gives every participant each condition exactly once', () => {
        for (const n of [1, 2, 3, 4, 5, 6, 7, 8]) {
            for (const row of orders(n, cycleLength(n))) {
                expect([...row].sort()).toEqual(names(n).sort());
            }
        }
    });

    it.each([2, 4, 6, 8])('even N=%i: each condition in each position once across N participants', (n) => {
        expectPositionBalance(orders(n, n), n);
    });

    it.each([2, 4, 6, 8])('even N=%i: each condition follows every other condition exactly once', (n) => {
        const counts = carryOverCounts(orders(n, n));
        expect(counts.size).toBe(n * (n - 1));
        expect(new Set(counts.values())).toEqual(new Set([1]));
    });

    it.each([3, 5, 7])('odd N=%i: each half of the 2N cycle is position-balanced', (n) => {
        expect(cycleLength(n)).toBe(2 * n);
        expectPositionBalance(orders(n, n, 0), n);
        expectPositionBalance(orders(n, n, n), n);
    });

    it.each([3, 5, 7])('odd N=%i: the 2N cycle has every ordered pair exactly twice', (n) => {
        const counts = carryOverCounts(orders(n, 2 * n));
        expect(counts.size).toBe(n * (n - 1));
        expect(new Set(counts.values())).toEqual(new Set([2]));
    });

    it('matches the textbook Williams first row for N=4', () => {
        expect(williamsRow(4, 0)).toEqual([0, 1, 3, 2]);
        expect(williamsRow(4, 1)).toEqual([1, 2, 0, 3]);
    });

    it('wraps participant indices past the cycle', () => {
        expect(orders(4, 1, 5)[0]).toEqual(orders(4, 1, 1)[0]);
        expect(orders(3, 1, 7)[0]).toEqual(orders(3, 1, 1)[0]);
    });

    it('is deterministic for the same participant index', () => {
        const opts = { conditions: names(5), trialsPerCondition: 3, counterbalance: 'latin_square', participantIndex: 6 };
        expect(buildTrialOrder(opts)).toEqual(buildTrialOrder({ ...opts }));
    });
});

describe('counterbalance — none', () => {
    it('keeps the given order for every participant', () => {
        const conditions = ['scrutinizer_off', 'scrutinizer_mode0', 'scrutinizer_mode4'];
        for (const participantIndex of [0, 1, 2, 9]) {
            expect(conditionOrder({ conditions, counterbalance: 'none', participantIndex })).toEqual(conditions);
        }
    });
});

describe('buildTrialOrder', () => {
    it('runs each condition as one contiguous run of trials', () => {
        const trials = buildTrialOrder({
            conditions: ['a', 'b', 'c', 'd'], trialsPerCondition: 2,
            counterbalance: 'latin_square', participantIndex: 1
        });
        expect(trials).toEqual([
            { condition: 'b', trialIndex: 0 }, { condition: 'b', trialIndex: 1 },
            { condition: 'c', trialIndex: 0 }, { condition: 'c', trialIndex: 1 },
            { condition: 'a', trialIndex: 0 }, { condition: 'a', trialIndex: 1 },
            { condition: 'd', trialIndex: 0 }, { condition: 'd', trialIndex: 1 }
        ]);
    });

    it('does not mutate the conditions array', () => {
        const conditions = ['a', 'b', 'c'];
        buildTrialOrder({ conditions, trialsPerCondition: 1, counterbalance: 'latin_square', participantIndex: 4 });
        expect(conditions).toEqual(['a', 'b', 'c']);
    });
});

describe('counterbalance — invalid input names the field', () => {
    const valid = { conditions: ['a', 'b'], trialsPerCondition: 2, counterbalance: 'latin_square', participantIndex: 0 };
    const cases = [
        ['conditions', { conditions: [] }],
        ['conditions', { conditions: undefined }],
        ['conditions', { conditions: ['a', ''] }],
        ['conditions', { conditions: ['a', 'a'] }],
        ['trialsPerCondition', { trialsPerCondition: 0 }],
        ['trialsPerCondition', { trialsPerCondition: 2.5 }],
        ['trialsPerCondition', { trialsPerCondition: '2' }],
        ['trialsPerCondition', { trialsPerCondition: NaN }],
        ['counterbalance', { counterbalance: 'balanced_latin' }],
        ['counterbalance', { counterbalance: undefined }],
        ['participantIndex', { participantIndex: -1 }],
        ['participantIndex', { participantIndex: 1.5 }],
        ['participantIndex', { participantIndex: undefined }]
    ];
    it.each(cases)('rejects bad %s (%j)', (field, patch) => {
        expect(() => buildTrialOrder({ ...valid, ...patch }))
            .toThrow(new RegExp(`invalid ${field}`));
    });
});
