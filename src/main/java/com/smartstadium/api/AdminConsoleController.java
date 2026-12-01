package com.smartstadium.api;

import com.smartstadium.api.dto.BookingDtos.PaymentLine;
import com.smartstadium.api.dto.BookingDtos.SeatLine;
import com.smartstadium.domain.booking.BookingStatus;
import com.smartstadium.domain.match.Match;
import com.smartstadium.domain.stadium.Stadium;
import com.smartstadium.domain.stadium.Stand;
import com.smartstadium.domain.user.Account;
import com.smartstadium.payment.PaymentState;
import com.smartstadium.persistence.entity.BookingEntity;
import com.smartstadium.persistence.entity.PaymentEntity;
import com.smartstadium.payment.PaymentService;
import com.smartstadium.service.AccountService;
import com.smartstadium.service.AdminCatalogService;
import com.smartstadium.service.BookingService;
import com.smartstadium.service.CurrentAccountResolver;
import com.smartstadium.service.SeatInventoryService;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

import java.math.BigDecimal;
import java.util.Comparator;
import java.util.List;
import java.util.Map;

/**
 * The administrator's view of the running system: who registered, what was booked, what
 * was paid, how full the stadium is, and what a section costs.
 *
 * <p>Every endpoint goes through {@link CurrentAccountResolver#requireAdmin}, so a
 * customer's token is refused even if they find the URL. These sit alongside the
 * existing {@code AdminController} rather than replacing it, so nothing that already
 * worked is disturbed.</p>
 */
@RestController
@RequestMapping("/api/admin")
public class AdminConsoleController {

    private final CurrentAccountResolver resolver;
    private final AccountService accounts;
    private final BookingService bookings;
    private final PaymentService payments;
    private final SeatInventoryService inventory;
    private final AdminCatalogService catalog;

    public AdminConsoleController(CurrentAccountResolver resolver, AccountService accounts,
                                  BookingService bookings, PaymentService payments,
                                  SeatInventoryService inventory, AdminCatalogService catalog) {
        this.resolver = resolver;
        this.accounts = accounts;
        this.bookings = bookings;
        this.payments = payments;
        this.inventory = inventory;
        this.catalog = catalog;
    }

    // ---------------------------------------------------------------- people

    /** Everyone registered, newest first. No password hash is ever included. */
    @GetMapping("/users")
    public List<UserRow> users(@RequestHeader(value = "Authorization", required = false) String auth) {
        admin(auth);
        return accounts.findAll().stream()
                .sorted(Comparator.comparing(Account::getCreatedAt).reversed())
                .map(account -> new UserRow(
                        account.getId(), account.getFullName(), account.getUsername(),
                        account.getEmail(), account.getPhoneNumber(), account.getRole().name(),
                        account.getCreatedAt().toString(),
                        bookings.findForAccount(account.getId()).size()))
                .toList();
    }

    // ---------------------------------------------------------------- money

    /** Every booking in the system, whoever made it. */
    @GetMapping("/bookings")
    public List<AdminBooking> allBookings(@RequestHeader(value = "Authorization", required = false)
                                          String auth) {
        admin(auth);
        return accounts.findAll().stream()
                .flatMap(account -> bookings.findForAccount(account.getId()).stream()
                        .map(row -> toAdminBooking(row, account)))
                .sorted(Comparator.comparing(AdminBooking::createdAt).reversed())
                .toList();
    }

    /** Every payment attempt, successful and failed, newest first. */
    @GetMapping("/payments")
    public List<PaymentLine> allPayments(@RequestHeader(value = "Authorization", required = false)
                                         String auth) {
        admin(auth);
        return payments.all().stream().map(PaymentLine::of).toList();
    }

    // ---------------------------------------------------------------- seats

    /** How full every section is, so an administrator can see where seats remain. */
    @GetMapping("/availability")
    public List<SectionRow> availability(@RequestHeader(value = "Authorization", required = false)
                                         String auth) {
        admin(auth);
        return inventory.getStadiums().stream()
                .flatMap(stadium -> stadium.getStands().stream()
                        .flatMap(stand -> stand.getSections().stream()
                                .map(section -> new SectionRow(
                                        stadium.getId(), stadium.getName(),
                                        stand.getId(), stand.getName(),
                                        section.getId(), section.getCode(), section.getName(),
                                        section.getCategory().name(),
                                        section.getBasePrice().toPlainString(),
                                        section.getCapacity(),
                                        section.getAvailableSeatCount()))))
                .toList();
    }

    /** Sets a new base price for a section. Held and booked seats keep what they cost. */
    @PostMapping("/sections/{sectionId}/price")
    public Map<String, Object> reprice(@RequestHeader(value = "Authorization", required = false)
                                       String auth,
                                       @PathVariable String sectionId,
                                       @RequestBody RepriceRequest request) {
        admin(auth);
        if (request.basePrice() == null || request.basePrice().signum() <= 0) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "Enter a price greater than zero.");
        }
        try {
            int changed = inventory.repriceSection(
                    request.stadiumId(), request.standId(), sectionId, request.basePrice());
            return Map.of(
                    "message", changed == 0
                            ? "No seats changed: every seat in this section is held or sold."
                            : changed + " seat(s) repriced.",
                    "seatsChanged", changed);
        } catch (IllegalArgumentException ex) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, ex.getMessage());
        } catch (IllegalStateException ex) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, ex.getMessage());
        }
    }

    // ---------------------------------------------------------------- summary

    /** Headline numbers for the top of the admin page. */
    @GetMapping("/overview")
    public Map<String, Object> overview(@RequestHeader(value = "Authorization", required = false)
                                        String auth) {
        admin(auth);

        List<PaymentEntity> allPayments = payments.all();
        BigDecimal taken = allPayments.stream()
                .filter(payment -> PaymentState.SUCCESS.name().equals(payment.getStatus()))
                .map(payment -> new BigDecimal(payment.getAmount()))
                .reduce(BigDecimal.ZERO, BigDecimal::add);

        int capacity = 0;
        long free = 0;
        for (Stadium stadium : inventory.getStadiums()) {
            for (Stand stand : stadium.getStands()) {
                capacity += stand.getCapacity();
                free += stand.getAvailableSeatCount();
            }
        }

        return Map.ofEntries(
                Map.entry("registeredAccounts", accounts.count()),
                Map.entry("stadiums", catalog.stadiumCount()),
                Map.entry("matches", catalog.matchCount()),
                Map.entry("capacity", capacity),
                Map.entry("seatsAvailable", free),
                Map.entry("seatsTaken", capacity - free),
                Map.entry("bookingsConfirmed", bookings.countByStatus(BookingStatus.CONFIRMED)),
                Map.entry("bookingsPending", bookings.countByStatus(BookingStatus.PENDING)),
                Map.entry("bookingsExpired", bookings.countByStatus(BookingStatus.EXPIRED)),
                Map.entry("paymentsSuccessful", allPayments.stream()
                        .filter(p -> PaymentState.SUCCESS.name().equals(p.getStatus())).count()),
                Map.entry("paymentsFailed", allPayments.stream()
                        .filter(p -> PaymentState.FAILED.name().equals(p.getStatus())).count()),
                Map.entry("revenue", taken.toPlainString()));
    }

    // ---------------------------------------------------------------- helpers

    private void admin(String authorization) {
        try {
            resolver.requireAdmin(authorization);
        } catch (SecurityException ex) {
            boolean anonymous = resolver.resolve(authorization).isEmpty();
            throw new ResponseStatusException(
                    anonymous ? HttpStatus.UNAUTHORIZED : HttpStatus.FORBIDDEN, ex.getMessage());
        }
    }

    private AdminBooking toAdminBooking(BookingEntity row, Account owner) {
        Match match = catalog.findMatch(row.getMatchId()).orElse(null);
        List<SeatLine> seats = BookingStatus.PENDING.name().equals(row.getStatus())
                ? List.of()
                : bookings.seatsOf(row.getId()).stream().map(SeatLine::of).toList();
        PaymentEntity paid = payments.successfulPayment(row.getId()).orElse(null);

        return new AdminBooking(
                row.getId(),
                row.getReference(),
                row.getStatus(),
                owner.getFullName(),
                owner.getEmail(),
                match == null ? "Match" : match.getHomeTeam() + " v " + match.getAwayTeam(),
                match == null ? "" : match.getStadium().getName(),
                row.getTotalAmount(),
                row.getCreatedAt(),
                BookingStatus.PENDING.name().equals(row.getStatus())
                        ? bookings.heldSeatIds(row.getId()).size()
                        : seats.size(),
                paid == null ? null : paid.getTransactionId(),
                paid == null ? "UNPAID" : paid.getMethod());
    }

    // ---------------------------------------------------------------- shapes

    public record UserRow(String id, String fullName, String username, String email,
                          String phoneNumber, String role, String createdAt, int bookings) {
    }

    public record AdminBooking(String id, String reference, String status, String customerName,
                               String customerEmail, String matchName, String stadiumName,
                               String totalAmount, String createdAt, int seatCount,
                               String transactionId, String paymentMethod) {
    }

    public record SectionRow(String stadiumId, String stadiumName, String standId, String standName,
                             String sectionId, String code, String name, String category,
                             String basePrice, int capacity, long availableSeats) {
    }

    /** The stand and stadium are sent so the section can be found without a global scan. */
    public record RepriceRequest(String stadiumId, String standId, BigDecimal basePrice) {
    }
}
