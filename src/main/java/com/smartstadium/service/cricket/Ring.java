package com.smartstadium.service.cricket;

import com.smartstadium.domain.seat.SeatCategory;

/** The three rings of Wankhede, from the boundary outwards. */
public enum Ring {
    LOWER("Lower Tier", SeatCategory.PREMIUM, 600, 8, 44.0),
    UPPER("Upper Tier", SeatCategory.REGULAR, 500, 9, 55.5),
    TOP("Top Tier", SeatCategory.REGULAR, 350, 7, 65.5);

    private final String displayName;
    private final SeatCategory category;
    private final int basePrice;
    private final int rows;
    private final double radius;

    Ring(String displayName, SeatCategory category, int basePrice, int rows, double radius) {
        this.displayName = displayName;
        this.category = category;
        this.basePrice = basePrice;
        this.rows = rows;
        this.radius = radius;
    }

    /** How many seats fit in one row of a block that is this many degrees wide. */
    public int seatsAcross(double degrees) {
        return Math.max(4, (int) ((Math.toRadians(degrees) * radius - 1.0) / 0.85));
    }

    public String displayName() { return displayName; }
    public SeatCategory category() { return category; }
    public int basePrice() { return basePrice; }
    public int rows() { return rows; }
}
