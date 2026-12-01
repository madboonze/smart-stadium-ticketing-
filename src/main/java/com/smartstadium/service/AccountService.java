package com.smartstadium.service;

import com.smartstadium.auth.EmailValidator;
import com.smartstadium.domain.user.Account;
import com.smartstadium.domain.user.UserRole;
import com.smartstadium.persistence.entity.UserEntity;
import com.smartstadium.persistence.repository.UserRepository;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.List;
import java.util.Locale;
import java.util.Optional;
import java.util.logging.Logger;

/**
 * Accounts, stored in the database.
 *
 * <p>This replaces the in-memory map the earlier module used, so a registered customer
 * now survives a restart. The public methods are unchanged, so {@code AuthController},
 * {@code AuthSessionController} and {@code AdminController} keep working as they were.</p>
 *
 * <p>Passwords are hashed with BCrypt and only the hash is ever written. Duplicate
 * emails and usernames are rejected twice over: by a readable check here, and by the
 * unique indexes in the database, which also settle the race between two registrations
 * arriving at the same moment.</p>
 */
@Service
public class AccountService {

    private static final Logger LOG = Logger.getLogger(AccountService.class.getName());

    private final UserRepository users;
    private final BCryptPasswordEncoder passwordEncoder = new BCryptPasswordEncoder();
    private final String adminEmail;
    private final String adminPassword;

    public AccountService(UserRepository users,
                          @Value("${smartstadium.admin.email:}") String adminEmail,
                          @Value("${smartstadium.admin.password:}") String adminPassword) {
        this.users = users;
        this.adminEmail = adminEmail;
        this.adminPassword = adminPassword;
    }

    /**
     * Creates the administrator from the environment variables once the application is
     * up, if one is configured and not already stored. Doing this on the ready event
     * rather than in the constructor means Flyway has finished creating the table.
     */
    @EventListener(ApplicationReadyEvent.class)
    public void seedAdministrator() {
        if (adminEmail.isBlank() || adminPassword.isBlank()) {
            return;
        }
        String key = normalize(adminEmail);
        if (users.existsByEmail(key)) {
            return;
        }
        try {
            createAccount("System Administrator", "admin", adminEmail, null,
                    adminPassword, UserRole.ADMIN);
        } catch (IllegalArgumentException ex) {
            // The "admin" username is taken by someone else: fall back to the email
            // local part. A failure here must not stop the application from starting,
            // so the second attempt is reported rather than thrown.
            try {
                createAccount("System Administrator", null, adminEmail, null,
                        adminPassword, UserRole.ADMIN);
            } catch (IllegalArgumentException retry) {
                LOG.warning("Could not create the administrator account: " + retry.getMessage());
            }
        }
    }

    public Account registerCustomer(String fullName, String email, String password) {
        return createAccount(fullName, null, email, null, password, UserRole.CUSTOMER);
    }

    public Account registerCustomer(String fullName, String username, String email,
                                    String phoneNumber, String password) {
        return createAccount(fullName, username, email, phoneNumber, password, UserRole.CUSTOMER);
    }

    /** Older four-argument form, kept so existing callers continue to compile. */
    public Account createAccount(String fullName, String email, String password, UserRole role) {
        return createAccount(fullName, null, email, null, password, role);
    }

    @Transactional
    public Account createAccount(String fullName, String username, String email,
                                 String phoneNumber, String password, UserRole role) {
        if (fullName == null || fullName.isBlank()) {
            throw new IllegalArgumentException("Full name is required.");
        }
        if (!EmailValidator.isValid(email)) {
            throw new IllegalArgumentException("A valid email address is required.");
        }
        if (password == null || password.length() < 8 || password.length() > 72) {
            throw new IllegalArgumentException("Password must contain 8 to 72 characters.");
        }

        String emailKey = normalize(email);
        String usernameKey = username == null || username.isBlank()
                ? deriveUsername(emailKey)
                : normalize(username);

        if (usernameKey.length() < 3) {
            throw new IllegalArgumentException("Username must contain at least 3 characters.");
        }
        if (users.existsByEmail(emailKey)) {
            throw new IllegalArgumentException("An account with this email already exists.");
        }
        if (users.existsByUsername(usernameKey)) {
            throw new IllegalArgumentException("That username is already taken.");
        }

        String phone = phoneNumber == null || phoneNumber.isBlank() ? null : phoneNumber.trim();
        Account account = new Account(fullName.trim(), usernameKey, emailKey, phone,
                passwordEncoder.encode(password), role);
        try {
            users.save(toEntity(account));
        } catch (DataIntegrityViolationException ex) {
            // Two registrations raced and the unique index caught the loser.
            throw new IllegalArgumentException("An account with this email or username already exists.");
        }
        return account;
    }

    public Optional<Account> authenticate(String emailOrUsername, String password) {
        if (emailOrUsername == null || password == null) {
            return Optional.empty();
        }
        String key = normalize(emailOrUsername);
        Optional<UserEntity> found = users.findByEmail(key);
        if (found.isEmpty()) {
            // The login box accepts either an email address or a username.
            found = users.findByUsername(key);
        }
        return found
                .filter(entity -> passwordEncoder.matches(password, entity.getPasswordHash()))
                .map(AccountService::toAccount);
    }

    public Optional<Account> findByEmail(String email) {
        if (email == null) {
            return Optional.empty();
        }
        return users.findByEmail(normalize(email)).map(AccountService::toAccount);
    }

    public Optional<Account> findByUsername(String username) {
        if (username == null) {
            return Optional.empty();
        }
        return users.findByUsername(normalize(username)).map(AccountService::toAccount);
    }

    public Optional<Account> findById(String id) {
        if (id == null) {
            return Optional.empty();
        }
        return users.findById(id).map(AccountService::toAccount);
    }

    /** Every account, newest last. Used by the admin console. */
    public List<Account> findAll() {
        return users.findAll().stream().map(AccountService::toAccount).toList();
    }

    /** Changes the display name and phone number on an account. The email is fixed. */
    @Transactional
    public Account updateProfile(String accountId, String fullName, String phoneNumber) {
        UserEntity entity = users.findById(accountId)
                .orElseThrow(() -> new IllegalArgumentException("Account not found."));
        if (fullName != null && !fullName.isBlank()) {
            entity.setFullName(fullName.trim());
        }
        entity.setPhoneNumber(phoneNumber == null || phoneNumber.isBlank() ? null : phoneNumber.trim());
        return toAccount(users.save(entity));
    }

    /** Replaces a password, after checking the current one. */
    @Transactional
    public void changePassword(String accountId, String currentPassword, String newPassword) {
        UserEntity entity = users.findById(accountId)
                .orElseThrow(() -> new IllegalArgumentException("Account not found."));
        if (!passwordEncoder.matches(currentPassword, entity.getPasswordHash())) {
            throw new IllegalArgumentException("The current password is not correct.");
        }
        if (newPassword == null || newPassword.length() < 8 || newPassword.length() > 72) {
            throw new IllegalArgumentException("Password must contain 8 to 72 characters.");
        }
        entity.setPasswordHash(passwordEncoder.encode(newPassword));
        users.save(entity);
    }

    /** Sets a password without knowing the old one, for the reset-link flow. */
    @Transactional
    public void resetPassword(String accountId, String newPassword) {
        UserEntity entity = users.findById(accountId)
                .orElseThrow(() -> new IllegalArgumentException("Account not found."));
        if (newPassword == null || newPassword.length() < 8 || newPassword.length() > 72) {
            throw new IllegalArgumentException("Password must contain 8 to 72 characters.");
        }
        entity.setPasswordHash(passwordEncoder.encode(newPassword));
        users.save(entity);
    }

    public long count() {
        return users.count();
    }

    // ---------------------------------------------------------------- mapping

    private static UserEntity toEntity(Account account) {
        return new UserEntity(
                account.getId(),
                account.getFullName(),
                account.getUsername(),
                account.getEmail(),
                account.getPhoneNumber(),
                account.getPasswordHash(),
                account.getRole().name(),
                account.getCreatedAt().toString());
    }

    private static Account toAccount(UserEntity entity) {
        return new Account(
                entity.getId(),
                entity.getFullName(),
                entity.getUsername(),
                entity.getEmail(),
                entity.getPhoneNumber(),
                entity.getPasswordHash(),
                UserRole.valueOf(entity.getRole()),
                Instant.parse(entity.getCreatedAt()));
    }

    private static String deriveUsername(String email) {
        int at = email.indexOf('@');
        return at > 0 ? email.substring(0, at) : email;
    }

    private String normalize(String value) {
        return value.trim().toLowerCase(Locale.ROOT);
    }
}
