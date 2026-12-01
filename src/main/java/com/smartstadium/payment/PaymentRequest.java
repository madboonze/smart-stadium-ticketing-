package com.smartstadium.payment;

import java.math.BigDecimal;

/**
 * What the customer submitted in the payment portal.
 *
 * <p>This object is short-lived: it exists for the length of one call and is never
 * stored. The card number, CVV and banking password it may carry are read by the
 * processor and then dropped. Only the brand and the last four digits reach the
 * database.</p>
 *
 * @param method        which of the three ways to pay was chosen
 * @param bookingId     the pending booking being paid for
 * @param amount        the amount the server calculated, never a figure from the browser
 * @param cardHolder    name on the card, for {@link PaymentMethod#CARD}
 * @param cardNumber    full card number, for {@link PaymentMethod#CARD}. Never stored
 * @param expiry        MM/YY, for {@link PaymentMethod#CARD}
 * @param cvv           card security code. Never stored
 * @param bankCode      chosen bank, for {@link PaymentMethod#NET_BANKING}
 * @param bankUserId    demonstration banking user id. Never stored
 * @param bankPassword  demonstration banking password. Never stored
 * @param walletToken   device token, for {@link PaymentMethod#APPLE_PAY}
 */
public record PaymentRequest(
        PaymentMethod method,
        String bookingId,
        BigDecimal amount,
        String cardHolder,
        String cardNumber,
        String expiry,
        String cvv,
        String bankCode,
        String bankUserId,
        String bankPassword,
        String walletToken) {

    /** Digits only, so spaces and hyphens a customer typed do not matter. */
    public String digitsOfCard() {
        return cardNumber == null ? "" : cardNumber.replaceAll("\\D", "");
    }
}
