package com.smartstadium.service.bowl;

import com.smartstadium.domain.seat.SeatCategory;

import java.math.BigDecimal;

/** A private glass box with two rows of leather armchairs. */
public final class Skybox extends SeatingArea {
    private final int number;

    public Skybox(int number) {
        this.number = number;
    }

    @Override public String code() { return "SB" + number; }
    @Override public String name() { return "Skybox " + number; }
    @Override public SeatCategory category() { return SeatCategory.VIP; }
    @Override public BigDecimal basePrice() { return BigDecimal.valueOf(1500); }
    @Override public int rows() { return 2; }
    @Override public int seatsPerRow() { return 5; }
}
