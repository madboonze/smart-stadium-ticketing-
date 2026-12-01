package com.smartstadium.service.cricket;

import static com.smartstadium.service.cricket.Ring.LOWER;
import static com.smartstadium.service.cricket.Ring.TOP;
import static com.smartstadium.service.cricket.Ring.UPPER;

import java.math.BigDecimal;
import java.util.List;

/**
 * The stands of Wankhede Stadium, clockwise from the top of the seating chart, with the
 * blocks in each ring. Angles are degrees clockwise from the top of the chart; the
 * browser's wankhede-plan.js draws each stand at the same angles.
 */
public enum CricketStand {
    VENGSARKAR("Dilip Vengsarkar Stand", "DV", 100,
            row(LOWER, 6, 48, "W", "X", "Y"),
            row(TOP, -7, 48, "G", "H", "I", "J", "K")),
    GAVASKAR("Sunil Gavaskar Pavilion", "SG", 110,
            row(LOWER, 51, 111, "L", "K", "J", "I", "H", "G"),
            row(UPPER, 51, 111, "A", "B", "C", "D", "E", "F")),
    DIVECHA("Vithal Divecha Stand", "VD", 90,
            row(LOWER, 114, 139, "G", "H", "I"),
            row(UPPER, 114, 139, "F", "E", "D")),
    ROHIT_SHARMA("Rohit Sharma Stand", "RS", 90,
            row(TOP, 114, 139, "3", "2", "1")),
    MCA("MCA Pavilion", "MCA", 130,
            row(LOWER, 142, 171, "J", "K", "L", "M")),
    GRAND("Grand Stand", "GS", 140,
            row(LOWER, 173, 189, "L2"),
            row(UPPER, 173, 189, "SP"),
            row(TOP, 173, 189, "AW")),
    GARWARE("Garware Pavilion", "GW", 110,
            row(LOWER, 192, 232, "L", "K", "J", "I", "H", "G"),
            row(UPPER, 192, 232, "F", "E", "D", "C", "B", "A")),
    MERCHANT("Vijay Merchant Pavilion", "VM", 100,
            row(LOWER, 236, 289, "L", "K", "J", "I", "H", "G", "F"),
            row(UPPER, 238, 287, "A", "B", "C", "D", "E")),
    TENDULKAR("Sachin Tendulkar Pavilion", "ST", 120,
            row(LOWER, 302, 354, "Q", "R", "S", "T", "U", "V"),
            row(UPPER, 296, 352, "P", "O", "N"),
            row(TOP, 292, 350, "A", "B", "C", "D", "E", "F"));

    /** One ring of one stand: the arc it covers and the letters of its blocks. */
    public record BlockRow(Ring ring, int from, int to, List<String> letters) {
        public double degreesPerBlock() {
            return (to - from) / (double) letters.size();
        }
    }

    private final String displayName;
    private final String shortCode;
    private final int pricePercent;
    private final List<BlockRow> blockRows;

    CricketStand(String displayName, String shortCode, int pricePercent, BlockRow... blockRows) {
        this.displayName = displayName;
        this.shortCode = shortCode;
        this.pricePercent = pricePercent;
        this.blockRows = List.of(blockRows);
    }

    private static BlockRow row(Ring ring, int from, int to, String... letters) {
        return new BlockRow(ring, from, to, List.of(letters));
    }

    /** Scales a ring's price for this stand: seats behind the bowler's arm cost the most. */
    public BigDecimal priced(int ringPrice) {
        return BigDecimal.valueOf((long) ringPrice * pricePercent / 100);
    }

    public String displayName() { return displayName; }
    public String shortCode() { return shortCode; }
    public List<BlockRow> blockRows() { return blockRows; }
}
