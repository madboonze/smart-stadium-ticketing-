package com.smartstadium.service.bowl;

import com.smartstadium.domain.seat.SeatCategory;

/** The three levels of open seating, with the size and price of a block on each. */
public enum Tier {
    LOWER("Lower Tier", 1, SeatCategory.PREMIUM, 1000, 8, 12),
    MIDDLE("Middle Tier", 2, SeatCategory.REGULAR, 1250, 8, 12),
    UPPER("Upper Tier", 3, SeatCategory.REGULAR, 850, 10, 14);

    private final String displayName;
    private final int level;
    private final SeatCategory category;
    private final int basePrice;
    private final int rows;
    private final int seatsPerRow;

    Tier(String displayName, int level, SeatCategory category, int basePrice, int rows, int seatsPerRow) {
        this.displayName = displayName;
        this.level = level;
        this.category = category;
        this.basePrice = basePrice;
        this.rows = rows;
        this.seatsPerRow = seatsPerRow;
    }

    public String displayName() { return displayName; }
    public int level() { return level; }
    public SeatCategory category() { return category; }
    public int basePrice() { return basePrice; }
    public int rows() { return rows; }
    public int seatsPerRow() { return seatsPerRow; }
}
