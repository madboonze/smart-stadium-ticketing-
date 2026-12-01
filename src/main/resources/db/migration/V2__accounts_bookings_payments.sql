-- Module 4/5/6 continued: accounts, bookings, tickets, payments and seat holds.
--
-- This migration follows the same conventions as V1: every value column is TEXT or
-- INTEGER, money is kept as the exact BigDecimal string, timestamps are ISO-8601 text
-- and enums are stored as their Java name. Nothing here touches the V1 seat inventory
-- tables, so the existing 9,456 seeded seats and the 3D bowl layout are untouched.
--
-- Relationships are enforced in the database with real foreign keys, not only in Java.

-- ---------------------------------------------------------------- accounts
-- Replaces the in-memory account map in AccountService. Passwords are BCrypt hashes;
-- a plain-text password is never written here.
CREATE TABLE app_user (
    id            TEXT PRIMARY KEY,
    full_name     TEXT NOT NULL,
    username      TEXT NOT NULL,
    email         TEXT NOT NULL,
    phone_number  TEXT,
    password_hash TEXT NOT NULL,
    role          TEXT NOT NULL,
    created_at    TEXT NOT NULL
);

-- Usernames and email addresses are stored already lower-cased by AccountService, so a
-- plain UNIQUE index is enough to make duplicates impossible at the database level.
CREATE UNIQUE INDEX idx_app_user_email ON app_user (email);
CREATE UNIQUE INDEX idx_app_user_username ON app_user (username);

-- ---------------------------------------------------------------- bookings
-- A booking is created as PENDING, then becomes CONFIRMED once payment succeeds, or
-- EXPIRED/CANCELLED if it does not. Seats are only really sold on CONFIRMED.
CREATE TABLE booking (
    id            TEXT PRIMARY KEY,
    user_id       TEXT NOT NULL REFERENCES app_user (id) ON DELETE CASCADE,
    match_id      TEXT NOT NULL REFERENCES football_match (id) ON DELETE CASCADE,
    stadium_id    TEXT NOT NULL REFERENCES stadium (id) ON DELETE CASCADE,
    reference     TEXT NOT NULL,
    total_amount  TEXT NOT NULL,
    status        TEXT NOT NULL,
    created_at    TEXT NOT NULL,
    expires_at    TEXT
);

CREATE UNIQUE INDEX idx_booking_reference ON booking (reference);
CREATE INDEX idx_booking_user ON booking (user_id);
CREATE INDEX idx_booking_match ON booking (match_id);

-- ---------------------------------------------------------------- booked tickets
-- One row per seat in a booking. match_id is repeated here on purpose: it lets the
-- database itself guarantee that a seat cannot be sold twice for the same match, which
-- a constraint spread across two tables could not do.
--
-- The seat label and price are copied in at booking time so a later price change on the
-- section does not silently rewrite the price on a ticket somebody already paid for.
CREATE TABLE booked_ticket (
    id            TEXT PRIMARY KEY,
    booking_id    TEXT NOT NULL REFERENCES booking (id) ON DELETE CASCADE,
    seat_id       TEXT NOT NULL REFERENCES seat (id) ON DELETE CASCADE,
    match_id      TEXT NOT NULL REFERENCES football_match (id) ON DELETE CASCADE,
    ticket_number TEXT NOT NULL,
    seat_label    TEXT NOT NULL,
    price         TEXT NOT NULL,
    status        TEXT NOT NULL
);

CREATE UNIQUE INDEX idx_booked_ticket_number ON booked_ticket (ticket_number);
CREATE INDEX idx_booked_ticket_booking ON booked_ticket (booking_id);

-- The same seat can never be held by two live tickets for the same match. Cancelled
-- tickets are excluded so a released seat can be sold again, which a plain UNIQUE
-- index would wrongly prevent.
CREATE UNIQUE INDEX idx_booked_ticket_seat_per_match
    ON booked_ticket (match_id, seat_id)
    WHERE status <> 'CANCELLED';

-- ---------------------------------------------------------------- payments
-- Card numbers, CVVs and banking passwords are never stored. Only the brand and the
-- last four digits are kept, which is what a real gateway returns and all that a
-- receipt needs.
CREATE TABLE payment (
    id             TEXT PRIMARY KEY,
    booking_id     TEXT NOT NULL REFERENCES booking (id) ON DELETE CASCADE,
    transaction_id TEXT NOT NULL,
    method         TEXT NOT NULL,
    amount         TEXT NOT NULL,
    status         TEXT NOT NULL,
    created_at     TEXT NOT NULL,
    card_brand     TEXT,
    card_last4     TEXT,
    bank_name      TEXT,
    failure_reason TEXT
);

CREATE UNIQUE INDEX idx_payment_transaction ON payment (transaction_id);
CREATE INDEX idx_payment_booking ON payment (booking_id);

-- ---------------------------------------------------------------- seat holds
-- A hold reserves a seat while the user is in the payment portal. The booking service
-- deletes expired holds before taking new ones, so an abandoned checkout releases its
-- seats instead of locking them forever.
CREATE TABLE seat_hold (
    id         TEXT PRIMARY KEY,
    seat_id    TEXT NOT NULL REFERENCES seat (id) ON DELETE CASCADE,
    match_id   TEXT NOT NULL REFERENCES football_match (id) ON DELETE CASCADE,
    booking_id TEXT NOT NULL REFERENCES booking (id) ON DELETE CASCADE,
    held_at    TEXT NOT NULL,
    expires_at TEXT NOT NULL
);

CREATE UNIQUE INDEX idx_seat_hold_seat_per_match ON seat_hold (match_id, seat_id);
CREATE INDEX idx_seat_hold_booking ON seat_hold (booking_id);
CREATE INDEX idx_seat_hold_expiry ON seat_hold (expires_at);
