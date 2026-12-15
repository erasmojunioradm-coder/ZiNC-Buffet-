import { APP_INFO } from './constants.js';
import { AppError, ErrorCode } from './errors.js';

export const APP_TIMEZONE = APP_INFO.timezone;

export function toUtcDate(input: Date | string): Date {
  let date: Date;
  if (input instanceof Date) {
    date = new Date(input.getTime());
  } else {
    const trimmed = input.trim();
    date = /^\d{4}-\d{2}-\d{2}$/.test(trimmed)
      ? new Date(`${trimmed}T15:00:00.000Z`)
      : new Date(input);
  }
  if (Number.isNaN(date.getTime())) {
    throw new AppError(ErrorCode.VALIDATION_ERROR, `Data inválida: "${String(input)}".`);
  }
  return date;
}

export function nowUtcIso(): string {
  return new Date().toISOString();
}

const dateFormatter = new Intl.DateTimeFormat(APP_INFO.locale, {
  timeZone: APP_TIMEZONE,
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
});

const dateTimeFormatter = new Intl.DateTimeFormat(APP_INFO.locale, {
  timeZone: APP_TIMEZONE,
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
});

const timeFormatter = new Intl.DateTimeFormat(APP_INFO.locale, {
  timeZone: APP_TIMEZONE,
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
});

export function formatDateBR(input: Date | string): string {
  return dateFormatter.format(toUtcDate(input));
}

export function formatDateTimeBR(input: Date | string): string {
  return dateTimeFormatter.format(toUtcDate(input)).replace(',', '');
}

export function formatTimeBR(input: Date | string): string {
  return timeFormatter.format(toUtcDate(input));
}

export function getSaoPauloDateKey(input: Date | string = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: APP_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(toUtcDate(input));

  const year = parts.find((p) => p.type === 'year')?.value ?? '0000';
  const month = parts.find((p) => p.type === 'month')?.value ?? '00';
  const day = parts.find((p) => p.type === 'day')?.value ?? '00';
  return `${year}-${month}-${day}`;
}
