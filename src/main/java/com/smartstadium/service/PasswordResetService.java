package com.smartstadium.service;

import com.smartstadium.domain.user.Account;
import org.springframework.stereotype.Service;

import java.security.SecureRandom;
import java.time.Duration;
import java.time.Instant;
import java.util.Base64;
import java.util.Map;
import java.util.Optional;
import java.util.concurrent.ConcurrentHashMap;
import java.util.logging.Logger;

/**
 * Forgot-password tokens.
 *
 * <p>There is no mail server in this project, so the reset code is written to the server
 * log instead of being emailed. That keeps the flow honest: a real token is generated,
 * it expires, and it can only be used once. Swapping the log line for an email is the
 * only change a production version would need.</p>
 *
 * <p>Tokens are deliberately kept in memory rather than in the database. They live for
 * thirty minutes, so losing them on a restart is the correct behaviour, not a gap.</p>
 */
@Service
public class PasswordResetService {

    private static final Logger LOG = Logger.getLogger(PasswordResetService.class.getName());

    /** How long a reset code stays usable. */
    public static final Duration LIFETIME = Duration.ofMinutes(30);

    private final Map<String, Entry> tokens = new ConcurrentHashMap<>();
    private final SecureRandom random = new SecureRandom();
    private final AccountService accounts;

    public PasswordResetService(AccountService accounts) {
        this.accounts = accounts;
    }

    /**
     * Issues a reset code for an email address, if an account has it.
     *
     * <p>The caller is expected to answer the browser identically whether or not this
     * returns a token, so the page cannot be used to find out which email addresses are
     * registered.</p>
     */
    public Optional<String> requestReset(String email) {
        Optional<Account> account = accounts.findByEmail(email);
        if (account.isEmpty()) {
            return Optional.empty();
        }
        purgeExpired();
        byte[] bytes = new byte[24];
        random.nextBytes(bytes);
        String token = Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
        tokens.put(token, new Entry(account.get().getId(), Instant.now().plus(LIFETIME)));

        LOG.info("""

                ------------------------------------------------------------------
                Password reset requested for %s
                Reset code: %s
                Valid for %d minutes. Open /reset-password.html and paste the code.
                ------------------------------------------------------------------"""
                .formatted(account.get().getEmail(), token, LIFETIME.toMinutes()));
        return Optional.of(token);
    }

    /**
     * Spends a reset code and sets the new password.
     *
     * @throws IllegalArgumentException if the code is unknown, already used or expired,
     *                                  or the new password fails the length rules.
     */
    public void resetPassword(String token, String newPassword) {
        if (token == null || token.isBlank()) {
            throw new IllegalArgumentException("A reset code is required.");
        }
        purgeExpired();
        // Removing first means a code cannot be spent twice, even under a double submit.
        Entry entry = tokens.remove(token.trim());
        if (entry == null) {
            throw new IllegalArgumentException("That reset code is not valid or has expired.");
        }
        if (entry.expiresAt().isBefore(Instant.now())) {
            throw new IllegalArgumentException("That reset code has expired.");
        }
        accounts.resetPassword(entry.accountId(), newPassword);
    }

    public int pendingCount() {
        purgeExpired();
        return tokens.size();
    }

    private void purgeExpired() {
        Instant now = Instant.now();
        tokens.entrySet().removeIf(entry -> entry.getValue().expiresAt().isBefore(now));
    }

    private record Entry(String accountId, Instant expiresAt) {}
}
