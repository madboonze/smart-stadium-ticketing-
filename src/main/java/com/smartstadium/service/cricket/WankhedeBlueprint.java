package com.smartstadium.service.cricket;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.EnumMap;
import java.util.List;
import java.util.Map;
import java.util.Random;

import com.smartstadium.domain.seat.Seat;
import com.smartstadium.domain.stadium.Section;
import com.smartstadium.service.bowl.SeatingArea;

/** The plan of Wankhede Stadium: which seating areas each stand contains. */
public final class WankhedeBlueprint {

    public static final String STADIUM_NAME = "Wankhede Stadium";
    public static final String CITY = "Mumbai";

    /** The demo fixture, with a fixed id so it is only ever created once. */
    public static final String MATCH_ID = "match-wankhede-001";
    public static final String HOME_TEAM = "Mumbai";
    public static final String AWAY_TEAM = "Chennai";

    private WankhedeBlueprint() {
    }

    public static LocalDateTime firstBall() {
        return LocalDateTime.now().plusDays(21).withHour(19).withMinute(30).withSecond(0).withNano(0);
    }

    public static Map<CricketStand, List<SeatingArea>> create() {
        Map<CricketStand, List<SeatingArea>> ground = new EnumMap<>(CricketStand.class);
        for (CricketStand stand : CricketStand.values()) {
            List<SeatingArea> areas = new ArrayList<>();
            for (CricketStand.BlockRow row : stand.blockRows()) {
                for (String letter : row.letters()) {
                    areas.add(new CricketBlock(stand, row, letter));
                }
            }
            ground.put(stand, areas);
        }
        for (int number = 1; number <= 4; number++) {
            ground.get(CricketStand.MCA).add(new HospitalityBox(number));
        }
        ground.get(CricketStand.VENGSARKAR).add(new HospitalityBox(5));
        ground.get(CricketStand.VENGSARKAR).add(new HospitalityBox(6));
        return ground;
    }

    /** Books some seats in advance so the ground does not look empty. Block SGC is sold out. */
    public static void fillDemoCrowd(Section section) {
        boolean soldOut = section.getCode().equals("SGC");
        Random random = new Random(section.getCode().hashCode());
        for (Seat seat : section.getSeats()) {
            if (soldOut || random.nextInt(100) < 18) {
                seat.hold();
                seat.confirmBooking();
            }
        }
    }
}
