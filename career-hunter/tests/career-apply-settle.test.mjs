/**
 * CHANGE LOG
 * -----------------------------------------------------------------------------
 * SEQ | AUTHOR                                  | DESCRIPTION
 * -----------------------------------------------------------------------------
 * 1 | maintainer@emeraldcoastsystemsgroup.com | Career 1.80.8 (the owner, 2026-11-28, Zone 5 Technologies' four questions his record answers): POST /apply-settle over Career's real routes on made-up people's real stores, with the kernel's ticket port stood in at the harness boundary as a scripted work record. Proved: the kernel's own run of a person's approved application, being filled in now, is answered from that person's own record and Saved answers with each card's exact option words or the words for a box and the rule that gave them (the US citizen, sponsorship, how they heard and LinkedIn questions, word for word as Zone 5's Greenhouse form asks them), and each answer is listed under Answers to review's Answered automatically, from the record, and kept in the question bank for the next approval; a fact the record does not hold, a check that a person is human, a month card and a question past the card's closed shape are none; what the person never gave is never answered (self-identification with no standing answer, a written answer approved only for another job); the person's own answer in Saved answers comes before the record's, and one they gave in Answers to review keeps their decision there; the questions kept stay at most 200, those answered from the record going first; and the route answers only the kernel's own run of the person's own run being filled in now, of that attempt, job and card: a browser, another kind of kernel call, no person, another person's run, a run paused or stopped, another attempt, another job and a card of another run get nothing. Nothing logged holds an answer. Red on 1.80.7: there was no such route.
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { applyHarness } from './helpers/career-apply-fixture.mjs';

const require = createRequire(import.meta.url);
// Career's modules are read once the harness has set up the package's own module names (@/shared/logger).
let runs, answersLib, kinds, settle, review, bank, cardId;
const CITIZEN = 'Our contracts with the United States Department of Defense require that all Zone 5 Technologies employees are US Citizens- are you currently a US Citizen?';
const SPONSOR = 'Will you now or in the future require sponsorship from Zone 5 Technologies for employment (e.g, H-1B visa)?';
const HEARD = 'How did you hear about Zone 5 Technologies?';
const LINKEDIN = 'LinkedIn Profile';
const SOURCES = ['LinkedIn', 'Indeed', 'Glassdoor', 'Zone 5 Website', 'Employee Referral'];
let h;
before(async () => {
  h = await applyHarness();
  runs = require('../lib/career-apply-runs'); answersLib = require('../lib/career-apply-answers'); kinds = require('../lib/career-answers-kinds');
  settle = require('../lib/career-apply-settle'); review = require('../lib/career-answers-review'); bank = require('../lib/career-apply-question-bank');
  ({ cardId } = require('../lib/career-apply-sync'));
});
after(async () => { await h?.stop(); });

/** A made-up person with standing answers and one approved, started run of job 7: the kernel is filling it in now. */
async function started(sub, standing = { workAuthorization: 'Yes', sponsorship: 'No', citizenship: 'United States' }) {
  const dana = h.person(sub);
  const read = (await h.call('GET', '/saved-answers', null, sub)).body;
  assert.equal((await h.call('POST', '/saved-answers', { revision: read.revision, standing }, sub)).code, 200);
  const review0 = await h.call('GET', '/apply-review/7', null, sub);
  const approved = await h.call('POST', '/apply-runs', { postingId: 7, packetDigest: review0.body.packetDigest, approved: true }, sub);
  assert.equal(approved.code, 200, JSON.stringify(approved.body));
  const id = approved.body.run.id;
  assert.equal((await h.call('POST', `/apply-runs/${id}/bind`, {}, sub)).code, 200);
  assert.equal((await h.call('POST', `/apply-runs/${id}/start`, {}, sub)).code, 200);
  return { ...dana, sub, id };
}
/** The kernel's request for one card of this run, as apply_card_settle.rs builds it. */
function asking(run, question, { kind = 'select', options = [], slot = null, attempt = 1, postingId = 7, card } = {}) {
  const questionId = answersLib.questionId(question, kind);
  return { intentId: run.id, attempt, postingId, submissionId: '1d6f1d33-3a43-4b8e-bd57-0d7cf3e2b001',
    card: { id: card || cardId(run.id, questionId), question, questionId, kind, options, multiple: false, required: true, slot } };
}
/** The kernel's own run's call of the route (its mark, the person's session); `headers` replaces what it sends. */
async function post(body, headers) {
  const sent = await fetch(h.origin + '/api/career-hunter/apply-settle', { method: 'POST',
    headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body) });
  return { code: sent.status, body: await sent.json().catch(() => null), cache: sent.headers.get('cache-control') };
}
const asRun = (run) => ({ 'x-test-person': run.sub, 'x-oshal-trigger': 'apply-run' });

test('the person’s record answers Zone 5’s four questions with each card’s own words and rule, listed under Answered automatically and kept for the next approval', async () => {
  // Her standing answers, as Saved answers keeps them: how she heard of a job is her own answer ("Company careers website").
  const run = await started('dana-settle-zone5', { workAuthorization: 'Yes', sponsorship: 'No', citizenship: 'United States', heard: 'Company careers website' });
  const zone5 = [[CITIZEN, { options: ['Yes', 'No'] }, 'Yes', 'eligibility-citizen'], [SPONSOR, { options: ['Yes', 'No'] }, 'No', 'eligibility-sponsorship'],
    [HEARD, { options: SOURCES }, 'Zone 5 Website', 'heard-standing'], [LINKEDIN, { kind: 'text' }, 'https://www.linkedin.com/in/dana-example', 'profile-linkedin']];
  for (const [question, shape, value, rule] of zone5) {
    const answered = await post(asking(run, question, shape), asRun(run));
    assert.equal(answered.code, 200);
    assert.equal(answered.cache, 'private, no-store');
    assert.deepEqual(answered.body, { status: 'answered', value, rule }, question);
  }
  const shown = (await h.call('GET', '/answers-to-review', null, run.sub)).body;
  for (const [question, , value] of zone5) {
    const kept = shown.automatic.find((item) => item.text === question);
    assert.ok(kept, `${question} is listed under Answered automatically: ${JSON.stringify(shown.automatic)}`);
    assert.deepEqual([kept.state, kept.answer.value, kept.answer.how, kept.answer.source], ['answered', value, 'record', 'record']);
  }
  assert.equal(shown.count, 0, 'nothing waits on the person');
  const banked = bank.read(run.dir).questions.map((item) => item.id);
  for (const [question, shape] of zone5) assert.ok(banked.includes(answersLib.questionId(question, shape.kind || 'select')), `${question} is in the question bank`);
});

test('a fact the record does not hold, a check, a month card and a question past the card’s shape are none, and nothing of them is kept', async () => {
  const run = await started('dana-settle-none');
  const none = [asking(run, 'When can you start?', { kind: 'text' }), asking(run, 'What is 3 + 4?', { kind: 'text' }),
    asking(run, 'In which month of 2012 did you start as Administrative Assistant at Northwind Traders?', { kind: 'text', slot: 'role.3.start' }),
    asking(run, 'Are you willing to relocate to Mars?', { options: ['Maybe'] })];
  for (const body of none) {
    const answered = await post(body, asRun(run));
    assert.deepEqual([answered.code, answered.body], [200, { status: 'none' }], body.card.question);
  }
  const shapes = [{ ...asking(run, CITIZEN, { options: ['Yes', 'No'] }), extra: true }, { ...asking(run, CITIZEN), card: { ...asking(run, CITIZEN).card, options: Array(101).fill('Yes') } },
    { ...asking(run, CITIZEN), card: { ...asking(run, CITIZEN).card, value: 'Yes' } }, { ...asking(run, CITIZEN), attempt: '1' }];
  for (const body of shapes) assert.deepEqual((await post(body, asRun(run))).body, { status: 'none' }, JSON.stringify(Object.keys(body)));
  assert.deepEqual((await h.call('GET', '/answers-to-review', null, run.sub)).body.automatic, [], 'nothing was kept as answered');
});

test('what the person never gave is never answered: self-identification with no standing answer, and a written answer given for another job', async () => {
  const run = await started('dana-settle-never');
  const veteran = asking(run, 'Are you a protected veteran?', { options: ['I am a protected veteran', 'I am not a protected veteran', "I don't wish to answer"] });
  assert.deepEqual((await post(veteran, asRun(run))).body, { status: 'none' }, 'no decline on the person’s behalf');
  const essay = 'Tell us about your experience running an office for a growing team.';
  const saved = (jobs) => answersLib.saveReviewed(run.dir, { ids: [answersLib.questionId(essay, 'textarea')], text: essay,
    value: 'I ran the front office for 40 people.', key: kinds.key(essay), source: 'review', jobs });
  saved([8]);
  const body = asking(run, essay, { kind: 'textarea' });
  assert.deepEqual((await post(body, asRun(run))).body, { status: 'none' }, 'approved for another job only');
  saved([7]);
  assert.deepEqual((await post(body, asRun(run))).body, { status: 'answered', value: 'I ran the front office for 40 people.', rule: 'saved-answer' });
});

test('the person’s own answer in Saved answers comes before the record’s, and one given in Answers to review keeps that decision there', async () => {
  const run = await started('dana-settle-own');
  const id = answersLib.questionId(HEARD, 'select'), key = kinds.key(HEARD);
  answersLib.saveReviewed(run.dir, { ids: [id], text: HEARD, value: 'LinkedIn', key, source: 'review' });
  const file = path.join(run.dir, review.FILE);
  fs.writeFileSync(file, JSON.stringify({ version: 1, live: [], questions: [{ key, text: HEARD, kind: 'plain', options: SOURCES, ids: [id], state: 'answered',
    answer: { value: 'LinkedIn', how: 'own', at: new Date().toISOString(), roles: [] }, reuse: {}, draftAsked: null, firstSeen: new Date().toISOString(), lastSeen: new Date().toISOString() }] }));
  const answered = await post(asking(run, HEARD, { options: SOURCES }), asRun(run));
  assert.deepEqual(answered.body, { status: 'answered', value: 'LinkedIn', rule: 'saved-answer' }, 'the person’s own answer, not the record’s');
  const kept = review.read(run.dir).questions.find((item) => item.key === key);
  assert.deepEqual([kept.state, kept.answer.how, kept.answer.value], ['answered', 'own', 'LinkedIn'], 'the person’s decision stands');
});

test('the questions kept stay at most 200, and those answered from the record go first', async () => {
  const run = await started('dana-settle-bound'), at = new Date().toISOString();
  const entry = (n, state) => ({ key: kinds.key('Question number ' + n), text: 'Question number ' + n, kind: 'plain', options: [], ids: [], state,
    answer: state === 'answered' ? { value: 'Yes', how: 'record', source: 'record', rule: 'x', at, roles: [] } : null, reuse: {}, draftAsked: null, firstSeen: at, lastSeen: at });
  const questions = [entry(0, 'open'), ...Array.from({ length: review.MOST - 1 }, (_, n) => entry(n + 1, 'answered'))];
  fs.writeFileSync(path.join(run.dir, review.FILE), JSON.stringify({ version: 1, live: [], questions }));
  assert.equal(await review.answeredLive(run.dir, { text: CITIZEN, options: ['Yes', 'No'], ids: [] }, { value: 'Yes', rule: 'eligibility-citizen', source: 'record' }), true);
  const kept = review.read(run.dir).questions;
  assert.equal(kept.length, review.MOST);
  assert.ok(kept.some((item) => item.text === 'Question number 0' && item.state === 'open'), 'the open question is never pushed out');
  assert.ok(!kept.some((item) => item.text === 'Question number 1'), 'the oldest answered from the record went first');
  assert.ok(kept.some((item) => item.text === CITIZEN && item.answer.how === 'record'));
});

test('only the kernel’s own run of the person’s own run being filled in now, of that attempt, job and card, is answered; nothing logged holds an answer', async () => {
  const run = await started('dana-settle-route'), body = asking(run, CITIZEN, { options: ['Yes', 'No'] });
  const browser = await post(body, { 'x-test-person': run.sub });
  assert.deepEqual([browser.code, browser.body], [403, { error: 'Only Career’s own run of an application you approved asks Career for an answer from your record.', code: 'not_the_run' }]);
  assert.equal((await post(body, { 'x-test-person': run.sub, 'x-oshal-trigger': 'schedule' })).code, 403, 'another kind of kernel call is not the run');
  assert.equal((await post(body, { 'x-oshal-trigger': 'apply-run' })).code, 401, 'no person');
  const stranger = await post(body, { 'x-test-person': 'someone-else', 'x-oshal-trigger': 'apply-run' });
  assert.deepEqual([stranger.code, stranger.body], [200, { status: 'none' }], 'another person’s run is not this person’s');
  for (const other of [{ ...body, attempt: 2 }, { ...body, postingId: 8 }, asking(run, CITIZEN, { options: ['Yes', 'No'], card: 'apply-' + '0'.repeat(32) }),
    { ...body, intentId: '00000000-0000-4000-8000-000000000000' }]) {
    assert.deepEqual((await post(other, asRun(run))).body, { status: 'none' }, JSON.stringify([other.attempt, other.postingId, other.card.id, other.intentId]));
  }
  const notes = [], seen = await settle.answer(run.sub, run.dir, body, { profile: async () => ({}), posting: () => null, home: () => null, log: (note) => notes.push(note) });
  assert.equal(seen.status, 'answered');
  assert.deepEqual(notes, [{ run: run.id, attempt: 1, questionId: body.card.questionId, status: 'answered', rule: 'eligibility-citizen' }], 'the run, the question and the rule');
  assert.equal(JSON.stringify(notes).includes('"Yes"'), false, 'never the answer');
  for (const status of ['paused', 'stopped']) {
    runs.update(run.dir, run.id, { status });
    assert.deepEqual((await post(body, asRun(run))).body, { status: 'none' }, `a run ${status} is not being filled in now`);
  }
});
