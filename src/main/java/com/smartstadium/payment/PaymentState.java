package com.smartstadium.payment;

/**
 * Where a payment attempt got to.
 *
 * <p>A failed attempt is kept rather than deleted, so the payment history shows what was
 * tried before a booking finally succeeded.</p>
 */
public enum PaymentState {
    PENDING,
    SUCCESS,
    FAILED
}
