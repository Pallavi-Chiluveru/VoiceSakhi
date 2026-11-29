const DAY_MS = 24 * 60 * 60 * 1000;

function formatKolkataDate(date = new Date()) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(date);
  const values = Object.fromEntries(parts.map(({ type, value }) => [type, value]));
  return `${values.year}-${values.month}-${values.day}`;
}

function kolkataDayStart(dateString) {
  return new Date(`${dateString}T00:00:00.000+05:30`);
}

function addCalendarDays(dateString, days) {
  const day = new Date(`${dateString}T00:00:00.000Z`);
  day.setUTCDate(day.getUTCDate() + days);
  return day.toISOString().slice(0, 10);
}

function getKolkataDayRange(date = new Date()) {
  const dateString = formatKolkataDate(date);
  return { start: kolkataDayStart(dateString), end: kolkataDayStart(addCalendarDays(dateString, 1)) };
}

function isValidDateString(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

module.exports = { DAY_MS, formatKolkataDate, kolkataDayStart, addCalendarDays, getKolkataDayRange, isValidDateString };
