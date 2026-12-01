package com.smartstadium.persistence.repository;

import com.smartstadium.persistence.entity.BookingEntity;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

/**
 * Bookings in the database.
 *
 * <p>{@link #findByUserIdOrderByCreatedAtDesc} is what backs the "My bookings" page: it
 * is scoped to one account, so a customer can never read somebody else's history.</p>
 */
public interface BookingRepository extends JpaRepository<BookingEntity, String> {

    List<BookingEntity> findByUserIdOrderByCreatedAtDesc(String userId);

    Optional<BookingEntity> findByReference(String reference);

    List<BookingEntity> findByMatchId(String matchId);

    List<BookingEntity> findByStatus(String status);

    /** PENDING bookings whose expiry has passed, for the job that releases held seats. */
    List<BookingEntity> findByStatusAndExpiresAtLessThan(String status, String cutoff);

    long countByStatus(String status);
}
