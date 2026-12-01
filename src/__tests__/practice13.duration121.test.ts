import { describe, it, expect } from 'vitest';
import { checkAvailability } from '../availability';
import { SAMPLE_ROOMS, SAMPLE_BOOKINGS } from '../data';
import { explainSafely, EXPLAIN_FALLBACK_TEXT } from '../llm/explain';
import { mockLlmAdapter } from '../llm/mockAdapter';
import type { Booking } from '../types';

const CURRENT_TIME = 480; // 08:00
const lectureHallA = SAMPLE_ROOMS.find((r) => r.id === 'r1')!;
const conferenceRoomB = SAMPLE_ROOMS.find((r) => r.id === 'r3')!;
const hallBookings: Booking[] = SAMPLE_BOOKINGS.filter((b) => b.roomId === 'r1');

describe('Practice 13 — >120-minute validation feedback and regression suite', () => {
  it('rejects duration = 0 minutes as invalid input', () => {
    const result = checkAvailability(lectureHallA, 840, 840, CURRENT_TIME, hallBookings);
    expect(result.available).toBe(false);
    expect(result.reasonCode).toBe('INVALID_INPUT');
  });

  it('accepts duration = 120 minutes at the maximum boundary as Available', () => {
    const result = checkAvailability(lectureHallA, 840, 960, CURRENT_TIME, hallBookings);
    expect(result.available).toBe(true);
    expect(result.reasonCode).toBe('AVAILABLE');
  });

  it('rejects duration = 121 minutes with actionable feedback stating 121 and max 120', () => {
    const result = checkAvailability(lectureHallA, 840, 961, CURRENT_TIME, hallBookings);
    expect(result.available).toBe(false);
    expect(result.reasonCode).toBe('INVALID_DURATION');
    expect(result.message).toBe(
      'Bookings cannot be longer than 120 minutes (requested 121 minutes; please shorten your booking by at least 1 minute to 120 minutes or less).'
    );
  });

  it('rejects duration = 122 minutes using the plural minutes message', () => {
    const result = checkAvailability(lectureHallA, 840, 962, CURRENT_TIME, hallBookings);
    expect(result.available).toBe(false);
    expect(result.reasonCode).toBe('INVALID_DURATION');
    expect(result.message).toBe(
      'Bookings cannot be longer than 120 minutes (requested 122 minutes; please shorten your booking by at least 2 minutes to 120 minutes or less).'
    );
  });

  it('keeps the 121-minute validation message compatible with explainSafely without fallback', async () => {
    const verdict = checkAvailability(lectureHallA, 840, 961, CURRENT_TIME, hallBookings);
    const res = await explainSafely(mockLlmAdapter, {
      decision: verdict.available ? 'available' : 'unavailable',
      reasons: [verdict.message],
      roomName: lectureHallA.name,
      start: 840,
      end: 961,
    });

    expect(res.text).not.toBe(EXPLAIN_FALLBACK_TEXT);
    expect(res.text).toContain('Bookings cannot be longer than 120 minutes');
  });

  it('rejects an overlapping booking as Unavailable', () => {
    // Overlaps b1 (540–600) on Lecture Hall A
    const result = checkAvailability(lectureHallA, 570, 630, CURRENT_TIME, hallBookings);
    expect(result.available).toBe(false);
    expect(result.reasonCode).toBe('BOOKING_OVERLAP');
  });

  it('rejects a blocked room as Unavailable', () => {
    const result = checkAvailability(conferenceRoomB, 840, 900, CURRENT_TIME, SAMPLE_BOOKINGS);
    expect(result.available).toBe(false);
    expect(result.reasonCode).toBe('ROOM_BLOCKED');
  });

  it('accepts adjacent intervals touching existing booking endpoints as Available', () => {
    // Touches b1 end (600) and b2 start (720) on Lecture Hall A without overlapping
    const result = checkAvailability(lectureHallA, 600, 720, CURRENT_TIME, hallBookings);
    expect(result.available).toBe(true);
    expect(result.reasonCode).toBe('AVAILABLE');
  });

  it('preserves immutability so existing bookings remain completely unchanged after checks', () => {
    const bookingsCopy: Booking[] = SAMPLE_BOOKINGS.map((b) => ({ ...b }));
    const snapshot = JSON.parse(JSON.stringify(bookingsCopy));

    checkAvailability(lectureHallA, 840, 840, CURRENT_TIME, bookingsCopy);
    checkAvailability(lectureHallA, 840, 960, CURRENT_TIME, bookingsCopy);
    checkAvailability(lectureHallA, 840, 961, CURRENT_TIME, bookingsCopy);
    checkAvailability(lectureHallA, 570, 630, CURRENT_TIME, bookingsCopy);
    checkAvailability(conferenceRoomB, 840, 900, CURRENT_TIME, bookingsCopy);
    checkAvailability(lectureHallA, 600, 720, CURRENT_TIME, bookingsCopy);

    expect(bookingsCopy).toEqual(snapshot);
    expect(SAMPLE_BOOKINGS).toEqual(snapshot);
  });
});
