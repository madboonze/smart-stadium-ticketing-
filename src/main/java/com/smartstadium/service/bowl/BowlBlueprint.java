package com.smartstadium.service.bowl;

import java.util.ArrayList;
import java.util.EnumMap;
import java.util.List;
import java.util.Map;

/** The plan of the whole demo stadium: which seating areas each zone contains. */
public final class BowlBlueprint {

    private BowlBlueprint() {
    }

    public static Map<Zone, List<SeatingArea>> create() {
        Map<Zone, List<SeatingArea>> bowl = new EnumMap<>(Zone.class);
        int skybox = 1;
        for (Zone zone : Zone.values()) {
            List<SeatingArea> areas = new ArrayList<>();
            for (Tier tier : Tier.values()) {
                for (int i = 0; i < zone.slots(); i++) {
                    areas.add(new TierBlock(zone, tier, zone.firstSlot() + i));
                }
            }
            if (zone.hasSkyboxes()) {
                for (int i = 0; i < zone.slots(); i++) {
                    areas.add(new Skybox(skybox++));
                }
            }
            bowl.put(zone, areas);
        }
        return bowl;
    }
}
