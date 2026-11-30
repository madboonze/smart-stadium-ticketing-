# Smart Stadium

A Java-first stadium ticketing application with an interactive 3D stadium interface.

## 3D booking experience

Run `mvn spring-boot:run` and open http://localhost:8080.

Aerial view → stand → block → seat → ticket card (with optional skybox upgrade) → view from
the seat → confirm → QR ticket under "My tickets". No payment is taken.

The first start builds and saves 9,456 seats into `data/smart-stadium-v2.db`, so it is slower
than later starts. An older `data/smart-stadium.db` is left untouched.

**Java and JavaScript:** Java holds the model and the rules; Three.js only draws it.

| OOP idea | Where to look |
| --- | --- |
| Abstraction, template method | `service/bowl/SeatingArea` (`toSection()`) |
| Inheritance, polymorphism | `TierBlock` and `Skybox`; `RegularSeat`, `PremiumSeat`, `VIPSeat` |
| Enums with behaviour | `Zone.priced()`, `Tier` |
| Composition | `Stadium` → `Stand` → `Section` → `SeatRow` → `Seat` |
| Encapsulated state changes | `Seat.hold()`, `Booking.confirm()` |

Admin sign-in needs `SMART_STADIUM_ADMIN_EMAIL` and `SMART_STADIUM_ADMIN_PASSWORD` set before
the server starts. Tickets are kept in memory and expire on restart; booked seats stay booked.
The 3D view draws only sections that follow the demo codes (101–328 and SB1–SB16).

## Technology

- Java 21
- Maven
- Spring Boot 3.5.0
- Three.js (3D rendering only)
- SQLite

The Java backend owns domain rules, seat pricing, booking rules, validation and persistence. Three.js is used only for the 3D visual layer.

## Current status

**Module 1 — Core domain foundation** is implemented:
- Seat hierarchy (`Seat`, `RegularSeat`, `PremiumSeat`, `VIPSeat`)
- Encapsulation and controlled state changes
- Pricing polymorphism
- Stadium / stand / match / user / booking / ticket domain models
- Interfaces for pricing and booking behavior
- A small REST API exposing sample domain data
- Unit tests for pricing and booking invariants

**Module 2 — Stadium structure and seat inventory** is implemented:
- Full seating hierarchy: `Stadium` → `Stand` → `Section` → `SeatRow` → `Seat`
- `Section` carries the seat category and base price; `SeatFactory` builds the matching seat type
- `Section.generateRows(rows, seatsPerRow)` generates individually bookable seats in one call
- Readable stadium-wide seat labels such as `N1-A-07`
- `SeatInventoryService` for inventory management and seat lookup
- Public read APIs for the seat map, plus an admin API to create sections
- A seeded demo stadium with 8 zones, three tiers, 16 skyboxes and 9,456 seats

**Module 6 — Database persistence** is implemented for the seat inventory:
- SQLite via Spring Data JPA, with Flyway owning the schema
- Stadiums, stands, sections, rows, seats (including seat status) and matches survive restart
- The domain classes are untouched: a separate `persistence` layer holds the entities, with
  a mapper converting both ways
- Real foreign keys plus a CHECK constraint that a seat has exactly one parent
- `SeatInventoryService.holdSeat/releaseSeatHold/confirmSeatBooking/cancelSeatBooking`
  change memory and the database together

Accounts, tokens, tickets and check-ins are still in memory and reset on restart; those
conversions are planned as separate changes so each module's author reviews their own.

**Module 4 — User accounts and roles** is implemented:
- Customer and admin registration, login and logout
- Password hashing and bearer-token sessions
- Role checks (customer vs admin)
- `GET /api/auth/me` for the current account

**Module 9 — Admin console (API)** is implemented:
- Protected admin APIs to create/list stadiums, add stands, and create/list matches
- Admin dashboard summary endpoint
- A small admin dashboard page at `/admin.html`

Both modules use in-memory stores (accounts, tokens, stadiums, matches) so they can be integrated before the database module. Data resets on server restart; see Module 6.
## Requirements

- JDK 21
- Maven 3.9+
- Git

Check installations:

```bash
java -version
mvn -version
git --version
```

## Run

From the repository root:

```bash
mvn spring-boot:run
```

Then open:
- `http://localhost:8080/api/health`
- `http://localhost:8080/api/demo/stadium`
- `http://localhost:8080/api/stadiums` — stadiums with capacity and availability
- `http://localhost:8080/api/stadiums/{stadiumId}/inventory` — stands and sections
- `http://localhost:8080/api/stadiums/{stadiumId}/inventory?includeSeats=true` — every row and seat

Seat inventory endpoints (Module 2):

| Method | Path | Purpose |
|---|---|---|
| GET | `/api/stadiums` | Stadiums that can be browsed |
| GET | `/api/stadiums/{stadiumId}/inventory` | Stands and sections with counts |
| GET | `/api/stadiums/{stadiumId}/stands/{standId}/sections/{sectionId}` | One section with all rows and seats |
| GET | `/api/stadiums/{stadiumId}/seats/{seatId}` | A single seat |
| POST | `/api/admin/inventory/stadiums/{stadiumId}/stands/{standId}/sections` | Create a section and generate its seats (admin) |

The seeded demo stadium can be switched off with
`smartstadium.inventory.seed-demo-bowl=false`. It is only ever seeded when the database
holds no sectioned inventory, so it is not recreated on later starts.

## Database

The SQLite file lives at `data/smart-stadium.db`, which `.gitignore` excludes. Flyway
creates the schema on first start from `src/main/resources/db/migration`.

To start from scratch, stop the app and delete the file:

```bash
rm -f data/smart-stadium.db        # Windows: del data\smart-stadium.db
```

The seed inventory is rebuilt on the next start. Point somewhere else with
`SMART_STADIUM_DB=/path/to/other.db`.

Run tests:

```bash
mvn test
```

Package:

```bash
mvn clean package
```

## Project layout

```text
smart-stadium/
├── src/main/java/com/smartstadium/
│   ├── SmartStadiumApplication.java
│   ├── api/
│   ├── domain/
│   │   ├── booking/
│   │   ├── match/
│   │   ├── seat/
│   │   ├── stadium/
│   │   └── user/
│   └── service/
├── src/test/java/com/smartstadium/
├── docs/
└── pom.xml
```

## Planned modules

1. Core domain foundation — done
2. Stadium structure and seat inventory — done
3. Match management
4. User accounts and roles — done
5. Booking workflow and temporary seat holds
6. Database persistence — done for seat inventory; accounts and tickets pending
7. Three.js stadium and seat-map experience
8. Digital tickets and QR codes
9. Admin console — done
10. Integration, security, testing and project documentation
## Important

This is a development starter, not a production ticketing platform. Payment processing, real authentication, persistent storage and concurrency-safe booking will be added in later modules. The demo API deliberately uses sample data.
# Module 3 — Match Management

Add these files to the root of your existing `smart-stadium` repository, preserving the paths.

## What this module adds
- Match creation and scheduling
- Stadium assignment (using the current Module 1 stadium model)
- Match listing and lookup by ID
- Controlled status transitions: Scheduled → On Sale → Sold Out → Completed
- Cancellation for matches that have not completed
- Input validation and consistent API error responses

## API endpoints
- `GET /api/matches`
- `GET /api/matches/{id}`
- `POST /api/matches`
- `POST /api/matches/{id}/on-sale`
- `POST /api/matches/{id}/sold-out`
- `POST /api/matches/{id}/complete`
- `POST /api/matches/{id}/cancel`

Example create request:
```json
{
  "homeTeam": "Dubai Falcons",
  "awayTeam": "Abu Dhabi United",
  "kickoff": "2027-02-18T19:30:00",
  "stadiumId": "stadium-001"
}
```

The `kickoff` value is local date-time without a timezone. The API currently uses the server's local-time convention. A later deployment module should standardize the stadium timezone.

## Install
Copy the contents of this ZIP into your existing repository, allowing the included `Match.java` and `MatchStatus.java` to replace the Module 1 versions. Do not delete the rest of your project.

Then run:
```bash
mvn test
mvn spring-boot:run
```

Note: Matches are currently stored in memory and reset when the application restarts. Database persistence is a later module.
# Module 7 — Stadium and Seat Map

This module adds the customer-facing stadium page to the existing Spring Boot application.

## Files

- `src/main/resources/static/index.html` — stadium booking page structure
- `src/main/resources/static/stadium.css` — responsive visual design
- `src/main/resources/static/stadium.js` — API loading, seat selection and Three.js scene

## Install

Copy the `README-MODULE-7.md` file and the contents of `src` into the root of the existing repository (the folder containing `pom.xml`). Merge the `src` folders. Do not replace `pom.xml` or other modules' files.

## Run

From the repository root:

```bash
mvn spring-boot:run
```

Open `http://localhost:8080/`. Spring Boot serves `index.html` from `src/main/resources/static`.

The page reads the existing `GET /api/demo/stadium` endpoint. Java remains responsible for domain data and prices; the browser uses Three.js only to draw the interactive stadium. Three.js is loaded from jsDelivr, so the browser needs internet access to render the 3D view. If it cannot load, the page still shows a seat list and selection summary.

Seat selection is a front-end preview. The current project does not yet expose the Module 5 booking/hold endpoint, so this page does not reserve seats or create bookings. The selected total uses the prices returned by the Java API.

## Module 10: Integration, Security, Testing and CI

### 1. Overview

Module 10 strengthens the Smart Stadium Ticketing application through improved API security, standardized error handling, automated security tests, and continuous integration using GitHub Actions.

### 2. Match API Security

The match-management API uses role-based access checks for administrative operations.

**Public endpoints**
- `GET /api/matches`
- `GET /api/matches/{id}`

**Administrator-only endpoints**
- `POST /api/matches`
- `POST /api/matches/{id}/on-sale`
- `POST /api/matches/{id}/sold-out`
- `POST /api/matches/{id}/complete`
- `POST /api/matches/{id}/cancel`

Administrative requests require an administrator's bearer token in the Authorization header.

- HTTP 401: Authentication required.
- HTTP 403: Administrator access required.

### 3. Standardized API Error Handling

The `ApiExceptionHandler` provides consistent error responses for common API failures.

| HTTP Status | Description |
|---|---|
| 400 | Invalid request or domain validation error |
| 401 | Authentication required |
| 403 | Administrator access required |
| 404 | Requested match not found |

Error responses include a timestamp, HTTP status code, error description, and explanatory message.

### 4. Security Testing

`MatchControllerSecurityTest.java` contains unit tests for administrator-only match operations.

These tests verify that unauthorized operations are rejected and that the match-management service is not called when authorization fails.

Run the tests using:

```bash
mvn test
```

Run the complete Maven verification using:

```bash
mvn clean verify
```

These are controller-level unit tests, not full end-to-end security tests.

### 5. Continuous Integration

The GitHub Actions workflow is located at `.github/workflows/ci.yml`.

It automatically runs when code is pushed to the `main` branch or when a pull request targets `main`.

The workflow:
1. Checks out the repository.
2. Sets up Java 21.
3. Configures Maven dependency caching.
4. Runs `mvn clean verify`.

This helps detect build errors and failing tests automatically.

### 6. Module 10 Deliverables

- Administrator-only match-management operations.
- Standardized API exception handling.
- Controller-level security tests.
- Automated Java 21 CI workflow.
- Integration and security documentation.

### 7. Current Project Limitations

The project does not yet include a real payment gateway or a fully transactional multi-seat booking and seat-hold workflow.

Existing limitations involving persistence, account management, ticket lifecycle, and check-in storage remain. Additional integration, security, persistence, and end-to-end testing would be required before production deployment.


## Module 3 — Match Management

Module 3 adds match creation, scheduling, lookup, stadium assignment, and controlled match-status transitions.

### Features

- Create and list matches; retrieve a match by ID.
- Assign each match to a stadium.
- Move matches through `SCHEDULED` → `ON_SALE` → `SOLD_OUT` → `COMPLETED`.
- Cancel matches that have not completed.
- Validate incoming requests and return consistent API errors.

### Match API

| Method | Path | Purpose |
|---|---|---|
| GET | `/api/matches` | List matches |
| GET | `/api/matches/{id}` | Retrieve one match |
| POST | `/api/matches` | Create a match |
| POST | `/api/matches/{id}/on-sale` | Put a scheduled match on sale |
| POST | `/api/matches/{id}/sold-out` | Mark an on-sale match sold out |
| POST | `/api/matches/{id}/complete` | Mark an on-sale or sold-out match completed |
| POST | `/api/matches/{id}/cancel` | Cancel a match that has not completed |

The Module 10 security layer documents match reads as public and match-creation/status changes as administrator-only. Administrative requests use a bearer token in the `Authorization` header.

Example create request:

```json
{
  "homeTeam": "Dubai Falcons",
  "awayTeam": "Abu Dhabi United",
  "kickoff": "2027-02-18T19:30:00",
  "stadiumId": "stadium-001"
}
```

`kickoff` is a local date-time without a timezone. A later deployment change should standardize the stadium timezone.

The standalone Module 3 management service keeps created matches in memory, so its entries reset when the application restarts. The current README also describes Module 6 persistence for matches; the Module 3 endpoints need to use that persistence layer for those records to survive restarts.


## Module 7 — Three.js Stadium and Seat Map

Module 7 adds the customer-facing stadium page to the Spring Boot application.

### Files

| Path | Purpose |
|---|---|
| `src/main/resources/static/index.html` | Stadium and seat-selection page |
| `src/main/resources/static/stadium.css` | Responsive styling |
| `src/main/resources/static/stadium.js` | Stadium API loading, seat selection, and Three.js rendering |

The page reads stadium, stand, seat, match, status, and price data from `GET /api/demo/stadium`. Java remains responsible for domain data and prices; Three.js is used for the 3D visual layer. Open `http://localhost:8080/` after starting the Spring Boot application to view the page.

Three.js is loaded from jsDelivr, so the browser needs internet access for the 3D rendering. If the library cannot load, the page still provides the accessible seat list and selection summary.

Seat selection is a front-end preview. The page does not hold seats or create bookings; it can be connected to the Module 5 booking workflow when that API is available.
