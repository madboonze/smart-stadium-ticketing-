package com.smartstadium.service.bowl;

import com.smartstadium.domain.seat.Seat;
import com.smartstadium.domain.stadium.Section;

import java.util.Random;

/**
 * Books some seats before the demo starts so the stadium does not look empty. The West Stand,
 * Block 227 and Skybox 11 are sold out, to show how that looks.
 */
public final class DemoCrowd {

    private DemoCrowd() {
    }

    public static void fill(Zone zone, Section section) {
        boolean soldOut = zone == Zone.WEST || section.getCode().equals("227") || section.getCode().equals("SB11");
        Random random = new Random(section.getCode().hashCode());
        for (Seat seat : section.getSeats()) {
            if (soldOut || random.nextInt(100) < 16) {
                seat.hold();
                seat.confirmBooking();
            }
        }
    }
}
