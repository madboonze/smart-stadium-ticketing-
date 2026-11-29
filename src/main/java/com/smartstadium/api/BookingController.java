package com.smartstadium.api;

import com.smartstadium.domain.booking.Booking;
import com.smartstadium.domain.match.Match;
import com.smartstadium.domain.user.User;
import com.smartstadium.domain.user.UserRole;
import com.smartstadium.service.AdminCatalogService;
import com.smartstadium.service.SeatInventoryService;
import com.smartstadium.ticketing.DigitalTicket;
import com.smartstadium.ticketing.TicketService;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;
import java.util.UUID;

/** Guest checkout: books the chosen seats and returns their digital tickets. No payment is taken. */
@RestController
@RequestMapping("/api/bookings")
public class BookingController {
    static final int MAX_SEATS = 8;

    private final SeatInventoryService inventory;
    private final TicketService tickets;

    private final AdminCatalogService catalog;

    public BookingController(SeatInventoryService inventory, TicketService tickets, AdminCatalogService catalog) {
        this.catalog = catalog;
        this.inventory = inventory;
        this.tickets = tickets;
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public List<DigitalTicket> book(@RequestBody BookingRequest request) {
        if (request.stadiumId() == null || request.seatIds() == null || request.seatIds().isEmpty()
                || request.seatIds().size() > MAX_SEATS) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "Choose between 1 and " + MAX_SEATS + " seats.");
        }
        Match match = catalog.findMatch(request.matchId() == null ? "match-001" : request.matchId())
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.BAD_REQUEST, "Match not found."));
        User guest = new User(UUID.randomUUID().toString(), "Guest Fan",
                "guest@smartstadium.local", UserRole.CUSTOMER);
        try {
            Booking booking = inventory.book(guest, match, request.stadiumId(), request.seatIds());
            return tickets.issue(booking);
        } catch (IllegalStateException ex) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, ex.getMessage());
        } catch (IllegalArgumentException ex) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, ex.getMessage());
        }
    }

    public record BookingRequest(String stadiumId, String matchId, List<String> seatIds) {}
}
