package com.smartstadium.service.bowl;

import java.math.BigDecimal;

/**
 * The eight parts of the bowl, listed clockwise. The bowl is split into 28 equal "slots";
 * each zone owns a run of them, and a block's number says which slot it sits in.
 */
public enum Zone {
    NORTH("North Stand", "N", 0, 5, 100),
    NORTH_EAST("North-East Corner", "NE", 5, 3, 70),
    EAST("East Stand", "E", 8, 3, 80),
    SOUTH_EAST("South-East Corner", "SE", 11, 3, 70),
    SOUTH("South Stand", "S", 14, 5, 100),
    SOUTH_WEST("South-West Corner", "SW", 19, 3, 70),
    WEST("West Stand", "W", 22, 3, 80),
    NORTH_WEST("North-West Corner", "NW", 25, 3, 70);

    private final String displayName;
    private final String shortCode;
    private final int firstSlot;
    private final int slots;
    private final int pricePercent;

    Zone(String displayName, String shortCode, int firstSlot, int slots, int pricePercent) {
        this.displayName = displayName;
        this.shortCode = shortCode;
        this.firstSlot = firstSlot;
        this.slots = slots;
        this.pricePercent = pricePercent;
    }

    /** Scales a long-side price for this zone: seats at the side of the pitch cost the most. */
    public BigDecimal priced(int longSidePrice) {
        return BigDecimal.valueOf((long) longSidePrice * pricePercent / 100);
    }

    /** Skyboxes are only built into the four straight stands. */
    public boolean hasSkyboxes() {
        return shortCode.length() == 1;
    }

    public String displayName() { return displayName; }
    public String shortCode() { return shortCode; }
    public int firstSlot() { return firstSlot; }
    public int slots() { return slots; }
}
