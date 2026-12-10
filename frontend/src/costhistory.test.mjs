// SPEC F18a: a session's cost per day, week and month, and its trend.
import test from 'node:test';
import assert from 'node:assert/strict';
import {daily, dayMs, dayText, localDay, monthly, trend, weekly} from './costhistory.js';

const days = {'2026-11-30': 1, '2026-12-01': 2, '2026-12-07': 4, '2026-12-10': 8, '2026-09-15': 16};

test('dayMs and dayText: whole days, also over the end of summer time', () => {
    assert.equal(dayText(dayMs('2026-10-25') + 86400000), '2026-10-26');
    assert.equal(dayText(dayMs('2026-03-29') - 86400000), '2026-03-28');
    assert.equal(localDay(new Date(2026, 11, 10, 23, 30)), '2026-12-10');
});

test('daily: the last n days up to end, missing days 0', () => {
    const d = daily(days, '2026-12-10', 4);
    assert.deepEqual(d.map(b => [b.label, b.cost]), [['2026-12-07', 4], ['2026-12-08', 0], ['2026-12-09', 0], ['2026-12-10', 8]]);
});

test('weekly: ISO weeks from Monday, the current one last', () => {
    // 2026-12-10 is a Thursday: its week starts on Monday 2026-12-07.
    const w = weekly(days, '2026-12-10', 3);
    assert.deepEqual(w.map(b => [b.from, b.to, b.cost]),
        [['2026-11-23', '2026-11-29', 0], ['2026-11-30', '2026-12-06', 3], ['2026-12-07', '2026-12-13', 12]]);
    assert.equal(w[2].label, 'week of 2026-12-07');
    // A Monday and a Sunday stay in their own week.
    assert.equal(weekly(days, '2026-12-07', 1)[0].from, '2026-12-07');
    assert.equal(weekly(days, '2026-12-06', 1)[0].from, '2026-11-30');
});

test('monthly: from the first month with a reply to the month of end', () => {
    const m = monthly(days, '2026-12-10');
    assert.deepEqual(m.map(b => [b.label, b.cost]), [['2026-09', 16], ['2026-10', 0], ['2026-11', 1], ['2026-12', 14]]);
    assert.deepEqual(monthly({}, '2026-12-10').map(b => b.label), ['2026-12']);
    assert.deepEqual(monthly({'2025-11-02': 1}, '2026-01-05').map(b => b.label), ['2025-11', '2025-12', '2026-01']);
});

test('trend: the last 4 weeks against the 4 before, ±15% steady', () => {
    const end = '2026-12-10';
    const at = (daysBack, v) => [dayText(dayMs(end) - daysBack * 86400000), v];
    const t = (...pairs) => trend(Object.fromEntries(pairs), end);
    assert.equal(t().kind, 'unused');
    assert.equal(t(at(3, 5)).kind, 'new');
    assert.deepEqual([t(at(3, 14), at(40, 10)).kind, t(at(3, 14), at(40, 10)).text], ['rising', 'rising +40%']);
    assert.deepEqual([t(at(3, 7.5), at(40, 10)).kind, t(at(3, 7.5), at(40, 10)).text], ['falling', 'falling -25%']);
    assert.equal(t(at(3, 11.5), at(40, 10)).kind, 'steady');
    assert.equal(t(at(3, 8.5), at(40, 10)).kind, 'steady');
    assert.equal(t(at(3, 11.6), at(40, 10)).kind, 'rising');
    // The edges: day 27 back is in the last 4 weeks, day 28 in the 4 before, day 56 in neither.
    assert.deepEqual([t(at(27, 1)).last, t(at(28, 1)).prev, t(at(56, 1)).kind], [1, 1, 'unused']);
    assert.equal(t(at(30, 10)).kind, 'falling');
});
