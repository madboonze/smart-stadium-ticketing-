package com.smartstadium.domain.stadium;

import com.smartstadium.domain.seat.Seat;
import com.smartstadium.domain.seat.SeatCategory;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * Repricing rules.
 *
 * <p>The point of these is the invariant that a price change must never reach a seat
 * somebody is buying or has bought.</p>
 */
class SectionRepricingTest {

    private Section section() {
        Section section = new Section("sec-1", "N1", "North Lower",
                SeatCategory.REGULAR, new BigDecimal("100"));
        section.generateRows(2, 3);
        return section;
    }

    @Test
    void changesThePriceOfEverySeatStillOnSale() {
        Section section = section();

        int changed = section.reprice(new BigDecimal("150"));

        assertEquals(6, changed);
        assertEquals(new BigDecimal("150"), section.getBasePrice());
        for (Seat seat : section.getSeats()) {
            assertEquals(new BigDecimal("150"), seat.getBasePrice());
        }
    }

    @Test
    void leavesHeldAndBookedSeatsAtThePriceTheyWereTakenAt() {
        Section section = section();
        List<Seat> seats = section.getSeats();

        seats.get(0).hold();                       // mid-checkout
        seats.get(1).hold();
        seats.get(1).confirmBooking();             // already paid for

        int changed = section.reprice(new BigDecimal("200"));

        assertEquals(4, changed);
        assertEquals(new BigDecimal("100"), seats.get(0).getBasePrice());
        assertEquals(new BigDecimal("100"), seats.get(1).getBasePrice());
        assertEquals(new BigDecimal("200"), seats.get(2).getBasePrice());
        // The section's own asking price still moves, for seats sold from now on.
        assertEquals(new BigDecimal("200"), section.getBasePrice());
    }

    @Test
    void refusesAPriceThatIsNotPositive() {
        Section section = section();

        assertThrows(IllegalArgumentException.class, () -> section.reprice(BigDecimal.ZERO));
        assertThrows(IllegalArgumentException.class, () -> section.reprice(new BigDecimal("-5")));
        assertThrows(NullPointerException.class, () -> section.reprice(null));
        // Nothing changed after a rejected attempt.
        assertEquals(new BigDecimal("100"), section.getBasePrice());
    }

    @Test
    void aSeatRefusesToBeRepricedWhileItIsHeld() {
        Section section = section();
        Seat seat = section.getSeats().get(0);
        seat.hold();

        IllegalStateException problem = assertThrows(IllegalStateException.class,
                () -> seat.reprice(new BigDecimal("150")));

        assertTrue(problem.getMessage().contains("HELD"));
        assertEquals(new BigDecimal("100"), seat.getBasePrice());
    }

    @Test
    void repricingFlowsThroughToTheCategoryMultiplier() {
        Section vip = new Section("sec-2", "SB1", "Skybox 1",
                SeatCategory.VIP, new BigDecimal("100"));
        vip.generateRows(1, 1);
        Seat seat = vip.getSeats().get(0);
        BigDecimal before = seat.calculatePrice();

        vip.reprice(new BigDecimal("200"));

        // The multiplier is the seat subclass's business; what matters here is that
        // doubling the base doubles what the customer is asked for.
        assertEquals(0, before.multiply(new BigDecimal("2")).compareTo(seat.calculatePrice()));
    }
}
