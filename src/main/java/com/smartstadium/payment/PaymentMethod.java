package com.smartstadium.payment;

/**
 * How a customer chose to pay.
 *
 * <p>The display name lives on the enum rather than in the browser, so a receipt, an
 * admin screen and an API response all say the same thing.</p>
 */
public enum PaymentMethod {
    APPLE_PAY("Apple Pay"),
    CARD("Credit or debit card"),
    NET_BANKING("Net banking");

    private final String displayName;

    PaymentMethod(String displayName) {
        this.displayName = displayName;
    }

    public String displayName() {
        return displayName;
    }

    /** Parses a value from the browser, with a clear message when it is not one of ours. */
    public static PaymentMethod parse(String value) {
        if (value == null || value.isBlank()) {
            throw new IllegalArgumentException("Choose a payment method.");
        }
        try {
            return valueOf(value.trim().toUpperCase());
        } catch (IllegalArgumentException ex) {
            throw new IllegalArgumentException("Unknown payment method: " + value);
        }
    }
}
