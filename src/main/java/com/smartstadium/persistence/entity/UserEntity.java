package com.smartstadium.persistence.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

/**
 * Database row for a login account.
 *
 * <p>The table is called {@code app_user} because {@code USER} is a reserved keyword in
 * several databases. {@code password_hash} always holds a BCrypt hash; a plain-text
 * password never reaches this class.</p>
 */
@Entity
@Table(name = "app_user")
public class UserEntity {

    @Id
    @Column(name = "id", nullable = false)
    private String id;

    @Column(name = "full_name", nullable = false)
    private String fullName;

    /** Stored lower-cased so the unique index rejects case variations of the same name. */
    @Column(name = "username", nullable = false)
    private String username;

    /** Stored lower-cased, for the same reason as {@link #username}. */
    @Column(name = "email", nullable = false)
    private String email;

    @Column(name = "phone_number")
    private String phoneNumber;

    @Column(name = "password_hash", nullable = false)
    private String passwordHash;

    /** {@code UserRole} name. */
    @Column(name = "role", nullable = false)
    private String role;

    /** ISO-8601 instant, for example {@code 2026-11-30T11:05:12Z}. */
    @Column(name = "created_at", nullable = false)
    private String createdAt;

    protected UserEntity() {
        // Required by Hibernate.
    }

    public UserEntity(String id, String fullName, String username, String email,
                      String phoneNumber, String passwordHash, String role, String createdAt) {
        this.id = id;
        this.fullName = fullName;
        this.username = username;
        this.email = email;
        this.phoneNumber = phoneNumber;
        this.passwordHash = passwordHash;
        this.role = role;
        this.createdAt = createdAt;
    }

    public String getId() {
        return id;
    }

    public String getFullName() {
        return fullName;
    }

    public String getUsername() {
        return username;
    }

    public String getEmail() {
        return email;
    }

    public String getPhoneNumber() {
        return phoneNumber;
    }

    public String getPasswordHash() {
        return passwordHash;
    }

    public String getRole() {
        return role;
    }

    public String getCreatedAt() {
        return createdAt;
    }

    public void setFullName(String fullName) {
        this.fullName = fullName;
    }

    public void setPhoneNumber(String phoneNumber) {
        this.phoneNumber = phoneNumber;
    }

    public void setPasswordHash(String passwordHash) {
        this.passwordHash = passwordHash;
    }
}
