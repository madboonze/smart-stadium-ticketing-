package com.smartstadium.service;

import com.smartstadium.api.dto.CreateMatchRequest;
import com.smartstadium.domain.match.Match;
import com.smartstadium.domain.stadium.Stadium;
import org.springframework.stereotype.Service;

import java.util.Comparator;
import java.util.List;
import java.util.UUID;

@Service
public class MatchManagementService {
    private final AdminCatalogService adminCatalogService;

    public MatchManagementService(DemoDataService demoDataService,
                                 AdminCatalogService adminCatalogService) {
        // The catalog already holds the demo match and everything restored from the database,
        // so it is the single store for matches.
        this.adminCatalogService = adminCatalogService;
    }

    public List<Match> findAll() {
        return adminCatalogService.getMatches().stream()
                .sorted(Comparator.comparing(Match::getKickoff))
                .toList();
    }

    public Match findById(String id) {
        return adminCatalogService.findMatch(id)
                .orElseThrow(() -> new MatchNotFoundException(id));
    }

    public Match create(CreateMatchRequest request) {
        if (request.homeTeam().trim().equalsIgnoreCase(request.awayTeam().trim())) {
            throw new IllegalArgumentException("Home and away teams must be different.");
        }

        Stadium stadium = findStadium(request.stadiumId());
        String id = UUID.randomUUID().toString();

        Match match = new Match(
                id,
                request.homeTeam(),
                request.awayTeam(),
                request.kickoff(),
                stadium
        );

        adminCatalogService.saveMatch(match);
        return match;
    }

    public Match putOnSale(String id) {
        Match match = findById(id);
        match.putOnSale();
        adminCatalogService.saveMatch(match);
        return match;
    }

    public Match markSoldOut(String id) {
        Match match = findById(id);
        match.markSoldOut();
        adminCatalogService.saveMatch(match);
        return match;
    }

    public Match markCompleted(String id) {
        Match match = findById(id);
        match.markCompleted();
        adminCatalogService.saveMatch(match);
        return match;
    }

    public Match cancel(String id) {
        Match match = findById(id);
        match.cancel();
        adminCatalogService.saveMatch(match);
        return match;
    }

    private Stadium findStadium(String stadiumId) {
        return adminCatalogService.getStadiums().stream()
                .filter(stadium -> stadium.getId().equals(stadiumId))
                .findFirst()
                .orElseThrow(() -> new IllegalArgumentException(
                        "Unknown stadium ID: " + stadiumId));
    }
}
