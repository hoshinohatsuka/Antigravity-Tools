import { describe, expect, it } from 'vitest';
import { parseCalendar, parseDuration, resolveZone } from '../src/assistant/ical';
import { maskCalendarUrl, sanitizeAssistant } from '../src/assistant/model';

const wrapCal = (events: string) =>
  `BEGIN:VCALENDAR\r\nVERSION:2.0\r\n${events}\r\nEND:VCALENDAR`;

describe('Slice P3 iCal hardening & assistant sanitization', () => {
  it('enforces GLOBAL_MAX_OCCURRENCES across multiple daily recurring events', () => {
    const blocks: string[] = [];
    for (let i = 0; i < 40; i++) {
      blocks.push(
        `BEGIN:VEVENT\r\nUID:e${i}\r\nDTSTART:20250101T090000Z\r\nDURATION:PT15M\r\nRRULE:FREQ=DAILY;COUNT=2000\r\nSUMMARY:Ev ${i}\r\nEND:VEVENT`,
      );
    }
    const from = Date.UTC(2025, 0, 1);
    const to = Date.UTC(2031, 0, 1);
    const out = parseCalendar(wrapCal(blocks.join('\r\n')), from, to);
    expect(out.length).toBeLessThanOrEqual(20_000);
    expect(out.length).toBe(20_000);
  });

  it('prunes STATUS:CANCELLED master events before expanding RRULE', () => {
    const ics = wrapCal(
      [
        'BEGIN:VEVENT',
        'UID:cancelled-series',
        'DTSTART:20260101T100000Z',
        'DURATION:PT1H',
        'STATUS:CANCELLED',
        'RRULE:FREQ=DAILY;COUNT=500',
        'SUMMARY:Cancelled Meeting',
        'END:VEVENT',
      ].join('\r\n'),
    );
    const out = parseCalendar(ics, Date.UTC(2026, 0, 1), Date.UTC(2026, 1, 1));
    expect(out).toHaveLength(0);
  });

  it('supports BYSETPOS and WKST in RRULE expansion', () => {
    const ics = wrapCal(
      [
        'BEGIN:VEVENT',
        'UID:last-weekday',
        'DTSTART:20260101T090000Z',
        'DURATION:PT30M',
        'RRULE:FREQ=MONTHLY;BYDAY=MO,TU,WE,TH,FR;BYSETPOS=-1;COUNT=3',
        'SUMMARY:Month End Close',
        'END:VEVENT',
        'BEGIN:VEVENT',
        'UID:wkst-su',
        'DTSTART:20260109T100000Z',
        'DURATION:PT30M',
        'RRULE:FREQ=WEEKLY;INTERVAL=2;WKST=SU;BYDAY=SU,FR;COUNT=4',
        'SUMMARY:Sunday Start Week',
        'END:VEVENT',
      ].join('\r\n'),
    );
    const out = parseCalendar(ics, Date.UTC(2026, 0, 1), Date.UTC(2026, 3, 1));
    const endDates = out.filter((e) => e.uid === 'last-weekday').map((e) => new Date(e.start).toISOString().slice(0, 10));
    expect(endDates).toContain('2026-01-30');
    expect(endDates).toContain('2026-02-27');
    const wkstDates = out.filter((e) => e.uid === 'wkst-su').map((e) => new Date(e.start).toISOString().slice(0, 10));
    expect(wkstDates).toEqual(['2026-01-09', '2026-01-18', '2026-01-23', '2026-02-01']);
  });

  it('resolves 3-part IANA TZIDs, /UTC, Etc/GMT+-12, and Windows TZ aliases', () => {
    expect(resolveZone('/citadel.org/20260101_1/America/Argentina/Buenos_Aires')).toBe('America/Argentina/Buenos_Aires');
    expect(resolveZone('/UTC')).toBe('utc');
    expect(resolveZone('(UTC+12:00) Auckland')).toBe('Etc/GMT-12');
    expect(resolveZone('(UTC-12:00) International Date Line West')).toBe('Etc/GMT+12');
    expect(resolveZone('Hong Kong Standard Time')).toBe('Asia/Hong_Kong');
    expect(resolveZone('SE Asia Standard Time')).toBe('Asia/Bangkok');
  });

  it('rejects bare P / +P / PT duration strings', () => {
    expect(parseDuration('P')).toBeNull();
    expect(parseDuration('+P')).toBeNull();
    expect(parseDuration('PT')).toBeNull();
    expect(parseDuration('-PT')).toBeNull();
    expect(parseDuration('PT15M')).toBe(15 * 60 * 1000);
  });

  it('applies DTSTART TZID to floating UNTIL and survives mismatched END tags', () => {
    const ics = wrapCal(
      [
        'BEGIN:VEVENT',
        'UID:until-tz',
        'DTSTART;TZID=Asia/Tokyo:20260110T090000',
        'DURATION:PT1H',
        'RRULE:FREQ=DAILY;UNTIL=20260111T090000',
        'BEGIN:VALARM',
        'TRIGGER:-PT10M',
        'END:BOGUS',
        'END:VALARM',
        'SUMMARY:Tokyo Sync',
        'END:VEVENT',
        'BEGIN:VEVENT',
        'UID:after-malformed',
        'DTSTART:20260112T080000Z',
        'DURATION:PT30M',
        'SUMMARY:Follow Up',
        'END:VEVENT',
      ].join('\r\n'),
    );
    const out = parseCalendar(ics, Date.UTC(2026, 0, 9), Date.UTC(2026, 0, 15));
    expect(out.filter((e) => e.uid === 'until-tz')).toHaveLength(2);
    expect(out.some((e) => e.uid === 'after-malformed')).toBe(true);
  });

  it('masks path-embedded tokens and query secrets in calendar URLs', () => {
    const googlePrivate = 'https://calendar.google.com/calendar/ical/user%40gmail.com/private-abcd1234ef567890/basic.ics?token=topsecret';
    const masked = maskCalendarUrl(googlePrivate);
    expect(masked).not.toContain('abcd1234ef567890');
    expect(masked).not.toContain('topsecret');
    expect(masked).toContain('basic.ics');

    const longHash = 'https://cal.example.com/feeds/abcdef0123456789abcdef0123456789/cal.ics';
    expect(maskCalendarUrl(longHash)).toBe('https://cal.example.com/feeds/…/cal.ics');
  });

  it('bounds source counts, todo counts, and field lengths in sanitizeAssistant', () => {
    const manySources = Array.from({ length: 100 }, (_, i) => ({
      id: `id-${i}-${'x'.repeat(100)}`,
      name: 'N'.repeat(300),
      kind: 'url',
      target: `https://example.com/${'a'.repeat(2500)}`,
    }));
    const manyTodos = Array.from({ length: 700 }, (_, i) => ({
      id: `t-${i}`,
      text: 'T'.repeat(700),
      done: false,
    }));
    const clean = sanitizeAssistant({ calendar: { sources: manySources }, todos: manyTodos });
    expect(clean.calendar.sources).toHaveLength(64);
    expect(clean.calendar.sources[0].name.length).toBeLessThanOrEqual(120);
    expect(clean.calendar.sources[0].target.length).toBeLessThanOrEqual(2048);
    expect(clean.todos).toHaveLength(500);
    expect(clean.todos[0].text.length).toBeLessThanOrEqual(500);
  });
});
