package com.smartstadium.payment;

import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** Apple Pay, net banking, and the routing that picks between the processors. */
class PaymentProcessorsTest {

    private final ApplePayProcessor applePay = new ApplePayProcessor();
    private final NetBankingProcessor netBanking = new NetBankingProcessor();
    private final CardProcessor card = new CardProcessor();

    private PaymentRequest wallet(String token) {
        return new PaymentRequest(PaymentMethod.APPLE_PAY, "booking-1", BigDecimal.TEN,
                null, null, null, null, null, null, null, token);
    }

    private PaymentRequest bank(String code, String userId, String password) {
        return new PaymentRequest(PaymentMethod.NET_BANKING, "booking-1", BigDecimal.TEN,
                null, null, null, null, code, userId, password, null);
    }

    // ---------------------------------------------------------------- Apple Pay

    @Test
    void applePayAcceptsASimulatedToken() {
        PaymentResult result = applePay.process(wallet("APPLEPAY-SIM-123456"));

        assertTrue(result.successful(), result.failureReason());
        assertNotNull(result.transactionId());
        assertTrue(result.transactionId().startsWith("APAY-"));
    }

    @Test
    void applePayRefusesAMissingOrForeignToken() {
        assertFalse(applePay.process(wallet("")).successful());
        assertFalse(applePay.process(wallet(null)).successful());
        assertFalse(applePay.process(wallet("SOMETHING-ELSE")).successful());
    }

    @Test
    void applePayHasADeclinePathForDemonstrations() {
        PaymentResult result = applePay.process(wallet("APPLEPAY-SIM-DECLINE"));

        assertFalse(result.successful());
        assertTrue(result.failureReason().contains("declined"));
    }

    // ---------------------------------------------------------------- net banking

    @Test
    void netBankingAcceptsTheDemonstrationCredentials() {
        PaymentResult result = netBanking.process(bank("ENBD", "demo-user", "demo1234"));

        assertTrue(result.successful(), result.failureReason());
        assertEquals("Emirates NBD", result.bankName());
        assertTrue(result.transactionId().startsWith("NB-"));
    }

    @Test
    void netBankingIsCaseInsensitiveAboutTheBankCode() {
        assertTrue(netBanking.process(bank("enbd", "demo-user", "demo1234")).successful());
    }

    @Test
    void netBankingRefusesAnUnknownBank() {
        PaymentResult result = netBanking.process(bank("NOT-A-BANK", "demo-user", "demo1234"));

        assertFalse(result.successful());
        assertTrue(result.failureReason().contains("listed banks"));
    }

    @Test
    void netBankingRefusesTheWrongPasswordAndAShortUserId() {
        assertFalse(netBanking.process(bank("FAB", "demo-user", "wrong")).successful());
        assertFalse(netBanking.process(bank("FAB", "ab", "demo1234")).successful());
    }

    @Test
    void netBankingHasAFailurePathForDemonstrations() {
        PaymentResult result = netBanking.process(bank("FAB", "demo-fail", "demo1234"));

        assertFalse(result.successful());
        assertTrue(result.failureReason().contains("rejected"));
    }

    @Test
    void netBankingNeverReturnsTheCredentials() {
        PaymentResult result = netBanking.process(bank("ADCB", "secret-user", "demo1234"));

        String rendered = String.valueOf(result);
        assertFalse(rendered.contains("secret-user"));
        assertFalse(rendered.contains("demo1234"));
    }

    @Test
    void theBankListIsOfferedToTheBrowser() {
        assertTrue(NetBankingProcessor.banks().containsKey("ENBD"));
        assertFalse(NetBankingProcessor.banks().isEmpty());
    }

    // ---------------------------------------------------------------- routing

    @Test
    void eachProcessorClaimsExactlyOneMethod() {
        List<PaymentProcessor> all = List.of(applePay, card, netBanking);

        for (PaymentMethod method : PaymentMethod.values()) {
            long claimed = all.stream().filter(p -> p.supports(method)).count();
            assertEquals(1, claimed, "exactly one processor should handle " + method);
        }
    }

    @Test
    void methodsParseFromTheBrowserAndRejectRubbish() {
        assertEquals(PaymentMethod.CARD, PaymentMethod.parse("card"));
        assertEquals(PaymentMethod.APPLE_PAY, PaymentMethod.parse(" APPLE_PAY "));
        assertThrows(IllegalArgumentException.class, () -> PaymentMethod.parse("bitcoin"));
        assertThrows(IllegalArgumentException.class, () -> PaymentMethod.parse(null));
    }

    @Test
    void transactionIdsAreUniqueAndCarryTheirPrefix() {
        String first = TransactionIds.next("TXN");
        String second = TransactionIds.next("TXN");

        assertNotEquals(first, second);
        assertTrue(first.startsWith("TXN-"));
        // TXN- + 8 date digits + - + 8 hex characters.
        assertEquals("TXN-".length() + 8 + 1 + 8, first.length());
    }
}
