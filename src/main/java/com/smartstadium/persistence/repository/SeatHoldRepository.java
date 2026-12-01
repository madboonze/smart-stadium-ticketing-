package com.smartstadium.persistence.repository;

import com.smartstadium.persistence.entity.SeatHoldEntity;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

/** Temporary seat holds taken while a customer is in the payment portal. */
public interface SeatHoldRepository extends JpaRepository<SeatHoldEntity, String> {

    List<SeatHoldEntity> findByBookingId(String bookingId);

    List<SeatHoldEntity> findByMatchId(String matchId);

    /** Holds that have run out, which the cleanup job deletes to free their seats. */
    List<SeatHoldEntity> findByExpiresAtLessThan(String cutoff);

    /** A derived delete needs its own transaction and a {@code @Modifying} marker. */
    @Modifying
    @Transactional
    void deleteByBookingId(String bookingId);
}
