package com.smartstadium.service;

import com.smartstadium.domain.booking.Booking;
import com.smartstadium.domain.booking.BookingStatus;
import com.smartstadium.domain.match.Match;
import com.smartstadium.domain.seat.Seat;
import com.smartstadium.domain.stadium.Stadium;
import com.smartstadium.domain.user.Account;
import com.smartstadium.domain.user.User;
import com.smartstadium.persistence.InventoryStore;
import com.smartstadium.persistence.entity.BookedTicketEntity;
import com.smartstadium.persistence.entity.BookingEntity;
import com.smartstadium.persistence.entity.SeatHoldEntity;
import com.smartstadium.persistence.repository.BookedTicketRepository;
import com.smartstadium.persistence.repository.BookingRepository;
import com.smartstadium.persistence.repository.SeatHoldRepository;
import com.smartstadium.ticketing.BookingReference;
import com.smartstadium.ticketing.DigitalTicket;
import com.smartstadium.ticketing.TicketService;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.concurrent.ConcurrentHashMap;
import java.util.logging.Logger;

/**
 * The booking workflow: hold, pay, confirm.
 *
 * <p>Choosing seats no longer sells them. {@link #createPending} puts the seats on a
 * short hold and writes a PENDING booking; only a successful payment turns that into a
 * CONFIRMED one with tickets. An abandoned checkout expires and the seats go back on
 * sale, which is what {@link #releaseExpired()} does on a timer.</p>
 *
 * <p>The live {@link Booking} objects are kept in memory alongside the database rows,
 * because a {@code Booking} holds references to the live {@link Seat} objects that the
 * rest of the application shares. The database is the record; memory is the single live
 * copy, exactly as {@code SeatInventoryService} already works.</p>
 *
 * <p>Every method that changes seats is {@code synchronized} on this service, and the
 * database additionally carries a unique index on {@code (match_id, seat_id)}. Two
 * customers racing for the last seat are therefore stopped twice over: once in Java, and
 * once by the database if the Java check were ever bypassed.</p>
 */
@Service
public class BookingService {

    private static final Logger LOG = Logger.getLogger(BookingService.class.getName());

    /** How long a customer has to pay before the seats go back on sale. */
    public static final Duration HOLD_TIME = Duration.ofMinutes(10);

    /** The most seats one booking may contain. */
    public static final int MAX_SEATS = 8;

    private final SeatInventoryService inventory;
    private final AdminCatalogService catalog;
    private final TicketService tickets;
    private final BookingRepository bookings;
    private final BookedTicketRepository bookedTickets;
    private final SeatHoldRepository holds;
    private final InventoryStore store;

    /** Live bookings by id, for the ones still being paid for. */
    private final Map<String, Booking> live = new ConcurrentHashMap<>();

    public BookingService(SeatInventoryService inventory, AdminCatalogService catalog,
                          TicketService tickets, BookingRepository bookings,
                          BookedTicketRepository bookedTickets, SeatHoldRepository holds,
                          InventoryStore store) {
        this.inventory = inventory;
        this.catalog = catalog;
        this.tickets = tickets;
        this.bookings = bookings;
        this.bookedTickets = bookedTickets;
        this.holds = holds;
        this.store = store;
    }

    // ---------------------------------------------------------------- creating

    /**
     * Puts seats on hold and records a PENDING booking. No money is taken here and no
     * ticket is issued; that happens when a payment succeeds.
     *
     * @throws IllegalArgumentException if the match, stadium or a seat is unknown, or the
     *                                  seat count is out of range
     * @throws IllegalStateException    if a seat has been taken in the meantime
     */
    public synchronized BookingEntity createPending(Account account, String stadiumId,
                                                    String matchId, List<String> seatIds) {
        if (seatIds == null || seatIds.isEmpty()) {
            throw new IllegalArgumentException("Choose at least one seat.");
        }
        List<String> wantedIds = seatIds.stream().distinct().toList();
        if (wantedIds.size() > MAX_SEATS) {
            throw new IllegalArgumentException("You can book up to " + MAX_SEATS + " seats at once.");
        }

        Match match = catalog.findMatch(matchId)
                .orElseThrow(() -> new IllegalArgumentException("Match not found."));
        Stadium stadium = inventory.findStadium(stadiumId)
                .orElseThrow(() -> new IllegalArgumentException("Stadium not found."));

        // A booking row has foreign keys to football_match and stadium, and some
        // fixtures live only in memory: the built-in demo match is rebuilt on every
        // start and never saved, so inserting a booking against it would be rejected by
        // the database. Both rows are upserted here, by their own fixed ids, so the
        // references are guaranteed to resolve. Repeating this is harmless.
        store.persistMatch(match);
        store.persistStadiumRow(stadium);

        // Expired holds are cleared first, so an abandoned checkout never blocks a seat
        // somebody is trying to buy now.
        releaseExpired();

        List<Seat> seats = new ArrayList<>(wantedIds.size());
        for (String seatId : wantedIds) {
            Seat seat = inventory.findSeat(stadiumId, seatId)
                    .orElseThrow(() -> new IllegalArgumentException("Seat not found: " + seatId));
            if (!seat.isAvailable()) {
                throw new IllegalStateException("Seat " + seat.getLabel() + " has just been taken.");
            }
            seats.add(seat);
        }

        // The Booking constructor holds every seat, so after this line the seats are off
        // the market. Anything that fails below must release them again.
        Booking booking = new Booking(toUser(account), match, seats);
        try {
            Instant now = Instant.now();
            Instant expiry = now.plus(HOLD_TIME);

            BookingEntity row = new BookingEntity(
                    booking.getId(), account.getId(), match.getId(), stadiumId,
                    BookingReference.forBooking(booking.getId(), booking.getCreatedAt()).value(),
                    booking.getTotal().toPlainString(),
                    BookingStatus.PENDING.name(),
                    now.toString(), expiry.toString());
            bookings.save(row);

            for (Seat seat : seats) {
                holds.save(new SeatHoldEntity(
                        java.util.UUID.randomUUID().toString(), seat.getId(), match.getId(),
                        booking.getId(), now.toString(), expiry.toString()));
            }
            // Written after the rows above so a failure there leaves no half-sold seat.
            seats.forEach(inventory::saveSeatStatus);

            live.put(booking.getId(), booking);
            return row;
        } catch (RuntimeException ex) {
            // Put the seats back rather than leaving them held by a booking that was
            // never recorded.
            booking.cancel();
            seats.forEach(inventory::saveSeatStatus);
            throw ex;
        }
    }

    // ---------------------------------------------------------------- settling

    /**
     * Turns a paid PENDING booking into a CONFIRMED one and issues its tickets.
     *
     * <p>Called by {@code PaymentService} once a processor has succeeded, never by a
     * controller directly: a booking must not be confirmable without a payment.</p>
     */
    public synchronized List<DigitalTicket> confirm(String bookingId) {
        BookingEntity row = bookings.findById(bookingId)
                .orElseThrow(() -> new IllegalArgumentException("Booking not found."));
        if (BookingStatus.CONFIRMED.name().equals(row.getStatus())) {
            // Already paid for: hand back the tickets rather than charging again.
            return ticketsFor(row);
        }
        if (!BookingStatus.PENDING.name().equals(row.getStatus())) {
            throw new IllegalStateException("This booking can no longer be confirmed.");
        }
        Booking booking = live.get(bookingId);
        if (booking == null) {
            throw new IllegalStateException(
                    "This booking has expired and its seats were released. Please choose them again.");
        }

        booking.confirm();
        booking.getSeats().forEach(inventory::saveSeatStatus);

        List<DigitalTicket> issued = tickets.issue(booking);
        for (DigitalTicket ticket : issued) {
            bookedTickets.save(new BookedTicketEntity(
                    ticket.ticketId(), row.getId(), ticket.seatId(), row.getMatchId(),
                    ticket.ticketId(), ticket.seatLabel(),
                    ticket.price().toPlainString(), TicketState.ISSUED.name()));
        }

        row.setStatus(BookingStatus.CONFIRMED.name());
        row.setExpiresAt(null);
        bookings.save(row);
        holds.deleteByBookingId(row.getId());
        live.remove(bookingId);
        return issued;
    }

    /** Cancels a PENDING booking at the customer's request and frees its seats. */
    public synchronized void cancelPending(String bookingId) {
        BookingEntity row = bookings.findById(bookingId)
                .orElseThrow(() -> new IllegalArgumentException("Booking not found."));
        if (!BookingStatus.PENDING.name().equals(row.getStatus())) {
            throw new IllegalStateException("Only a booking awaiting payment can be cancelled here.");
        }
        settle(row, BookingStatus.CANCELLED);
    }

    /**
     * Releases every PENDING booking whose hold has run out.
     *
     * <p>Runs on a timer, and also just before new seats are held, so a seat is never
     * blocked by a checkout somebody walked away from.</p>
     */
    @Scheduled(fixedDelay = 60_000, initialDelay = 60_000)
    public synchronized void releaseExpired() {
        List<BookingEntity> stale = bookings.findByStatusAndExpiresAtLessThan(
                BookingStatus.PENDING.name(), Instant.now().toString());
        for (BookingEntity row : stale) {
            settle(row, BookingStatus.EXPIRED);
            LOG.info("Released the seats held by expired booking " + row.getReference());
        }
    }

    /**
     * Clears bookings left mid-payment when the server stopped.
     *
     * <p>Their live {@link Booking} objects are gone, so they could never be confirmed.
     * Marking them expired here is what puts their seats back on sale.</p>
     */
    @EventListener(ApplicationReadyEvent.class)
    public synchronized void releaseOrphansOnStartup() {
        List<BookingEntity> orphans = bookings.findByStatus(BookingStatus.PENDING.name());
        for (BookingEntity row : orphans) {
            settle(row, BookingStatus.EXPIRED);
        }
        if (!orphans.isEmpty()) {
            LOG.info("Released " + orphans.size() + " booking(s) left unpaid when the server stopped.");
        }
    }

    /** Frees the seats of a pending booking and records why. */
    private void settle(BookingEntity row, BookingStatus outcome) {
        Booking booking = live.remove(row.getId());
        if (booking != null && booking.getStatus() == BookingStatus.PENDING) {
            booking.cancel();
            booking.getSeats().forEach(inventory::saveSeatStatus);
        } else {
            // No live object, which happens after a restart: fall back to the hold rows.
            for (SeatHoldEntity hold : holds.findByBookingId(row.getId())) {
                inventory.findSeat(row.getStadiumId(), hold.getSeatId())
                        .ifPresent(this::releaseQuietly);
            }
        }
        holds.deleteByBookingId(row.getId());
        row.setStatus(outcome.name());
        row.setExpiresAt(null);
        bookings.save(row);
    }

    /** A seat that is not held any more is already where we want it, so this is not an error. */
    private void releaseQuietly(Seat seat) {
        try {
            seat.releaseHold();
            inventory.saveSeatStatus(seat);
        } catch (IllegalStateException ex) {
            LOG.fine("Seat " + seat.getLabel() + " was not held: " + ex.getMessage());
        }
    }

    // ---------------------------------------------------------------- reading

    @Transactional(readOnly = true)
    public Optional<BookingEntity> find(String bookingId) {
        return bookingId == null ? Optional.empty() : bookings.findById(bookingId);
    }

    @Transactional(readOnly = true)
    public List<BookingEntity> findForAccount(String accountId) {
        return bookings.findByUserIdOrderByCreatedAtDesc(accountId);
    }

    @Transactional(readOnly = true)
    public List<BookedTicketEntity> seatsOf(String bookingId) {
        return bookedTickets.findByBookingId(bookingId);
    }

    /** The seat ids a pending booking is holding, for the checkout summary. */
    @Transactional(readOnly = true)
    public List<String> heldSeatIds(String bookingId) {
        return holds.findByBookingId(bookingId).stream().map(SeatHoldEntity::getSeatId).toList();
    }

    /** The live booking, while it is still being paid for. */
    public Optional<Booking> liveBooking(String bookingId) {
        return Optional.ofNullable(live.get(bookingId));
    }

    /**
     * Re-issues the tickets of a confirmed booking, for the tickets page.
     *
     * <p>The QR payload is signed again from the saved ticket id and booking reference,
     * which produces exactly the original code. That is why the payload itself never has
     * to be stored.</p>
     */
    public List<DigitalTicket> ticketsFor(BookingEntity row) {
        return seatsOf(row.getId()).stream()
                .map(seat -> tickets.reissue(row.getReference(), seat.getTicketNumber(),
                        seat.getSeatId(), seat.getSeatLabel(), new BigDecimal(seat.getPrice())))
                .toList();
    }

    public BigDecimal totalOf(BookingEntity row) {
        return new BigDecimal(row.getTotalAmount());
    }

    public long countByStatus(BookingStatus status) {
        return bookings.countByStatus(status.name());
    }

    private static User toUser(Account account) {
        return new User(account.getId(), account.getFullName(), account.getEmail(), account.getRole());
    }

    /** The states a single seat's ticket can be in. */
    public enum TicketState {
        ISSUED,
        USED,
        CANCELLED
    }
}
