package com.smartstadium.payment;

/**
 * One way of taking a payment.
 *
 * <p>This is the seam that keeps the booking code independent of how money is actually
 * taken. {@code PaymentService} asks each processor whether it {@link #supports} the
 * chosen method and hands the request to the one that does, so adding a real gateway
 * later means writing a new implementation of this interface and nothing else.</p>
 *
 * <p>Every implementation here is a simulation, clearly labelled as such in the browser.
 * None of them contacts a real bank.</p>
 */
public interface PaymentProcessor {

    /** The method this processor handles. */
    PaymentMethod method();

    default boolean supports(PaymentMethod wanted) {
        return method() == wanted;
    }

    /**
     * Validates and processes one attempt.
     *
     * <p>An implementation must never throw for a payment that simply fails: a declined
     * card is a {@link PaymentResult#failure} with a reason the customer can act on.
     * Exceptions are for programming errors only.</p>
     */
    PaymentResult process(PaymentRequest request);

    /** A label for the browser and for receipts. */
    default String displayName() {
        return method().displayName();
    }
}
