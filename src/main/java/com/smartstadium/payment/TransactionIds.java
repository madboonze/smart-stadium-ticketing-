package com.smartstadium.payment;

import java.security.SecureRandom;
import java.time.LocalDate;
import java.time.format.DateTimeFormatter;

/**
 * Builds the transaction references the processors hand back.
 *
 * <p>The shape is {@code TXN-20261130-7F4A9C21}: a prefix, the date so a reference can
 * be eyeballed in a support call, and eight random hex characters. The database has a
 * unique index on the column, so a collision would be rejected rather than silently
 * overwriting another payment.</p>
 */
public final class TransactionIds {

    private static final SecureRandom RANDOM = new SecureRandom();
    private static final DateTimeFormatter DAY = DateTimeFormatter.ofPattern("yyyyMMdd");
    private static final char[] HEX = "0123456789ABCDEF".toCharArray();

    private TransactionIds() {
    }

    public static String next() {
        return next("TXN");
    }

    public static String next(String prefix) {
        StringBuilder suffix = new StringBuilder(8);
        for (int i = 0; i < 8; i++) {
            suffix.append(HEX[RANDOM.nextInt(HEX.length)]);
        }
        return prefix + "-" + LocalDate.now().format(DAY) + "-" + suffix;
    }
}
