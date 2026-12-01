package com.smartstadium.payment;

import org.springframework.stereotype.Component;

import java.util.LinkedHashMap;
import java.util.Map;

/**
 * Net banking, simulated.
 *
 * <p>A real flow would redirect to the bank's own site and return with a signed result.
 * Here the "bank page" is part of this application and clearly labelled as a
 * demonstration, so no real banking credentials are ever involved.</p>
 *
 * <p><strong>The demonstration user id and password are checked and discarded.</strong>
 * Neither is written to the database or the log. Only the bank's name is stored.</p>
 *
 * <p>The demonstration password is {@code demo1234} for every bank; the user id may be
 * anything of at least four characters. A user id ending {@code fail} is rejected, so a
 * failed payment can be demonstrated.</p>
 */
@Component
public class NetBankingProcessor implements PaymentProcessor {

    /** Bank code to display name. The browser builds its list from this. */
    private static final Map<String, String> BANKS = new LinkedHashMap<>();

    static {
        BANKS.put("ENBD", "Emirates NBD");
        BANKS.put("FAB", "First Abu Dhabi Bank");
        BANKS.put("ADCB", "Abu Dhabi Commercial Bank");
        BANKS.put("MASHREQ", "Mashreq Bank");
        BANKS.put("RAK", "RAKBANK");
        BANKS.put("DIB", "Dubai Islamic Bank");
    }

    /** The demonstration password every bank accepts. Never a real credential. */
    static final String DEMO_PASSWORD = "demo1234";

    public static Map<String, String> banks() {
        return Map.copyOf(BANKS);
    }

    @Override
    public PaymentMethod method() {
        return PaymentMethod.NET_BANKING;
    }

    @Override
    public PaymentResult process(PaymentRequest request) {
        String code = request.bankCode() == null ? "" : request.bankCode().trim().toUpperCase();
        String bankName = BANKS.get(code);
        if (bankName == null) {
            return PaymentResult.failure("Choose one of the listed banks.");
        }

        String userId = request.bankUserId() == null ? "" : request.bankUserId().trim();
        if (userId.length() < 4) {
            return PaymentResult.failure("Enter your demonstration banking user id.");
        }

        String password = request.bankPassword() == null ? "" : request.bankPassword();
        if (!DEMO_PASSWORD.equals(password)) {
            return PaymentResult.failure(
                    "That is not the demonstration password. Use " + DEMO_PASSWORD + ".");
        }

        if (userId.toLowerCase().endsWith("fail")) {
            return PaymentResult.failure("Your bank rejected the transaction.");
        }

        return PaymentResult.bank(TransactionIds.next("NB"), bankName);
    }
}
