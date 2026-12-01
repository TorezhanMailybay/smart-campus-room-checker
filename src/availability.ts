import type { Room, Booking, AvailabilityResult, CheckInputs } from './types';
import { MAX_BOOKING_MINUTES } from './constants';
import { validateBookingInputs } from './validation';

/**
 * Decides whether a candidate interval can be booked for the given room.
 * Input validation lives in validation.ts; this module applies the business
 * rules (duration cap, blocked room, overlap) on top of it.
 *
 * AC2: reject bookings longer than 120 minutes.
 * AC3: reject blocked rooms.
 * AC4: reject overlapping bookings (touching endpoints allowed).
 */
export function checkAvailability(
  room: Room | null,
  start: number,
  end: number,
  currentTime: number,
  bookings: Booking[]
): AvailabilityResult {
  const issue = validateBookingInputs(room?.id ?? null, start, end, currentTime);
  if (issue) {
    return { available: false, reasonCode: issue.code, message: issue.message };
  }

  const duration = end - start;
  if (duration > MAX_BOOKING_MINUTES) {
    const excessMinutes = duration - MAX_BOOKING_MINUTES;
    return {
      available: false,
      reasonCode: 'INVALID_DURATION',
      message: `Bookings cannot be longer than ${MAX_BOOKING_MINUTES} minutes (requested ${duration} minutes; please shorten your booking by at least ${excessMinutes} ${excessMinutes === 1 ? 'minute' : 'minutes'} to ${MAX_BOOKING_MINUTES} minutes or less).`,
    };
  }

  if (room!.blocked) {
    return {
      available: false,
      reasonCode: 'ROOM_BLOCKED',
      message: 'This room is currently blocked and cannot be booked.',
    };
  }

  const overlaps = bookings.some(
    (b) => b.roomId === room!.id && b.start < end && start < b.end
  );
  if (overlaps) {
    return {
      available: false,
      reasonCode: 'BOOKING_OVERLAP',
      message: 'The interval overlaps an existing booking.',
    };
  }

  return {
    available: true,
    reasonCode: 'AVAILABLE',
    message: 'This room is available for the selected interval.',
  };
}

// Object.is (not ===) so that a check made with NaN inputs still counts as
// "the same check" and its INVALID_INPUT verdict is shown (NaN !== NaN).
export function isSameCheck(a: CheckInputs, b: CheckInputs): boolean {
  return (
    a.roomId === b.roomId &&
    Object.is(a.start, b.start) &&
    Object.is(a.end, b.end) &&
    Object.is(a.currentTime, b.currentTime)
  );
}
