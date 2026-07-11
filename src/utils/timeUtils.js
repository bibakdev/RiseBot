// src/utils/timeUtils.js
export function getTehranTime() {
  const now = new Date();
  const fullFormatter = new Intl.DateTimeFormat('fa-IR', {
    timeZone: 'Asia/Tehran',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false
  });
  const timeFormatter = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Tehran',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false
  });
  const dateFormatter = new Intl.DateTimeFormat('fa-IR', {
    timeZone: 'Asia/Tehran',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  });

  return {
    iso: now.toISOString(),
    formatted: fullFormatter.format(now),
    timeOnly: timeFormatter.format(now),
    dateOnly: dateFormatter.format(now)
  };
}

export function timeToCron(timeStr) {
  const [hour, minute] = timeStr.split(':');
  return `${parseInt(minute)} ${parseInt(hour)} * * *`;
}

export function cronToTimeDisplay(cronStr) {
  if (!cronStr) return '---';
  const parts = cronStr.split(' ');
  const min = parts[0].toString().padStart(2, '0');
  const hour = parts[1].toString().padStart(2, '0');
  return `${hour}:${min}`;
}

export function getTodayHeader() {
  const now = new Date();
  const weekday = new Intl.DateTimeFormat('fa-IR', {
    timeZone: 'Asia/Tehran',
    weekday: 'long'
  }).format(now);
  const date = new Intl.DateTimeFormat('fa-IR', {
    timeZone: 'Asia/Tehran',
    calendar: 'persian',
    year: 'numeric',
    month: 'numeric',
    day: 'numeric'
  }).format(now);
  return `${weekday} ${date}`;
}
