const HOURS_IN_DAY = 24;
const MINUTES_IN_HOUR = 60;
const MINUTES_IN_DAY = HOURS_IN_DAY * MINUTES_IN_HOUR;

function pad(value: number): string {
  return String(value).padStart(2, '0');
}

export function getDateKey(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function getMinutesSinceMidnight(date: Date): number {
  return date.getHours() * MINUTES_IN_HOUR + date.getMinutes();
}

export function formatTime(totalMinutes: number): string {
  const normalizedMinutes = ((totalMinutes % MINUTES_IN_DAY) + MINUTES_IN_DAY) % MINUTES_IN_DAY;
  const hours = Math.floor(normalizedMinutes / MINUTES_IN_HOUR);
  const minutes = normalizedMinutes % MINUTES_IN_HOUR;
  return `${pad(hours)}:${pad(minutes)}`;
}

export function minutesToHourMinute(totalMinutes: number): { hour: number; minute: number } {
  const normalizedMinutes = ((totalMinutes % MINUTES_IN_DAY) + MINUTES_IN_DAY) % MINUTES_IN_DAY;
  return {
    hour: Math.floor(normalizedMinutes / MINUTES_IN_HOUR),
    minute: normalizedMinutes % MINUTES_IN_HOUR,
  };
}

export function shiftMinutes(totalMinutes: number, deltaMinutes: number): number {
  return ((totalMinutes + deltaMinutes) % MINUTES_IN_DAY + MINUTES_IN_DAY) % MINUTES_IN_DAY;
}

export function isScheduleValid(startMinutes: number, endMinutes: number): boolean {
  return endMinutes > startMinutes;
}

export function formatDuration(totalMinutes: number): string {
  if (totalMinutes <= 0) {
    return '0 мин';
  }

  const hours = Math.floor(totalMinutes / MINUTES_IN_HOUR);
  const minutes = totalMinutes % MINUTES_IN_HOUR;

  if (hours === 0) {
    return `${minutes} мин`;
  }

  if (minutes === 0) {
    return `${hours} ч`;
  }

  return `${hours} ч ${minutes} мин`;
}

export function formatFullDate(date: Date): string {
  return new Intl.DateTimeFormat('ru-RU', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  }).format(date);
}

export function formatShortDateFromKey(dateKey: string): string {
  const [year, month, day] = dateKey.split('-').map(Number);
  const date = new Date(year, (month ?? 1) - 1, day ?? 1);
  return new Intl.DateTimeFormat('ru-RU', {
    day: 'numeric',
    month: 'short',
  }).format(date);
}

export function addDays(date: Date, days: number): Date {
  const nextDate = new Date(date);
  nextDate.setDate(nextDate.getDate() + days);
  return nextDate;
}

export function dateAtMinutes(date: Date, totalMinutes: number): Date {
  const nextDate = new Date(date);
  const hours = Math.floor(totalMinutes / MINUTES_IN_HOUR);
  const minutes = totalMinutes % MINUTES_IN_HOUR;
  nextDate.setHours(hours, minutes, 0, 0);
  return nextDate;
}
