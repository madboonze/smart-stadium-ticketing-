package com.smartstadium.persistence.repository;

import com.smartstadium.persistence.entity.PaymentEntity;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

/** Payment attempts, successful and failed alike. */
public interface PaymentRepository extends JpaRepository<PaymentEntity, String> {

    List<PaymentEntity> findByBookingId(String bookingId);

    Optional<PaymentEntity> findByTransactionId(String transactionId);

    List<PaymentEntity> findByStatus(String status);

    List<PaymentEntity> findAllByOrderByCreatedAtDesc();

    /** Guards against paying for the same booking twice. */
    boolean existsByBookingIdAndStatus(String bookingId, String status);
}
