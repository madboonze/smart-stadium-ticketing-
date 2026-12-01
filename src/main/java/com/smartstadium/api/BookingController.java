package com.smartstadium.api;

import com.smartstadium.api.dto.BookingDtos.BookingView;
import com.smartstadium.api.dto.BookingDtos.PaymentLine;
import com.smartstadium.api.dto.BookingDtos.PendingBooking;
import com.smartstadium.api.dto.BookingDtos.SeatLine;
import com.smartstadium.domain.booking.BookingStatus;
import com.smartstadium.domain.match.Match;
import com.smartstadium.domain.user.Account;
import com.smartstadium.payment.PaymentService;
import com.smartstadium.persistence.entity.BookingEntity;
import com.smartstadium.service.AdminCatalogService;
import com.smartstadium.service.BookingService;
import com.smartstadium.service.CurrentAccountResolver;
import com.smartstadium.service.SeatInventoryService;
import com.smartstadium.ticketing.DigitalTicket;
import com.smartstadium.ticketing.TicketPdfService;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;
import java.util.Map;
import java.util.Objects;

/**
 * Bookings.
 *
 * <p>Choosing seats no longer sells them: {@code POST /api/bookings} holds them and
 * creates a PENDING booking, and the customer is sent to the payment portal. The booking
 * becomes CONFIRMED only through {@code PaymentService}, so there is no way to obtain a
 * ticket without paying.</p>
 *
 * <p>Every endpoint here needs a signed-in account, and a customer can only ever see
 * their own bookings.</p>
 */
@RestController
@RequestMapping("/api/bookings")
public class BookingController {

    private final BookingService bookings;
    private final PaymentService payments;
    private final SeatInventoryService inventory;
    private final AdminCatalogService catalog;
    private final CurrentAccountResolver resolver;
    private final TicketPdfService pdfs;

    public BookingController(BookingService bookings, PaymentService payments,
                             SeatInventoryService inventory, AdminCatalogService catalog,
                             CurrentAccountResolver resolver, TicketPdfService pdfs) {
        this.bookings = bookings;
        this.payments = payments;
        this.inventory = inventory;
        this.catalog = catalog;
        this.resolver = resolver;
        this.pdfs = pdfs;
    }

    /** Holds the chosen seats and starts a booking that still has to be paid for. */
    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public PendingBooking create(@RequestHeader(value = "Authorization", required = false)
                                 String authorization,
                                 @RequestBody CreateBookingRequest request) {
        Account account = require(authorization);
        try {
            BookingEntity row = bookings.createPending(
                    account, request.stadiumId(), request.matchId(), request.seatIds());
            return PendingBooking.of(row, request.seatIds().stream().distinct().toList().size());
        } catch (IllegalStateException ex) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, ex.getMessage());
        } catch (IllegalArgumentException ex) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, ex.getMessage());
        }
    }

    /** The signed-in customer's bookings, newest first. */
    @GetMapping("/mine")
    public List<BookingView> mine(@RequestHeader(value = "Authorization", required = false)
                                  String authorization) {
        Account account = require(authorization);
        return bookings.findForAccount(account.getId()).stream().map(this::view).toList();
    }

    /** One booking, if it belongs to the signed-in customer. */
    @GetMapping("/{bookingId}")
    public BookingView one(@RequestHeader(value = "Authorization", required = false)
                           String authorization,
                           @PathVariable String bookingId) {
        return view(owned(authorization, bookingId));
    }

    /** The digital tickets of a confirmed booking, with their QR payloads. */
    @GetMapping("/{bookingId}/tickets")
    public List<DigitalTicket> tickets(@RequestHeader(value = "Authorization", required = false)
                                       String authorization,
                                       @PathVariable String bookingId) {
        BookingEntity row = owned(authorization, bookingId);
        if (!BookingStatus.CONFIRMED.name().equals(row.getStatus())) {
            throw new ResponseStatusException(HttpStatus.CONFLICT,
                    "Tickets are issued once the booking is paid for.");
        }
        return bookings.ticketsFor(row);
    }

    /** The whole booking as a printable PDF, one page per seat. */
    @GetMapping(value = "/{bookingId}/pdf", produces = MediaType.APPLICATION_PDF_VALUE)
    public ResponseEntity<byte[]> pdf(@RequestHeader(value = "Authorization", required = false)
                                      String authorization,
                                      @PathVariable String bookingId) {
        Account account = require(authorization);
        BookingEntity row = owned(authorization, bookingId);
        if (!BookingStatus.CONFIRMED.name().equals(row.getStatus())) {
            throw new ResponseStatusException(HttpStatus.CONFLICT,
                    "Tickets are issued once the booking is paid for.");
        }

        Match match = catalog.findMatch(row.getMatchId()).orElse(null);
        List<TicketPdfService.TicketPage> pages = bookings.ticketsFor(row).stream()
                .map(ticket -> new TicketPdfService.TicketPage(
                        match == null ? "Match" : match.getHomeTeam() + " v " + match.getAwayTeam(),
                        match == null ? stadiumName(row.getStadiumId()) : match.getStadium().getName(),
                        match == null ? "" : match.getStadium().getCity(),
                        match == null ? "" : String.valueOf(match.getKickoff()).replace('T', ' '),
                        account.getFullName(),
                        row.getReference(),
                        ticket.ticketId(),
                        ticket.seatLabel(),
                        ticket.price(),
                        ticket.qrPayload()))
                .toList();

        byte[] document;
        try {
            document = pdfs.build(pages);
        } catch (IllegalStateException | IllegalArgumentException ex) {
            throw new ResponseStatusException(HttpStatus.INTERNAL_SERVER_ERROR, ex.getMessage());
        }

        return ResponseEntity.ok()
                .header(HttpHeaders.CONTENT_DISPOSITION,
                        "attachment; filename=\"smart-stadium-" + row.getReference() + ".pdf\"")
                .contentType(MediaType.APPLICATION_PDF)
                .body(document);
    }

    /** Gives up a booking that has not been paid for and frees its seats. */
    @PostMapping("/{bookingId}/cancel")
    public Map<String, String> cancel(@RequestHeader(value = "Authorization", required = false)
                                      String authorization,
                                      @PathVariable String bookingId) {
        BookingEntity row = owned(authorization, bookingId);
        try {
            bookings.cancelPending(row.getId());
            return Map.of("message", "The seats were released.");
        } catch (IllegalStateException ex) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, ex.getMessage());
        } catch (IllegalArgumentException ex) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, ex.getMessage());
        }
    }

    // ---------------------------------------------------------------- helpers

    private Account require(String authorization) {
        return resolver.resolve(authorization)
                .orElseThrow(() -> new ResponseStatusException(
                        HttpStatus.UNAUTHORIZED, "Sign in to book seats."));
    }

    /** The booking, but only if the signed-in customer owns it. */
    private BookingEntity owned(String authorization, String bookingId) {
        Account account = require(authorization);
        BookingEntity row = bookings.find(bookingId)
                .orElseThrow(() -> new ResponseStatusException(
                        HttpStatus.NOT_FOUND, "Booking not found."));
        if (!row.getUserId().equals(account.getId())) {
            // Deliberately the same answer as a missing booking, so this endpoint cannot
            // be used to discover which booking ids exist.
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Booking not found.");
        }
        return row;
    }

    /**
     * Builds the view of a booking.
     *
     * <p>A PENDING booking has no ticket rows yet, so its seats are read from the holds
     * and priced from the live inventory. A settled one reads its saved ticket rows,
     * which keep the price that was actually paid.</p>
     */
    private BookingView view(BookingEntity row) {
        List<SeatLine> seats;
        if (BookingStatus.PENDING.name().equals(row.getStatus())) {
            seats = bookings.heldSeatIds(row.getId()).stream()
                    .map(seatId -> inventory.findSeat(row.getStadiumId(), seatId).orElse(null))
                    .filter(Objects::nonNull)
                    .map(seat -> new SeatLine(null, seat.getId(), seat.getLabel(),
                            seat.calculatePrice().toPlainString(), seat.getStatus().name()))
                    .toList();
        } else {
            seats = bookings.seatsOf(row.getId()).stream().map(SeatLine::of).toList();
        }

        List<PaymentLine> attempts = payments.forBooking(row.getId()).stream()
                .map(PaymentLine::of).toList();

        Match match = catalog.findMatch(row.getMatchId()).orElse(null);
        return new BookingView(
                row.getId(),
                row.getReference(),
                row.getStatus(),
                row.getMatchId(),
                match == null ? "Match" : match.getHomeTeam() + " v " + match.getAwayTeam(),
                row.getStadiumId(),
                match == null ? stadiumName(row.getStadiumId()) : match.getStadium().getName(),
                match == null ? "" : match.getStadium().getCity(),
                match == null ? null : String.valueOf(match.getKickoff()),
                row.getTotalAmount(),
                row.getCreatedAt(),
                row.getExpiresAt(),
                seats,
                attempts);
    }

    private String stadiumName(String stadiumId) {
        return inventory.findStadium(stadiumId)
                .map(stadium -> stadium.getName())
                .orElse("Stadium");
    }

    /** Seat ids are resolved against the live inventory, so only the ids are sent. */
    public record CreateBookingRequest(String stadiumId, String matchId, List<String> seatIds) {
    }
}
