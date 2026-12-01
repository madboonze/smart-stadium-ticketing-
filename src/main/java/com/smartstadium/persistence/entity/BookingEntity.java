package com.smartstadium.persistence.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

/**
 * Database row for a booking.
 *
 * <p>A booking starts as {@code PENDING} with an expiry while the customer is in the
 * payment portal, and becomes {@code CONFIRMED} only once a payment succeeds. Seats are
 * therefore never sold by the act of choosing them.</p>
 *
 * <p>{@code totalAmount} is the exact BigDecimal string and the timestamps are ISO-8601
 * text, following the convention set by the V1 inventory tables.</p>
 */
@Entity
@Table(name = "booking")
public class BookingEntity {

    @Id
    @Column(name = "id", nullable = false)
    private String id;

    @Column(name = "user_id", nullable = false)
    private String userId;

    @Column(name = "match_id", nullable = false)
    private String matchId;

    @Column(name = "stadium_id", nullable = false)
    private String stadiumId;

    /** Human-readable reference shown to the customer, for example {@code SS-7KQ4M2}. */
    @Column(name = "reference", nullable = false)
    private String reference;

    @Column(name = "total_amount", nullable = false)
    private String totalAmount;

    /** {@code BookingState} name: PENDING, CONFIRMED, CANCELLED or EXPIRED. */
    @Column(name = "status", nullable = false)
    private String status;

    @Column(name = "created_at", nullable = false)
    private String createdAt;

    /** When a PENDING booking stops being valid. Null once the booking is settled. */
    @Column(name = "expires_at")
    private String expiresAt;

    protected BookingEntity() {
        // Required by Hibernate.
    }

    public BookingEntity(String id, String userId, String matchId, String stadiumId,
                         String reference, String totalAmount, String status,
                         String createdAt, String expiresAt) {
        this.id = id;
        this.userId = userId;
        this.matchId = matchId;
        this.stadiumId = stadiumId;
        this.reference = reference;
        this.totalAmount = totalAmount;
        this.status = status;
        this.createdAt = createdAt;
        this.expiresAt = expiresAt;
    }

    public String getId() {
        return id;
    }

    public String getUserId() {
        return userId;
    }

    public String getMatchId() {
        return matchId;
    }

    public String getStadiumId() {
        return stadiumId;
    }

    public String getReference() {
        return reference;
    }

    public String getTotalAmount() {
        return totalAmount;
    }

    public String getStatus() {
        return status;
    }

    public String getCreatedAt() {
        return createdAt;
    }

    public String getExpiresAt() {
        return expiresAt;
    }

    public void setStatus(String status) {
        this.status = status;
    }

    public void setExpiresAt(String expiresAt) {
        this.expiresAt = expiresAt;
    }
}
