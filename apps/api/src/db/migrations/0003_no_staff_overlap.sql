-- No overlapping active bookings for the same staff member (FR-BOOK-03, ARCHITECTURE §7).
-- Half-open ranges: a booking ending at 10:30 does not overlap one starting at 10:30.
-- Drizzle cannot express EXCLUDE constraints, so this lives in a custom migration.
ALTER TABLE bookings ADD CONSTRAINT no_staff_overlap
  EXCLUDE USING gist (
    staff_id WITH =,
    tstzrange(starts_at, ends_at, '[)') WITH &&
  ) WHERE (status IN ('pending', 'confirmed'));
