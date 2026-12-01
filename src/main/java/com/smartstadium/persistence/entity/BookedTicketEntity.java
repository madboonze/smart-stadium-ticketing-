package com.smartstadium.persistence.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

/**
 * Database row for one seat inside a booking.
 *
 * <p>{@code matchId} is repeated here rather than being read through the booking on
 * purpose: it lets a single unique index guarantee that a seat cannot be sold twice for
 * the same match. A constraint spread across two tables could not express that.</p>
 *
 * <p>The seat label and price are copied in at booking time, so a later price change on
 * the section cannot rewrite the price on a ticket somebody has already paid for.</p>
 */
@Entity
@Table(name = "booked_ticket")
public class BookedTicketEntity {

    @Id
    @Column(name = "id", nullable = false)
    private String id;

    @Column(name = "booking_id", nullable = false)
    private String bookingId;

    @Column(name = "seat_id", nullable = false)
    private String seatId;

    @Column(name = "match_id", nullable = false)
    private String matchId;

    /** Unique code printed on the ticket and encoded in its QR code. */
    @Column(name = "ticket_number", nullable = false)
    private String ticketNumber;

    /** Stadium-wide seat label such as {@code N1-A-07}, captured when the seat was taken. */
    @Column(name = "seat_label", nullable = false)
    private String seatLabel;

    @Column(name = "price", nullable = false)
    private String price;

    /** {@code TicketState} name: RESERVED, ISSUED, USED or CANCELLED. */
    @Column(name = "status", nullable = false)
    private String status;

    protected BookedTicketEntity() {
        // Required by Hibernate.
    }

    public BookedTicketEntity(String id, String bookingId, String seatId, String matchId,
                              String ticketNumber, String seatLabel, String price, String status) {
        this.id = id;
        this.bookingId = bookingId;
        this.seatId = seatId;
        this.matchId = matchId;
        this.ticketNumber = ticketNumber;
        this.seatLabel = seatLabel;
        this.price = price;
        this.status = status;
    }

    public String getId() {
        return id;
    }

    public String getBookingId() {
        return bookingId;
    }

    public String getSeatId() {
        return seatId;
    }

    public String getMatchId() {
        return matchId;
    }

    public String getTicketNumber() {
        return ticketNumber;
    }

    public String getSeatLabel() {
        return seatLabel;
    }

    public String getPrice() {
        return price;
    }

    public String getStatus() {
        return status;
    }

    public void setStatus(String status) {
        this.status = status;
    }
}
