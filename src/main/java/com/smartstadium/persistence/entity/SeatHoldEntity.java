package com.smartstadium.persistence.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

/**
 * Database row for a temporary seat hold.
 *
 * <p>A hold reserves a seat while the customer is in the payment portal. The unique
 * index on {@code (match_id, seat_id)} means two people cannot hold the same seat for
 * the same match, so the race between two simultaneous checkouts is settled by the
 * database rather than by Java.</p>
 *
 * <p>Expired holds are deleted before new ones are taken, so an abandoned checkout
 * releases its seats instead of locking them forever.</p>
 */
@Entity
@Table(name = "seat_hold")
public class SeatHoldEntity {

    @Id
    @Column(name = "id", nullable = false)
    private String id;

    @Column(name = "seat_id", nullable = false)
    private String seatId;

    @Column(name = "match_id", nullable = false)
    private String matchId;

    @Column(name = "booking_id", nullable = false)
    private String bookingId;

    @Column(name = "held_at", nullable = false)
    private String heldAt;

    /** ISO-8601 instant after which this hold no longer counts. */
    @Column(name = "expires_at", nullable = false)
    private String expiresAt;

    protected SeatHoldEntity() {
        // Required by Hibernate.
    }

    public SeatHoldEntity(String id, String seatId, String matchId, String bookingId,
                          String heldAt, String expiresAt) {
        this.id = id;
        this.seatId = seatId;
        this.matchId = matchId;
        this.bookingId = bookingId;
        this.heldAt = heldAt;
        this.expiresAt = expiresAt;
    }

    public String getId() {
        return id;
    }

    public String getSeatId() {
        return seatId;
    }

    public String getMatchId() {
        return matchId;
    }

    public String getBookingId() {
        return bookingId;
    }

    public String getHeldAt() {
        return heldAt;
    }

    public String getExpiresAt() {
        return expiresAt;
    }
}
