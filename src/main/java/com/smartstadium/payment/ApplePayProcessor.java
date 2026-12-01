package com.smartstadium.payment;

import org.springframework.stereotype.Component;

/**
 * Apple Pay, simulated.
 *
 * <p>A real integration needs an Apple Developer merchant identifier, a payment
 * processing certificate and a domain Apple has verified, none of which a college
 * project can obtain. The browser therefore runs a clearly labelled simulation of the
 * sheet, and sends back a token in the shape Apple would use.</p>
 *
 * <p>The structure is the part that matters: when real credentials exist, only this
 * class changes. It would decrypt the payment token and pass it to the gateway, and
 * {@code PaymentService}, the booking flow and the database would all stay as they
 * are.</p>
 */
@Component
public class ApplePayProcessor implements PaymentProcessor {

    /** Shape of the stand-in token the simulated sheet returns. */
    private static final String TOKEN_PREFIX = "APPLEPAY-SIM-";

    @Override
    public PaymentMethod method() {
        return PaymentMethod.APPLE_PAY;
    }

    @Override
    public PaymentResult process(PaymentRequest request) {
        String token = request.walletToken() == null ? "" : request.walletToken().trim();
        if (token.isEmpty()) {
            return PaymentResult.failure("Apple Pay did not return a payment token.");
        }
        if (!token.startsWith(TOKEN_PREFIX)) {
            // A real processor would fail here too, when decryption did not produce a
            // token it recognised.
            return PaymentResult.failure("That Apple Pay token was not recognised.");
        }
        if (token.endsWith("DECLINE")) {
            // The simulated sheet offers a decline button, so a failed wallet payment
            // can be shown without a real card.
            return PaymentResult.failure("The payment was declined by the card in your wallet.");
        }
        return PaymentResult.success(TransactionIds.next("APAY"));
    }
}
