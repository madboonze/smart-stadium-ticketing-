package com.smartstadium.persistence.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

/**
 * Database row for a payment attempt.
 *
 * <p>Card numbers, CVVs and banking passwords are never written here. Only the card
 * brand and the last four digits are kept, which is what a real gateway returns and all
 * that a receipt needs. A failed attempt is still recorded, so the history shows what
 * was tried before a booking succeeded.</p>
 */
@Entity
@Table(name = "payment")
public class PaymentEntity {

    @Id
    @Column(name = "id", nullable = false)
    private String id;

    @Column(name = "booking_id", nullable = false)
    private String bookingId;

    /** Unique reference returned by the processor, for example {@code TXN-20261130-4F2A9C}. */
    @Column(name = "transaction_id", nullable = false)
    private String transactionId;

    /** {@code PaymentMethod} name: APPLE_PAY, CARD or NET_BANKING. */
    @Column(name = "method", nullable = false)
    private String method;

    @Column(name = "amount", nullable = false)
    private String amount;

    /** {@code PaymentState} name: PENDING, SUCCESS or FAILED. */
    @Column(name = "status", nullable = false)
    private String status;

    @Column(name = "created_at", nullable = false)
    private String createdAt;

    /** Card brand such as {@code VISA}. Null for the other methods. */
    @Column(name = "card_brand")
    private String cardBrand;

    /** Last four digits only. The full number is never stored. */
    @Column(name = "card_last4")
    private String cardLast4;

    /** Chosen bank for net banking. Null for the other methods. */
    @Column(name = "bank_name")
    private String bankName;

    /** Why a FAILED attempt failed, shown back to the customer. */
    @Column(name = "failure_reason")
    private String failureReason;

    protected PaymentEntity() {
        // Required by Hibernate.
    }

    public PaymentEntity(String id, String bookingId, String transactionId, String method,
                         String amount, String status, String createdAt, String cardBrand,
                         String cardLast4, String bankName, String failureReason) {
        this.id = id;
        this.bookingId = bookingId;
        this.transactionId = transactionId;
        this.method = method;
        this.amount = amount;
        this.status = status;
        this.createdAt = createdAt;
        this.cardBrand = cardBrand;
        this.cardLast4 = cardLast4;
        this.bankName = bankName;
        this.failureReason = failureReason;
    }

    public String getId() {
        return id;
    }

    public String getBookingId() {
        return bookingId;
    }

    public String getTransactionId() {
        return transactionId;
    }

    public String getMethod() {
        return method;
    }

    public String getAmount() {
        return amount;
    }

    public String getStatus() {
        return status;
    }

    public String getCreatedAt() {
        return createdAt;
    }

    public String getCardBrand() {
        return cardBrand;
    }

    public String getCardLast4() {
        return cardLast4;
    }

    public String getBankName() {
        return bankName;
    }

    public String getFailureReason() {
        return failureReason;
    }

    public void setStatus(String status) {
        this.status = status;
    }

    public void setFailureReason(String failureReason) {
        this.failureReason = failureReason;
    }
}
