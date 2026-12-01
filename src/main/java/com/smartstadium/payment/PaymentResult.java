package com.smartstadium.payment;

/**
 * What a processor made of a payment request.
 *
 * <p>Everything here is safe to store: a transaction reference, the card brand and last
 * four digits, or the bank's name. No processor ever returns a full card number.</p>
 */
public record PaymentResult(
        boolean successful,
        String transactionId,
        String failureReason,
        String cardBrand,
        String cardLast4,
        String bankName) {

    public static PaymentResult success(String transactionId) {
        return new PaymentResult(true, transactionId, null, null, null, null);
    }

    public static PaymentResult card(String transactionId, String brand, String last4) {
        return new PaymentResult(true, transactionId, null, brand, last4, null);
    }

    public static PaymentResult bank(String transactionId, String bankName) {
        return new PaymentResult(true, transactionId, null, null, null, bankName);
    }

    public static PaymentResult failure(String reason) {
        return new PaymentResult(false, null, reason, null, null, null);
    }

    public PaymentState state() {
        return successful ? PaymentState.SUCCESS : PaymentState.FAILED;
    }
}
