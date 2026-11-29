package com.smartstadium.service.bowl;

import com.smartstadium.domain.seat.SeatCategory;
import com.smartstadium.domain.stadium.Section;

import java.math.BigDecimal;
import java.util.UUID;

/**
 * Anything in the bowl that holds seats. Subclasses say what they are; this class knows how to
 * turn that description into a {@link Section} full of seats (the template method pattern).
 */
public abstract class SeatingArea {

    public abstract String code();
    public abstract String name();
    public abstract SeatCategory category();
    public abstract BigDecimal basePrice();
    public abstract int rows();
    public abstract int seatsPerRow();

    public final Section toSection() {
        Section section = new Section(UUID.randomUUID().toString(), code(), name(), category(), basePrice());
        section.generateRows(rows(), seatsPerRow());
        return section;
    }
}
