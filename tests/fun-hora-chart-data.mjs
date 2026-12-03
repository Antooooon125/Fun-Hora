import {arudhaSign, charaSignOrder, charaDuration, dashaStartMs, resolveCharaLord, DASHA_YEAR_MS, yoginiDasha} from "../chart-data.mjs";
import assert from 'node:assert/strict';
import { BODY_KEYS, displayBirthDate, longitudeParts, parseBirthDate, parseBirthTime, resolveBirthTime, validateChart } from '../chart-data.mjs';

assert.equal(parseBirthDate('29/02/2024'), '2024-02-29');
assert.equal(displayBirthDate('1990-12-31'), '31/12/1990');
assert.throws(() => parseBirthDate('29/02/2023'), /valid birth date/);
assert.throws(() => parseBirthDate('2024-02-29'), /DD\/MM\/YYYY/);

assert.equal(parseBirthTime('18:30'), '18:30');
assert.equal(parseBirthTime('8:05'), '08:05');
assert.equal(parseBirthTime('00:00'), '00:00');
assert.throws(() => parseBirthTime('24:00'), /24-hour/);
assert.throws(() => parseBirthTime('12:60'), /24-hour/);
assert.throws(() => parseBirthTime('6:30 PM'), /24-hour/);

const finalArc = longitudeParts(29 + 59 / 60 + 45 / 3600);
assert.equal(finalArc.sign, 0);
assert.equal(finalArc.min, 59);
assert(longitudeParts(0.5 - 1 / 3600).degreesInSign < 0.5);
assert.equal(longitudeParts(30).sign, 1);

assert.deepEqual(resolveBirthTime('2024-01-15', '06:30', 'Asia/Bangkok'), [
  {offset: 7, utc: '2024-01-14T23:30:00.000Z'}
]);
assert.deepEqual(resolveBirthTime('2024-07-15', '12:00', 'America/New_York'), [
  {offset: -4, utc: '2024-07-15T16:00:00.000Z'}
]);
assert.deepEqual(resolveBirthTime('2024-11-03', '01:30', 'America/New_York'), [
  {offset: -4, utc: '2024-11-03T05:30:00.000Z'},
  {offset: -5, utc: '2024-11-03T06:30:00.000Z'}
]);
assert.deepEqual(resolveBirthTime('2024-03-10', '02:30', 'America/New_York'), []);
assert.deepEqual(resolveBirthTime('2024-01-15', '06:30', '', 5.75), [
  {offset: 5.75, utc: '2024-01-15T00:45:00.000Z'}
]);
assert.throws(() => resolveBirthTime('2024-02-30', '06:30', 'UTC'), /valid birth date/);
assert.throws(() => resolveBirthTime('2024-02-29', '06:30', 'Wrong/Zone'), /IANA/);

const legacy = {
  name: '', subtitle: 'Sample chart', location: 'Bangkok',
  birthDate: '1990-01-15', birthTime: '06:30', tz: 7, lat: 13.7563, lon: 100.5018, weekday: 1,
  bodies: BODY_KEYS.map(key => ({key, label: key, thNum: key, sign: 0, deg: 0, min: 0, motion: '', note: ''}))
};
assert.deepEqual(validateChart(legacy).bodies, legacy.bodies);
const chart = {
  ...legacy, schemaVersion: 2,
  settings: {
    utc: '1990-01-14T23:30:00.000Z', timeZone: 'Asia/Bangkok', appVersion: '4.2', engineVersion: '0.7.0',
    ayan: 23.7, ayanMode: 'lahiri', nodeMode: 'mean', chartStyle: 'thai_square', d2Mode: 'kashinatha', karakaMode: '8'
  },
  bodies: legacy.bodies.map(body => ({ ...body, longitude: 0.001 }))
};
assert.deepEqual(validateChart(JSON.parse(JSON.stringify(chart))), chart);
assert.throws(() => validateChart({ ...legacy, bodies: [] }), /Invalid Fun-Hora chart/);
assert.throws(() => validateChart({ ...chart, settings: { ...chart.settings, nodeMode: 'unknown' } }), /Invalid Fun-Hora chart/);
console.log('Verified precision boundaries, historical time zones, DST overlap and gap, and legacy and v4.2 chart files.');

// Expected signs are worked independently from BPHS 29.2–5.
// Aries with Gemini lord projects to Leo. The first and seventh projections use the exceptions.
assert.equal(arudhaSign(0, 2), 4);
assert.equal(arudhaSign(0, 0), 9);
assert.equal(arudhaSign(0, 3), 3);
assert.equal(arudhaSign(0, 6), 9);
assert.equal(arudhaSign(0, 9), 3);
assert.equal(arudhaSign(11, 1), 3);

// Hand-worked cases for the Fun-Hora Chara profile and each co-lord tie-break.
assert.deepEqual(charaSignOrder(0), [0,1,2,3,4,5,6,7,8,9,10,11]);
assert.deepEqual(charaSignOrder(9), [9,8,7,6,5,4,3,2,1,0,11,10]);
assert.equal(charaDuration(0, 4, false, false), 4);
assert.equal(charaDuration(9, 3, false, false), 6);
assert.equal(charaDuration(5, 8, true, false), 10);
assert.equal(charaDuration(0, 1, false, true), 1);
assert.equal(charaDuration(0, 0, false, false), 12);
const mars = {key:'Mars', sign:0, conjunctions:0, dignified:false, arc:10};
const ketu = {key:'Ketu', sign:1, conjunctions:0, dignified:false, arc:10};
const winner = (first, second) => resolveCharaLord(7, first, second, 'Scorpio').winner;
assert.equal(winner({...mars, sign:7}, ketu), 'Ketu');
assert.equal(winner(mars, {...ketu, sign:7}), 'Mars');
assert.equal(winner({...mars, dignified:true}, {...ketu, conjunctions:1}), 'Ketu');
assert.equal(winner(mars, {...ketu, dignified:true}), 'Ketu');
assert.equal(winner(mars, {...ketu, arc:11}), 'Ketu');
assert.equal(winner(mars, ketu), 'Mars');
assert.match(resolveCharaLord(7, mars, ketu, 'Scorpio').reason, /equal arcs/);

assert.equal(dashaStartMs(legacy), Date.parse('1990-01-15T00:00:00Z'));
assert.equal(dashaStartMs({...chart, dashaAnchor:'birth-instant'}), Date.parse('1990-01-14T23:30:00Z'));
assert.equal(dashaStartMs({...legacy, dashaAnchor:'birth-instant'}), Date.parse('1990-01-14T23:30:00Z'));
assert.throws(() => validateChart({...chart, dashaAnchor:'unknown'}), /Invalid Fun-Hora chart/);
const mismatched = validateChart({...chart, bodies:chart.bodies.map(body=>({...body, longitude:45.5}))});
assert.deepEqual([mismatched.bodies[0].sign,mismatched.bodies[0].deg,mismatched.bodies[0].min], [1,15,30]);
assert.equal(mismatched.bodies[0].longitude,45.5);
console.log('Verified dasha clocks, matched import positions, Arudha exceptions, and Chara convention fixtures.');

// Ashwini is 1 and starts Bhramari, Bharani starts Bhadrika, and a zero remainder is Sankata.
const epoch = Date.parse('2000-01-01T00:00:00Z');
for (const [number, name, years] of [[1, 'Bhramari', 4], [2, 'Bhadrika', 5], [3, 'Ulka', 6], [5, 'Sankata', 8], [6, 'Mangala', 1], [27, 'Ulka', 6]]) {
  const result = yoginiDasha((number - 1) * 360 / 27, epoch);
  assert.equal(result.nakshatra, number - 1);
  assert.equal(result.periods[0].yogini.name, name);
  assert.equal(result.birthBalanceYears, years);
  assert.equal(result.periods[0].endMs, epoch + years * DASHA_YEAR_MS);
}
for (let index = 1; index < 27; index++) {
  const boundary = index * 360 / 27;
  assert.equal(yoginiDasha(boundary - 1e-8, epoch).nakshatra, index - 1);
  assert.equal(yoginiDasha(boundary, epoch).nakshatra, index);
  assert.equal(yoginiDasha(boundary + 1e-8, epoch).nakshatra, index);
}
assert.equal(yoginiDasha(359.999999, epoch).nakshatra, 26);

// A full Ulka period starts with its own six-weight Antardasha, lasting one year.
const fullUlka = yoginiDasha(2 * 360 / 27, epoch).periods[0];
assert.equal(fullUlka.subperiods[0].yogini.name, 'Ulka');
assert.equal(fullUlka.subperiods[0].endMs - epoch, DASHA_YEAR_MS);
assert.equal(fullUlka.subperiods.length, 8);
assert.deepEqual(fullUlka.subperiods[0].pratyantardashas.map(period => period.yogini.name),
  ['Ulka', 'Siddha', 'Sankata', 'Mangala', 'Pingala', 'Dhanya', 'Bhramari', 'Bhadrika']);
assert.equal(fullUlka.subperiods[0].pratyantardashas[0].endMs, epoch + DASHA_YEAR_MS / 6);

const midAntardasha = yoginiDasha((2 + 0.5 / 6) * 360 / 27, epoch).periods[0].subperiods[0];
assert.equal(midAntardasha.yogini.name, 'Ulka');
assert.equal(midAntardasha.pratyantardashas[0].yogini.name, 'Sankata');
assert.equal(midAntardasha.pratyantardashas[0].startMs, epoch);
assert.equal(midAntardasha.pratyantardashas[0].endMs, epoch + Math.round(DASHA_YEAR_MS / 12));

// Moon halfway through Krittika leaves three years of Ulka. Only unfinished subperiods appear.
const halfUlka = yoginiDasha(2.5 * 360 / 27, epoch);
assert(Math.abs(halfUlka.birthBalanceYears - 3) < 1e-12);
assert.deepEqual(halfUlka.periods[0].subperiods.map(p => p.yogini.name),
  ['Sankata', 'Mangala', 'Pingala', 'Dhanya', 'Bhramari', 'Bhadrika']);
assert.equal(halfUlka.periods[0].subperiods[0].startMs, epoch);
assert.equal(halfUlka.periods[0].endMs, epoch + 3 * DASHA_YEAR_MS);
assert.equal(halfUlka.periods[8].yogini.name, 'Ulka');
assert.equal(halfUlka.periods[8].startMs, epoch + 33 * DASHA_YEAR_MS);
for (const [index, period] of halfUlka.periods.entries()) {
  if (index > 0) assert.equal(period.startMs, halfUlka.periods[index - 1].endMs);
  assert.equal(period.startMs, period.subperiods[0].startMs);
  assert.equal(period.endMs, period.subperiods.at(-1).endMs);
  for (let sub = 1; sub < period.subperiods.length; sub++) {
    assert.equal(period.subperiods[sub].startMs, period.subperiods[sub - 1].endMs);
  }
  for (const sub of period.subperiods) {
    const parts = sub.pratyantardashas;
    assert.equal(parts[0].startMs, sub.startMs);
    assert.equal(parts.at(-1).endMs, sub.endMs);
    for (let i = 1; i < parts.length; i++) assert.equal(parts[i].startMs, parts[i - 1].endMs);
  }
}
assert.equal(yoginiDasha(37.8, epoch + 27300000).periods[0].endMs -
  yoginiDasha(37.8, epoch).periods[0].endMs, 27300000);
console.log('Verified Yogini starting-lord mapping, nakshatra boundaries, weighted subperiods, birth clipping, and cycle continuity.');
