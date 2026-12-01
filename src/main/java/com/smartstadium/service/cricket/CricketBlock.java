package com.smartstadium.service.cricket;

import java.math.BigDecimal;

import com.smartstadium.domain.seat.SeatCategory;
import com.smartstadium.service.bowl.SeatingArea;

/** A lettered block of open seating, such as STQ (Sachin Tendulkar Pavilion, block Q). */
public final class CricketBlock extends SeatingArea {
    private final CricketStand stand;
    private final CricketStand.BlockRow row;
    private final String letter;

    public CricketBlock(CricketStand stand, CricketStand.BlockRow row, String letter) {
        this.stand = stand;
        this.row = row;
        this.letter = letter;
    }

    @Override public String code() { return stand.shortCode() + letter; }

    /** The Grand Stand's levels have names of their own on the chart. */
    @Override public String name() {
        return switch (code()) {
            case "GSL2" -> "Level 2";
            case "GSSP" -> "Sharad Pawar Level";
            case "GSAW" -> "Ajit Wadekar Level";
            default -> row.ring().displayName();
        };
    }

    @Override public SeatCategory category() { return row.ring().category(); }
    @Override public BigDecimal basePrice() { return stand.priced(row.ring().basePrice()); }
    @Override public int rows() { return row.ring().rows(); }
    @Override public int seatsPerRow() { return row.ring().seatsAcross(row.degreesPerBlock()); }
}
