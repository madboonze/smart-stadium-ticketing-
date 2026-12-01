package com.smartstadium.payment;

import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.time.YearMonth;
import java.time.format.DateTimeFormatter;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** Card validation and the simulated gateway outcomes. */
class CardProcessorTest {

    private final CardProcessor processor = new CardProcessor();

    /** Always in the future, so the test does not start failing in a particular month. */
    private static String futureExpiry() {
        return YearMonth.now().plusYears(2).format(DateTimeFormatter.ofPattern("MM/yy"));
    }

    private PaymentRequest card(String number, String expiry, String cvv) {
        return new PaymentRequest(PaymentMethod.CARD, "booking-1", new BigDecimal("250"),
                "Vedant Sharma", number, expiry, cvv, null, null, null, null);
    }

    @Test
    void acceptsAValidVisa() {
        PaymentResult result = processor.process(card("4242 4242 4242 4242", futureExpiry(), "123"));

        assertTrue(result.successful(), result.failureReason());
        assertEquals("VISA", result.cardBrand());
        assertEquals("4242", result.cardLast4());
        assertNotNull(result.transactionId());
        assertEquals(PaymentState.SUCCESS, result.state());
    }

    @Test
    void neverReturnsTheFullCardNumber() {
        PaymentResult result = processor.process(card("4242424242424242", futureExpiry(), "123"));

        // Only the last four digits may ever leave the processor.
        assertEquals("4242", result.cardLast4());
        assertFalse(String.valueOf(result).contains("4242424242424242"));
    }

    @Test
    void rejectsANumberThatFailsTheLuhnCheck() {
        PaymentResult result = processor.process(card("4242 4242 4242 4243", futureExpiry(), "123"));

        assertFalse(result.successful());
        assertNull(result.cardLast4());
        assertTrue(result.failureReason().toLowerCase().contains("not valid"));
    }

    @Test
    void rejectsAnExpiredCard() {
        String past = YearMonth.now().minusMonths(2).format(DateTimeFormatter.ofPattern("MM/yy"));
        PaymentResult result = processor.process(card("4242424242424242", past, "123"));

        assertFalse(result.successful());
        assertTrue(result.failureReason().contains("expired"));
    }

    @Test
    void acceptsACardExpiringThisMonth() {
        String thisMonth = YearMonth.now().format(DateTimeFormatter.ofPattern("MM/yy"));
        PaymentResult result = processor.process(card("4242424242424242", thisMonth, "123"));

        // A card is valid to the end of the month printed on it.
        assertTrue(result.successful(), result.failureReason());
    }

    @Test
    void rejectsABadlyShapedExpiry() {
        assertFalse(processor.process(card("4242424242424242", "13/29", "123")).successful());
        assertFalse(processor.process(card("4242424242424242", "1229", "123")).successful());
    }

    @Test
    void wantsFourDigitsForAmexAndThreeForTheRest() {
        // 378282246310005 is the published American Express test number.
        assertFalse(processor.process(card("378282246310005", futureExpiry(), "123")).successful());
        assertTrue(processor.process(card("378282246310005", futureExpiry(), "1234")).successful());
        assertFalse(processor.process(card("4242424242424242", futureExpiry(), "1234")).successful());
    }

    @Test
    void declinesTheNumbersReservedForDemonstratingFailure() {
        // Both numbers satisfy Luhn, so they reach the simulated gateway rather than
        // being turned away as malformed. 4000 0000 0000 0000 does not: its digits sum
        // to 8, which is why the declined-card number ends 0002 0000 instead.
        PaymentResult declined = processor.process(card("4000000000020000", futureExpiry(), "123"));
        assertFalse(declined.successful());
        assertTrue(declined.failureReason().contains("declined"));

        PaymentResult poor = processor.process(card("4000000000000119", futureExpiry(), "123"));
        assertFalse(poor.successful());
        assertTrue(poor.failureReason().contains("funds"));
    }

    @Test
    void needsAName() {
        PaymentRequest noName = new PaymentRequest(PaymentMethod.CARD, "b", BigDecimal.TEN,
                " ", "4242424242424242", futureExpiry(), "123", null, null, null, null);

        assertFalse(processor.process(noName).successful());
    }

    @Test
    void recognisesTheBrandsItAccepts() {
        assertEquals("VISA", CardProcessor.brandOf("4242424242424242"));
        assertEquals("MASTERCARD", CardProcessor.brandOf("5555555555554444"));
        assertEquals("MASTERCARD", CardProcessor.brandOf("2223003122003222"));
        assertEquals("AMEX", CardProcessor.brandOf("378282246310005"));
        assertEquals("DISCOVER", CardProcessor.brandOf("6011111111111117"));
        assertNull(CardProcessor.brandOf("9999999999999999"));
    }

    @Test
    void luhnAcceptsKnownGoodNumbersAndRejectsAlteredOnes() {
        assertTrue(CardProcessor.passesLuhn("4242424242424242"));
        assertTrue(CardProcessor.passesLuhn("5555555555554444"));
        assertTrue(CardProcessor.passesLuhn("378282246310005"));
        assertFalse(CardProcessor.passesLuhn("4242424242424241"));
    }

    @Test
    void handlesOnlyItsOwnMethod() {
        assertTrue(processor.supports(PaymentMethod.CARD));
        assertFalse(processor.supports(PaymentMethod.APPLE_PAY));
        assertFalse(processor.supports(PaymentMethod.NET_BANKING));
    }
}
