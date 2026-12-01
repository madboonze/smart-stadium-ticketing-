package com.smartstadium.service.cricket;

import java.math.BigDecimal;

import com.smartstadium.domain.seat.SeatCategory;
import com.smartstadium.service.bowl.SeatingArea;

/** A glass-fronted box with two rows of armchairs. */
public final class HospitalityBox extends SeatingArea {
    private final int number;

    public HospitalityBox(int number) {
        this.number = number;
    }

    @Override public String code() { return "BOX" + number; }
    @Override public String name() { return "Hospitality Box " + number; }
    @Override public SeatCategory category() { return SeatCategory.VIP; }
    @Override public BigDecimal basePrice() { return BigDecimal.valueOf(1200); }
    @Override public int rows() { return 2; }
    @Override public int seatsPerRow() { return 5; }
}
