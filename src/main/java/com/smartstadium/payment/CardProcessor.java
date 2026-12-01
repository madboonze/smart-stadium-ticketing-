package com.smartstadium.payment;

import org.springframework.stereotype.Component;

import java.time.YearMonth;
import java.time.format.DateTimeParseException;
import java.util.regex.Pattern;

/**
 * Credit and debit cards, simulated.
 *
 * <p>The validation is real: the number must pass the Luhn checksum, the expiry must be
 * a month that has not passed, and the security code must be the right length for the
 * brand. What is simulated is only the final step, where a real gateway would be called.
 * That keeps the interesting logic genuine while the project stays offline.</p>
 *
 * <p><strong>Nothing sensitive leaves this class.</strong> The number is used to work out
 * the brand and the last four digits, and then goes out of scope. The CVV is checked for
 * shape and never stored or logged.</p>
 *
 * <p>Two test numbers behave specially so a failed payment can be demonstrated:
 * a number ending {@code 0000} is always declined, and one ending {@code 0119} reports
 * insufficient funds. Everything else that validates succeeds.</p>
 */
@Component
public class CardProcessor implements PaymentProcessor {

    private static final Pattern EXPIRY = Pattern.compile("^(0[1-9]|1[0-2])\\s*/\\s*(\\d{2})$");

    @Override
    public PaymentMethod method() {
        return PaymentMethod.CARD;
    }

    @Override
    public PaymentResult process(PaymentRequest request) {
        String holder = request.cardHolder() == null ? "" : request.cardHolder().trim();
        if (holder.length() < 2) {
            return PaymentResult.failure("Enter the name printed on the card.");
        }

        String digits = request.digitsOfCard();
        if (digits.length() < 13 || digits.length() > 19) {
            return PaymentResult.failure("A card number has between 13 and 19 digits.");
        }
        if (!passesLuhn(digits)) {
            return PaymentResult.failure("That card number is not valid. Check it and try again.");
        }

        String brand = brandOf(digits);
        if (brand == null) {
            return PaymentResult.failure("That card type is not accepted.");
        }

        PaymentResult expiryProblem = checkExpiry(request.expiry());
        if (expiryProblem != null) {
            return expiryProblem;
        }

        String cvv = request.cvv() == null ? "" : request.cvv().trim();
        int wantedCvvLength = "AMEX".equals(brand) ? 4 : 3;
        if (!cvv.matches("\\d{" + wantedCvvLength + "}")) {
            return PaymentResult.failure(
                    "The security code for this card is " + wantedCvvLength + " digits.");
        }

        // Simulated gateway response. A real implementation would call the provider here.
        if (digits.endsWith("0000")) {
            return PaymentResult.failure("The card was declined by the issuing bank.");
        }
        if (digits.endsWith("0119")) {
            return PaymentResult.failure("There are not enough funds on this card.");
        }

        String last4 = digits.substring(digits.length() - 4);
        return PaymentResult.card(TransactionIds.next("CARD"), brand, last4);
    }

    /** Null when the expiry is fine, otherwise the failure to report. */
    private PaymentResult checkExpiry(String expiry) {
        String value = expiry == null ? "" : expiry.trim();
        var matcher = EXPIRY.matcher(value);
        if (!matcher.matches()) {
            return PaymentResult.failure("Enter the expiry date as MM/YY.");
        }
        try {
            int month = Integer.parseInt(matcher.group(1));
            int year = 2000 + Integer.parseInt(matcher.group(2));
            // A card is good until the end of the month printed on it.
            if (YearMonth.of(year, month).isBefore(YearMonth.now())) {
                return PaymentResult.failure("That card has expired.");
            }
        } catch (DateTimeParseException | NumberFormatException ex) {
            return PaymentResult.failure("Enter the expiry date as MM/YY.");
        }
        return null;
    }

    /**
     * The Luhn checksum, which every real card number satisfies. Doubling every second
     * digit from the right and summing must give a multiple of ten.
     */
    static boolean passesLuhn(String digits) {
        int sum = 0;
        boolean doubling = false;
        for (int i = digits.length() - 1; i >= 0; i--) {
            int value = digits.charAt(i) - '0';
            if (doubling) {
                value *= 2;
                if (value > 9) {
                    value -= 9;
                }
            }
            sum += value;
            doubling = !doubling;
        }
        return sum % 10 == 0;
    }

    /** The brand, from the leading digits, or null if it is not one we take. */
    static String brandOf(String digits) {
        if (digits.startsWith("4")) {
            return "VISA";
        }
        if (digits.startsWith("34") || digits.startsWith("37")) {
            return "AMEX";
        }
        int firstTwo = Integer.parseInt(digits.substring(0, 2));
        if (firstTwo >= 51 && firstTwo <= 55) {
            return "MASTERCARD";
        }
        int firstFour = Integer.parseInt(digits.substring(0, 4));
        if (firstFour >= 2221 && firstFour <= 2720) {
            return "MASTERCARD";
        }
        if (digits.startsWith("6011") || digits.startsWith("65")) {
            return "DISCOVER";
        }
        return null;
    }
}
