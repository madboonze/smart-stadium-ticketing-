package com.smartstadium.api.dto;

import com.smartstadium.persistence.entity.BookedTicketEntity;
import com.smartstadium.persistence.entity.BookingEntity;
import com.smartstadium.persistence.entity.PaymentEntity;

import java.util.List;

/**
 * Read models for the booking and payment API.
 *
 * <p>As with {@link InventoryDtos}, these exist so the REST layer never serialises an
 * entity. The browser gets a flat, stable shape and the persistence classes stay free to
 * change.</p>
 *
 * <p>Nothing here exposes anything sensitive: a payment view carries the method, the
 * brand and the last four digits of a card, and never a full number.</p>
 */
public final class BookingDtos {

    private BookingDtos() {
    }

    /** One seat inside a booking. */
    public record SeatLine(String ticketNumber, String seatId, String seatLabel,
                           String price, String status) {

        public static SeatLine of(BookedTicketEntity row) {
            return new SeatLine(row.getTicketNumber(), row.getSeatId(), row.getSeatLabel(),
                    row.getPrice(), row.getStatus());
        }
    }

    /** A payment attempt, successful or not. */
    public record PaymentLine(String transactionId, String method, String amount, String status,
                              String createdAt, String cardBrand, String cardLast4,
                              String bankName, String failureReason) {

        public static PaymentLine of(PaymentEntity row) {
            return new PaymentLine(row.getTransactionId(), row.getMethod(), row.getAmount(),
                    row.getStatus(), row.getCreatedAt(), row.getCardBrand(), row.getCardLast4(),
                    row.getBankName(), row.getFailureReason());
        }
    }

    /**
     * A booking as the checkout, confirmation and history pages need it.
     *
     * @param expiresAt when a PENDING booking stops being payable, so the browser can
     *                  show a countdown. Null once the booking is settled.
     */
    public record BookingView(
            String id,
            String reference,
            String status,
            String matchId,
            String matchName,
            String stadiumId,
            String stadiumName,
            String city,
            String kickoff,
            String totalAmount,
            String createdAt,
            String expiresAt,
            List<SeatLine> seats,
            List<PaymentLine> payments) {
    }

    /** What the browser gets back when it creates a pending booking. */
    public record PendingBooking(String bookingId, String reference, String totalAmount,
                                 String expiresAt, int seatCount) {

        public static PendingBooking of(BookingEntity row, int seatCount) {
            return new PendingBooking(row.getId(), row.getReference(), row.getTotalAmount(),
                    row.getExpiresAt(), seatCount);
        }
    }

    /** What a payment attempt returns. */
    public record PaymentOutcome(boolean successful, String transactionId, String message,
                                 String bookingReference, String bookingId) {
    }
}
