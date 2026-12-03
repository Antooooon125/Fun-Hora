export const BODY_KEYS = ['Lagna', 'Sun', 'Moon', 'Mars', 'Mercury', 'Jupiter', 'Venus', 'Saturn', 'Rahu', 'Ketu'];
export const APP_VERSION = '4.6.1';
export const ENGINE_VERSION = '0.7.0';

const HOUR = 3600000;
const DATE_TIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/;
const SETTINGS = {
  ayanMode: ['lahiri', 'suriyayart', 'suriyayatra', 'kp', 'raman'],
  nodeMode: ['true', 'mean'],
  chartStyle: ['thai_round', 'thai_square'],
  d2Mode: ['parashari', 'kashinatha', 'parivritti'],
  karakaMode: ['7', '8']
};

export function longitudeParts(longitude) {
  const sign = Math.floor(longitude / 30);
  const degreesInSign = longitude - sign * 30;
  const deg = Math.floor(degreesInSign);
  const min = Math.min(59, Math.floor((degreesInSign - deg) * 60 + 1e-9));
  return {sign, deg, min, degreesInSign};
}

function civilTimestamp(date, time) {
  const iso = date + 'T' + time;
  const timestamp = Date.parse(iso + ':00Z');
  if (!DATE_TIME.test(iso) || !Number.isFinite(timestamp) ||
      new Date(timestamp).toISOString().slice(0, 16) !== iso) {
    throw new Error('Enter a valid birth date and local time.');
  }
  return timestamp;
}

export function parseBirthDate(input) {
  const match = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(input.trim());
  if (!match) throw new Error('Enter the birth date as DD/MM/YYYY.');
  const [, day, month, year] = match;
  const iso = year + '-' + month + '-' + day;
  civilTimestamp(iso, '00:00');
  return iso;
}

export function displayBirthDate(iso) {
  return iso.split('-').reverse().join('/');
}

export function formatBirthTimeInput(input) {
  return input.replace(/^(\d{2})::(\d{0,2})$/, '$1:$2').replace(/^([01]\d|2[0-3])(\d{0,2})$/, '$1:$2');
}

export function parseBirthTime(input) {
  const match = /^(\d{1,2}):(\d{2})$/.exec(formatBirthTimeInput(input.trim()));
  if (!match || Number(match[1]) > 23 || Number(match[2]) > 59) {
    throw new Error('Enter a 24-hour birth time from 00:00 to 23:59.');
  }
  return match[1].padStart(2, '0') + ':' + match[2];
}

export function resolveBirthTime(date, time, zone, manualOffset) {
  const wallTime = civilTimestamp(date, time);
  if (!zone) {
    if (!Number.isFinite(manualOffset) || Math.abs(manualOffset) > 14) {
      throw new Error('Enter a UTC offset between -14 and +14 hours.');
    }
    return [{offset: manualOffset, utc: new Date(wallTime - manualOffset * HOUR).toISOString()}];
  }

  let formatter;
  try {
    formatter = new Intl.DateTimeFormat('en-GB', {
      timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23'
    });
  } catch {
    throw new Error('Choose an IANA time zone or leave it blank to enter an offset.');
  }
  const offsetAt = instant => {
    const parts = Object.fromEntries(formatter.formatToParts(instant).map(({type, value}) => [type, value]));
    const date = parts.year.padStart(4, '0') + '-' + parts.month + '-' + parts.day;
    const time = parts.hour + ':' + parts.minute + ':' + parts.second;
    return (Date.parse(date + 'T' + time + 'Z') - instant) / HOUR;
  };
  const offsets = new Set();
  for (let hours = -36; hours <= 36; hours += 6) offsets.add(offsetAt(wallTime + hours * HOUR));
  return [...offsets]
    .map(offset => ({offset, instant: wallTime - Math.round(offset * HOUR)}))
    .filter(({instant, offset}) => offsetAt(instant) === offset)
    .sort((a, b) => a.instant - b.instant)
    .map(({offset, instant}) => ({offset, utc: new Date(instant).toISOString()}));
}

export function dashaStartMs(chart) {
  if (chart.dashaAnchor === 'birth-instant') {
    const utc = Date.parse(chart.settings?.utc);
    if (Number.isFinite(utc)) return utc;
    return civilTimestamp(chart.birthDate, chart.birthTime) - Math.round(chart.tz * HOUR);
  }
  return civilTimestamp(chart.birthDate, '00:00');
}

export const DASHA_YEAR_MS = 365.2425 * 24 * HOUR;

const YOGINIS = [
  {name: 'Mangala', lord: 'Moon', years: 1},
  {name: 'Pingala', lord: 'Sun', years: 2},
  {name: 'Dhanya', lord: 'Jupiter', years: 3},
  {name: 'Bhramari', lord: 'Mars', years: 4},
  {name: 'Bhadrika', lord: 'Mercury', years: 5},
  {name: 'Ulka', lord: 'Saturn', years: 6},
  {name: 'Siddha', lord: 'Venus', years: 7},
  {name: 'Sankata', lord: 'Rahu', years: 8}
];
const YOGINI_CYCLE_YEARS = 36;

export function yoginiDasha(moonLongitude, birthMs) {
  // Use each nakshatra's exact 360° / 27 interval, counting Ashwini as 1.
  let nakshatra = Math.min(26, Math.floor(moonLongitude * 27 / 360));
  if (nakshatra > 0 && moonLongitude < nakshatra * 360 / 27) nakshatra--;
  if (nakshatra < 26 && moonLongitude >= (nakshatra + 1) * 360 / 27) nakshatra++;
  const elapsedFraction = (moonLongitude - nakshatra * 360 / 27) * 27 / 360;
  // Remainder 1 means Mangala; remainder 0 means Sankata.
  const first = (nakshatra + 3) % YOGINIS.length;
  const elapsedYears = YOGINIS[first].years * elapsedFraction;
  const timeAt = years => birthMs + Math.round((years - elapsedYears) * DASHA_YEAR_MS);

  let yearsFromCycleStart = 0;
  const periods = [];
  // Four passes provide complete selectable periods through at least age 120.
  for (let step = 0; step < 4 * YOGINIS.length; step++) {
    const index = (first + step) % YOGINIS.length;
    const yogini = YOGINIS[index];
    const startMs = Math.max(birthMs, timeAt(yearsFromCycleStart));
    const endMs = timeAt(yearsFromCycleStart + yogini.years);
    const subperiods = [];
    let weight = 0;
    let subStartMs = startMs;
    for (let sub = 0; sub < YOGINIS.length; sub++) {
      const rulerIndex = (index + sub) % YOGINIS.length;
      const ruler = YOGINIS[rulerIndex];
      const fullSubStart = yearsFromCycleStart + yogini.years * weight / YOGINI_CYCLE_YEARS;
      weight += ruler.years;
      const subEndMs = timeAt(yearsFromCycleStart + yogini.years * weight / YOGINI_CYCLE_YEARS);
      if (subEndMs > subStartMs) {
        const pratyantardashas = [];
        const fullSubYears = yogini.years * ruler.years / YOGINI_CYCLE_YEARS;
        let thirdWeight = 0;
        let thirdStartMs = subStartMs;
        for (let third = 0; third < YOGINIS.length; third++) {
          const thirdRuler = YOGINIS[(rulerIndex + third) % YOGINIS.length];
          thirdWeight += thirdRuler.years;
          const thirdEndMs = thirdWeight === YOGINI_CYCLE_YEARS ? subEndMs
            : timeAt(fullSubStart + fullSubYears * thirdWeight / YOGINI_CYCLE_YEARS);
          if (thirdEndMs > thirdStartMs) {
            pratyantardashas.push({yogini: thirdRuler, startMs: thirdStartMs, endMs: thirdEndMs});
            thirdStartMs = thirdEndMs;
          }
        }
        subperiods.push({yogini: ruler, startMs: subStartMs, endMs: subEndMs, pratyantardashas});
        subStartMs = subEndMs;
      }
    }
    if (endMs > startMs) periods.push({yogini, startMs, endMs, subperiods});
    yearsFromCycleStart += yogini.years;
  }
  return {nakshatra, birthYogini: YOGINIS[first], birthBalanceYears: YOGINIS[first].years - elapsedYears, periods};
}

const mod12 = n => (n + 12) % 12;
const savya = sign => [0, 1, 2, 6, 7, 8].includes(sign);

export function arudhaSign(sign, lordSign) {
  const reflected = mod12(lordSign + mod12(lordSign - sign));
  if (reflected === sign) return mod12(sign + 9);
  if (reflected === mod12(sign + 6)) return mod12(sign + 3);
  return reflected;
}

export function resolveCharaLord(sign, first, second, signName) {
  if ((first.sign === sign) !== (second.sign === sign)) {
    const [occupant, alternate] = first.sign === sign ? [first, second] : [second, first];
    return {winner: alternate.key, reason: `${occupant.key} occupies own sign ${signName}; ${alternate.key} rules`};
  }
  if (first.conjunctions !== second.conjunctions) {
    const [more, fewer] = first.conjunctions > second.conjunctions ? [first, second] : [second, first];
    return {winner: more.key, reason: `${more.key} has more conjunctions (${more.conjunctions} vs ${fewer.conjunctions})`};
  }
  if (first.dignified !== second.dignified) {
    const winner = first.dignified ? first.key : second.key;
    return {winner, reason: `${winner} holds higher dignity`};
  }
  const higher = first.arc >= second.arc ? first : second;
  const reason = first.arc === second.arc ? 'equal arcs; primary lord breaks the tie' : `greater degree arc (${higher.arc.toFixed(2)}°)`;
  return {winner: higher.key, reason: `${higher.key}: ${reason}`};
}

export function charaSignOrder(lagna) {
  const increment = savya(mod12(lagna + 8)) ? 1 : -1;
  return Array.from({length: 12}, (_, i) => mod12(lagna + increment * i));
}

export function charaDuration(sign, lordSign, exalted, debilitated) {
  const years = (savya(sign) ? mod12(lordSign - sign) : mod12(sign - lordSign)) || 12;
  return Math.max(1, Math.min(12, years + Number(exalted) - Number(debilitated)));
}

export function validateChart(chart) {
  const fail = () => { throw new Error('Invalid Fun-Hora chart file.'); };
  const integer = (value, min, max) => Number.isInteger(value) && value >= min && value <= max;
  if (!chart || ![undefined, 1, 2].includes(chart.schemaVersion) ||
      (chart.dashaAnchor !== undefined && !['birth-date', 'birth-instant'].includes(chart.dashaAnchor)) ||
      !Array.isArray(chart.bodies) || chart.bodies.length !== BODY_KEYS.length + (chart.settings?.ayanMode === "suriyayatra" ? 1 : 0) ||
      !integer(chart.weekday, 0, 6) || !Number.isFinite(chart.tz) || Math.abs(chart.tz) > 24 ||
      !Number.isFinite(chart.lat) || Math.abs(chart.lat) > 90 ||
      !Number.isFinite(chart.lon) || Math.abs(chart.lon) > 180 ||
      ![chart.name, chart.subtitle, chart.location].every(value => typeof value === 'string')) fail();
  civilTimestamp(chart.birthDate, chart.birthTime);

  const keys = chart.settings?.ayanMode === "suriyayatra" ? [...BODY_KEYS, "Uranus"] : BODY_KEYS;
  const bodies = keys.map(key => {
    const body = chart.bodies.find(entry => entry?.key === key);
    if (!body || !integer(body.sign, 0, 11) || !integer(body.deg, 0, 29) ||
        !integer(body.min, 0, 59) ||
        ![body.label, body.thNum, body.motion, body.note].every(value => typeof value === 'string')) fail();
    if (body.longitude === undefined) return body;
    if (!Number.isFinite(body.longitude) || body.longitude < 0 || body.longitude >= 360) fail();
    const {sign, deg, min} = longitudeParts(body.longitude);
    return {...body, sign, deg, min};
  });

  const lagnas = chart.specialLagnas;
  if (lagnas !== undefined && lagnas !== null &&
      (![lagnas.hora, lagnas.ghati].every(value => Number.isFinite(value) && value >= 0 && value < 360) ||
       typeof lagnas.sunriseUtc !== 'string' || !Number.isFinite(Date.parse(lagnas.sunriseUtc)))) fail();

  let settings;
  if (chart.settings !== undefined) {
    settings = chart.settings;
    if (!settings || !Object.entries(SETTINGS).every(([key, values]) => values.includes(settings[key])) ||
        !['appVersion', 'engineVersion', 'timeZone', 'utc'].every(key => typeof settings[key] === 'string') ||
        !Number.isFinite(Date.parse(settings.utc)) ||
        (settings.ayanMode === "suriyayatra" ? settings.ayan !== null : !Number.isFinite(settings.ayan))) fail();
  }
  return { ...chart, bodies, settings };
}
