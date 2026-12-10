// SPEC §4.7: resizing a window from every side and corner.
import test from 'node:test';
import assert from 'node:assert/strict';
import {edgeAt, resized} from './resize.js';

const r = {left: 100, top: 100, right: 500, bottom: 400};

test('edgeAt: sides within 6 px on either side, corners within 12, inside and far outside none', () => {
    assert.equal(edgeAt(r, 300, 96), 'n');
    assert.equal(edgeAt(r, 504, 250), 'e');
    assert.equal(edgeAt(r, 300, 93), '');
    assert.equal(edgeAt(r, 507, 250), '');
    assert.equal(edgeAt(r, 300, 102), 'n');
    assert.equal(edgeAt(r, 300, 398), 's');
    assert.equal(edgeAt(r, 103, 250), 'w');
    assert.equal(edgeAt(r, 497, 250), 'e');
    assert.equal(edgeAt(r, 108, 108), 'nw');
    assert.equal(edgeAt(r, 492, 110), 'ne');
    assert.equal(edgeAt(r, 110, 392), 'sw');
    assert.equal(edgeAt(r, 495, 395), 'se');
    assert.equal(edgeAt(r, 300, 250), '');
    assert.equal(edgeAt(r, 300, 107), '');
    assert.equal(edgeAt(r, 50, 50), '');
});

const min = {width: 360, height: 240}, max = {width: 1000, height: 700};
const box = (left, top, width, height) => ({left, top, width, height});

test('resized: the dragged sides move, the others stay', () => {
    assert.deepEqual(resized(r, 'e', 50, 0, min, max, 1400, 900), box(100, 100, 450, 300));
    assert.deepEqual(resized(r, 'w', -40, 0, min, max, 1400, 900), box(60, 100, 440, 300));
    assert.deepEqual(resized(r, 'n', 0, -30, min, max, 1400, 900), box(100, 70, 400, 330));
    assert.deepEqual(resized(r, 's', 0, 20, min, max, 1400, 900), box(100, 100, 400, 320));
    assert.deepEqual(resized(r, 'nw', -10, -20, min, max, 1400, 900), box(90, 80, 410, 320));
    assert.deepEqual(resized(r, 'se', 10, 20, min, max, 1400, 900), box(100, 100, 410, 320));
    assert.deepEqual(resized(r, 'ne', 10, -20, min, max, 1400, 900), box(100, 80, 410, 320));
    assert.deepEqual(resized(r, 'sw', -10, 20, min, max, 1400, 900), box(90, 100, 410, 320));
});

test('resized: not below the minimum, not above the maximum, inside the window', () => {
    assert.deepEqual(resized(r, 'w', 200, 0, min, max, 1400, 900), box(140, 100, 360, 300));
    assert.deepEqual(resized(r, 'n', 0, 200, min, max, 1400, 900), box(100, 160, 400, 240));
    assert.deepEqual(resized(r, 'e', 900, 0, min, max, 1400, 900), box(100, 100, 1000, 300));
    assert.deepEqual(resized(r, 'w', -500, 0, min, max, 1400, 900), box(0, 100, 500, 300));
    assert.deepEqual(resized(r, 'n', 0, -500, min, max, 1400, 900), box(100, 0, 400, 400));
    assert.deepEqual(resized(r, 's', 0, 900, min, max, 1400, 900), box(100, 100, 400, 700));
    assert.deepEqual(resized(r, 's', 0, 900, min, {width: 2000, height: 2000}, 1400, 900), box(100, 100, 400, 800));
});
