package com.smartstadium.payment;

import com.smartstadium.domain.booking.BookingStatus;
import com.smartstadium.persistence.entity.BookingEntity;
import com.smartstadium.persistence.entity.PaymentEntity;
import com.smartstadium.persistence.repository.PaymentRepository;
import com.smartstadium.service.BookingService;
import com.smartstadium.ticketing.DigitalTicket;
import org.springframework.stereotype.Service;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import java.util.logging.Logger;

/**
 * Takes a payment for a pending booking and confirms it when the money goes through.
 *
 * <p>The service holds no payment logic of its own. It picks the {@link PaymentProcessor}
 * that handles the chosen method and lets that one decide, which is why a real gateway
 * can be added later by writing one new class.</p>
 *
 * <p>The order matters: the processor runs first, the attempt is recorded either way, and
 * only a success confirms the booking. A failed payment leaves the booking PENDING with
 * its seats still held, so the customer can simply try again until the hold runs out.</p>
 */
@Service
public class PaymentService {

    private static final Logger LOG = Logger.getLogger(PaymentService.class.getName());

    private final List<PaymentProcessor> processors;
    private final PaymentRepository payments;
    private final BookingService bookings;

    /** Spring injects every {@link PaymentProcessor} bean it finds. */
    public PaymentService(List<PaymentProcessor> processors, PaymentRepository payments,
                          BookingService bookings) {
        this.processors = List.copyOf(processors);
        this.payments = payments;
        this.bookings = bookings;
    }

    /** The outcome of one attempt, as the browser needs it. */
    public record Outcome(
            boolean successful,
            String transactionId,
            String message,
            String bookingReference,
            List<DigitalTicket> tickets) {
    }

    /**
     * Pays for a booking.
     *
     * @param accountId the signed-in customer, checked against the booking's owner
     * @throws IllegalArgumentException if the booking is unknown or not payable
     * @throws SecurityException        if the booking belongs to somebody else
     */
    public synchronized Outcome pay(String accountId, String bookingId, PaymentMethod method,
                                    PaymentRequest form) {
        BookingEntity booking = bookings.find(bookingId)
                .orElseThrow(() -> new IllegalArgumentException("Booking not found."));

        if (!booking.getUserId().equals(accountId)) {
            throw new SecurityException("That booking belongs to another account.");
        }
        if (BookingStatus.CONFIRMED.name().equals(booking.getStatus())) {
            // Already paid. Hand back the tickets rather than taking the money twice.
            return new Outcome(true, existingTransaction(bookingId),
                    "This booking has already been paid for.",
                    booking.getReference(), bookings.ticketsFor(booking));
        }
        if (!BookingStatus.PENDING.name().equals(booking.getStatus())) {
            throw new IllegalArgumentException(
                    "This booking can no longer be paid for. Please choose your seats again.");
        }
        if (hasExpired(booking)) {
            throw new IllegalArgumentException(
                    "The hold on these seats ran out. Please choose your seats again.");
        }

        PaymentProcessor processor = processors.stream()
                .filter(candidate -> candidate.supports(method))
                .findFirst()
                .orElseThrow(() -> new IllegalArgumentException(
                        "No processor handles " + method.displayName() + "."));

        // The amount always comes from the booking, never from the browser, so a tampered
        // form cannot change what is charged.
        BigDecimal amount = bookings.totalOf(booking);
        PaymentRequest request = new PaymentRequest(
                method, bookingId, amount,
                form.cardHolder(), form.cardNumber(), form.expiry(), form.cvv(),
                form.bankCode(), form.bankUserId(), form.bankPassword(), form.walletToken());

        PaymentResult result = processor.process(request);
        PaymentEntity record = record(booking, method, amount, result);

        if (!result.successful()) {
            LOG.info("Payment " + record.getId() + " for booking " + booking.getReference()
                    + " failed: " + result.failureReason());
            return new Outcome(false, null, result.failureReason(), booking.getReference(), List.of());
        }

        List<DigitalTicket> issued;
        try {
            issued = bookings.confirm(bookingId);
        } catch (RuntimeException ex) {
            // The money went through but the seats could not be confirmed, which is the
            // one case worth shouting about: it needs a refund by hand.
            record.setStatus(PaymentState.FAILED.name());
            record.setFailureReason("Payment taken but the booking could not be confirmed: "
                    + ex.getMessage());
            payments.save(record);
            LOG.severe("Payment " + record.getTransactionId() + " succeeded but booking "
                    + booking.getReference() + " could not be confirmed: " + ex.getMessage());
            throw new IllegalStateException(
                    "Your payment went through but the seats could not be confirmed. "
                            + "Quote reference " + record.getTransactionId() + " to support.");
        }

        return new Outcome(true, result.transactionId(),
                "Payment accepted with " + processor.displayName() + ".",
                booking.getReference(), issued);
    }

    private PaymentEntity record(BookingEntity booking, PaymentMethod method, BigDecimal amount,
                                 PaymentResult result) {
        PaymentEntity entity = new PaymentEntity(
                UUID.randomUUID().toString(),
                booking.getId(),
                result.successful() ? result.transactionId() : TransactionIds.next("FAIL"),
                method.name(),
                amount.toPlainString(),
                result.state().name(),
                Instant.now().toString(),
                result.cardBrand(),
                result.cardLast4(),
                result.bankName(),
                result.failureReason());
        return payments.save(entity);
    }

    private boolean hasExpired(BookingEntity booking) {
        String expiry = booking.getExpiresAt();
        if (expiry == null) {
            return false;
        }
        try {
            return Instant.parse(expiry).isBefore(Instant.now());
        } catch (RuntimeException ex) {
            return false;
        }
    }

    private String existingTransaction(String bookingId) {
        return payments.findByBookingId(bookingId).stream()
                .filter(payment -> PaymentState.SUCCESS.name().equals(payment.getStatus()))
                .map(PaymentEntity::getTransactionId)
                .findFirst()
                .orElse(null);
    }

    // ---------------------------------------------------------------- reading

    public List<PaymentEntity> forBooking(String bookingId) {
        return payments.findByBookingId(bookingId);
    }

    public Optional<PaymentEntity> successfulPayment(String bookingId) {
        return payments.findByBookingId(bookingId).stream()
                .filter(payment -> PaymentState.SUCCESS.name().equals(payment.getStatus()))
                .findFirst();
    }

    /** Every payment, newest first. Used by the admin console. */
    public List<PaymentEntity> all() {
        return payments.findAllByOrderByCreatedAtDesc();
    }

    /** The banks the net-banking simulation offers, for the payment page. */
    public java.util.Map<String, String> banks() {
        return NetBankingProcessor.banks();
    }
}
