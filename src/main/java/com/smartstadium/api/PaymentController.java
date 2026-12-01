package com.smartstadium.api;

import com.smartstadium.api.dto.BookingDtos.PaymentOutcome;
import com.smartstadium.domain.user.Account;
import com.smartstadium.payment.PaymentMethod;
import com.smartstadium.payment.PaymentRequest;
import com.smartstadium.payment.PaymentService;
import com.smartstadium.service.BookingService;
import com.smartstadium.service.CurrentAccountResolver;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;
import java.util.Map;

/**
 * The payment portal's API.
 *
 * <p>One endpoint takes a payment, whichever of the three methods was chosen; the
 * {@code PaymentService} routes it to the processor that handles it.</p>
 *
 * <p>The card number, CVV and banking password a form may carry are read and dropped.
 * They are never logged and never written to the database, and nothing in this class
 * puts them in a response.</p>
 */
@RestController
@RequestMapping("/api/payments")
public class PaymentController {

    private final PaymentService payments;
    private final CurrentAccountResolver resolver;

    public PaymentController(PaymentService payments, CurrentAccountResolver resolver) {
        this.payments = payments;
        this.resolver = resolver;
    }

    /** The methods the portal offers, and the banks behind net banking. */
    @GetMapping("/methods")
    public Map<String, Object> methods() {
        return Map.of(
                "methods", List.of(
                        Map.of("code", PaymentMethod.APPLE_PAY.name(),
                                "name", PaymentMethod.APPLE_PAY.displayName()),
                        Map.of("code", PaymentMethod.CARD.name(),
                                "name", PaymentMethod.CARD.displayName()),
                        Map.of("code", PaymentMethod.NET_BANKING.name(),
                                "name", PaymentMethod.NET_BANKING.displayName())),
                "banks", payments.banks(),
                "holdMinutes", BookingService.HOLD_TIME.toMinutes(),
                "simulated", true);
    }

    /** Pays for a pending booking. A failure is a normal answer, not an error. */
    @PostMapping
    public PaymentOutcome pay(@RequestHeader(value = "Authorization", required = false)
                              String authorization,
                              @RequestBody PayRequest body) {
        Account account = resolver.resolve(authorization)
                .orElseThrow(() -> new ResponseStatusException(
                        HttpStatus.UNAUTHORIZED, "Sign in to pay for a booking."));

        if (body.bookingId() == null || body.bookingId().isBlank()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Which booking is this for?");
        }

        PaymentMethod method;
        try {
            method = PaymentMethod.parse(body.method());
        } catch (IllegalArgumentException ex) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, ex.getMessage());
        }

        PaymentRequest form = new PaymentRequest(
                method, body.bookingId(), null,
                body.cardHolder(), body.cardNumber(), body.expiry(), body.cvv(),
                body.bankCode(), body.bankUserId(), body.bankPassword(), body.walletToken());

        try {
            PaymentService.Outcome outcome = payments.pay(account.getId(), body.bookingId(), method, form);
            return new PaymentOutcome(outcome.successful(), outcome.transactionId(),
                    outcome.message(), outcome.bookingReference(), body.bookingId());
        } catch (SecurityException ex) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, ex.getMessage());
        } catch (IllegalArgumentException ex) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, ex.getMessage());
        } catch (IllegalStateException ex) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, ex.getMessage());
        }
    }

    /**
     * What the payment form sends.
     *
     * <p>Only the fields belonging to the chosen method are filled in; the rest arrive
     * null and are ignored by the processor that runs.</p>
     */
    public record PayRequest(
            String bookingId,
            String method,
            String cardHolder,
            String cardNumber,
            String expiry,
            String cvv,
            String bankCode,
            String bankUserId,
            String bankPassword,
            String walletToken) {
    }
}
