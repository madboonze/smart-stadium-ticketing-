package com.smartstadium.domain.user;

import java.time.Instant;
import java.util.UUID;

/**
 * Login account. Password hashes are never exposed by API DTOs.
 *
 * <p>An account is immutable: the service layer rebuilds one from its database row
 * rather than mutating an instance, which keeps the invariants in the constructor.</p>
 */
public class Account {
    private final String id;
    private final String fullName;
    private final String username;
    private final String email;
    private final String phoneNumber;
    private final String passwordHash;
    private final UserRole role;
    private final Instant createdAt;

    /** Full constructor, used when rebuilding an account from its database row. */
    public Account(String id, String fullName, String username, String email, String phoneNumber,
                   String passwordHash, UserRole role, Instant createdAt) {
        this.id = id;
        this.fullName = fullName;
        this.username = username;
        this.email = email;
        this.phoneNumber = phoneNumber;
        this.passwordHash = passwordHash;
        this.role = role;
        this.createdAt = createdAt;
    }

    /** New account: the id and the creation time are generated here. */
    public Account(String fullName, String username, String email, String phoneNumber,
                   String passwordHash, UserRole role) {
        this(UUID.randomUUID().toString(), fullName, normalize(username), normalize(email),
                phoneNumber, passwordHash, role, Instant.now());
    }

    /**
     * Older four-argument form kept so existing callers and tests continue to compile.
     * The username defaults to the part of the email before the {@code @}.
     */
    public Account(String fullName, String email, String passwordHash, UserRole role) {
        this(fullName, defaultUsername(email), email, null, passwordHash, role);
    }

    private static String defaultUsername(String email) {
        String value = normalize(email);
        int at = value.indexOf('@');
        return at > 0 ? value.substring(0, at) : value;
    }

    private static String normalize(String value) {
        return value == null ? null : value.toLowerCase().trim();
    }

    public String getId() { return id; }
    public String getFullName() { return fullName; }
    public String getUsername() { return username; }
    public String getEmail() { return email; }
    public String getPhoneNumber() { return phoneNumber; }
    public String getPasswordHash() { return passwordHash; }
    public UserRole getRole() { return role; }
    public Instant getCreatedAt() { return createdAt; }

    public boolean isAdmin() {
        return role == UserRole.ADMIN;
    }
}
