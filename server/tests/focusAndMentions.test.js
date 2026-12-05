const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { shouldHold, isFocusing, clampFocusMinutes } = require('../src/utils/focus');
const { findMentionedUsers } = require('../src/utils/mentions');

const now = new Date('2026-12-06T10:00:00Z');
const focusing = { focusUntil: new Date('2026-12-06T10:30:00Z') };
const expired = { focusUntil: new Date('2026-12-06T09:30:00Z') };

describe('focus mode', () => {
  it('holds non-urgent notifications only while focusing', () => {
    assert.equal(shouldHold('mention', focusing, now), true);
    assert.equal(shouldHold('comment', focusing, now), true);
    assert.equal(shouldHold('system', focusing, now), false);
    assert.equal(shouldHold('invitation', focusing, now), false);
    assert.equal(shouldHold('mention', expired, now), false);
    assert.equal(shouldHold('mention', null, now), false);
    assert.equal(isFocusing({ focusUntil: null }, now), false);
  });

  it('clamps focus length', () => {
    assert.equal(clampFocusMinutes(undefined), 60);
    assert.equal(clampFocusMinutes(-5), 60);
    assert.equal(clampFocusMinutes(25), 25);
    assert.equal(clampFocusMinutes(10000), 240);
  });
});

describe('findMentionedUsers', () => {
  const members = [
    { _id: 'a', name: 'Asha Rao' },
    { _id: 'b', name: 'Ben Ito' },
    { _id: 'c', name: 'Ben Cole' },
  ];

  it('matches full names and unique first names, case-insensitively', () => {
    assert.deepEqual(findMentionedUsers('cc @asha please check', members), ['a']);
    assert.deepEqual(findMentionedUsers('@Ben Cole and @Asha Rao', members).sort(), ['a', 'c']);
  });

  it('ignores ambiguous first names, emails, and partial words', () => {
    assert.deepEqual(findMentionedUsers('@ben can you look', members), []);
    assert.deepEqual(findMentionedUsers('mail me at x@asha.com', members), []);
    assert.deepEqual(findMentionedUsers('@ashanti hi', members), []);
    assert.deepEqual(findMentionedUsers('no mentions here', members), []);
  });
});
