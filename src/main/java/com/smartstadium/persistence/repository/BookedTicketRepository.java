package com.smartstadium.persistence.repository;

import com.smartstadium.persistence.entity.BookedTicketEntity;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

/** The individual seats inside bookings. */
public interface BookedTicketRepository extends JpaRepository<BookedTicketEntity, String> {

    List<BookedTicketEntity> findByBookingId(String bookingId);

    Optional<BookedTicketEntity> findByTicketNumber(String ticketNumber);

    List<BookedTicketEntity> findByMatchId(String matchId);

    /**
     * Live tickets for a seat at a match. The unique index already prevents a second one
     * being written; this is the readable check that produces a helpful error first.
     */
    List<BookedTicketEntity> findByMatchIdAndSeatIdAndStatusNot(String matchId, String seatId,
                                                                String excludedStatus);
}
