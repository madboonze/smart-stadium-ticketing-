package com.smartstadium.service.bowl;

import com.smartstadium.domain.seat.SeatCategory;

import java.math.BigDecimal;

/** A numbered block of open seating, such as Block 232 (level 2, slot 32). */
public final class TierBlock extends SeatingArea {
    private final Zone zone;
    private final Tier tier;
    private final int slot;

    public TierBlock(Zone zone, Tier tier, int slot) {
        this.zone = zone;
        this.tier = tier;
        this.slot = slot;
    }

    @Override public String code() { return String.valueOf(tier.level() * 100 + slot + 1); }
    @Override public String name() { return tier.displayName(); }
    @Override public SeatCategory category() { return tier.category(); }
    @Override public BigDecimal basePrice() { return zone.priced(tier.basePrice()); }
    @Override public int rows() { return tier.rows(); }
    @Override public int seatsPerRow() { return tier.seatsPerRow(); }
}
