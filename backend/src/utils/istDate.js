export function getIstDateString(date = new Date()) {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).format(new Date(date));
}

export function getIstDayRange(dateStr) {
  const key = dateStr || getIstDateString();
  return {
    key,
    start: new Date(`${key}T00:00:00.000+05:30`),
    end: new Date(`${key}T23:59:59.999+05:30`)
  };
}

export function parseIstDateInput(value) {
  if (!value) return new Date();
  const str = String(value).trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(str)) {
    return new Date(`${str}T12:00:00.000+05:30`);
  }
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?$/.test(str)) {
    return new Date(`${str}+05:30`);
  }
  const d = new Date(str);
  return isNaN(d.getTime()) ? new Date() : d;
}

export function isFutureIstDate(dateObj) {
  const { end } = getIstDayRange();
  return new Date(dateObj).getTime() > end.getTime();
}
