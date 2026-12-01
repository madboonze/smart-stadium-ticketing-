# Smart Stadium

A Java stadium ticketing platform with an interactive 3D seat picker: sign in, walk the
bowl in 3D, see the pitch from the seat you are about to buy, pay, and get a QR ticket.

```
Login  →  Dashboard  →  3D stadium  →  Checkout  →  Payment  →  QR ticket  →  Gate
```

---

## Contents

1. [Running it](#running-it)
2. [Technologies, and why](#technologies-and-why)
3. [What the application does](#what-the-application-does)
4. [Architecture](#architecture)
5. [Database schema](#database-schema)
6. [The booking and payment workflow](#the-booking-and-payment-workflow)
7. [Payments](#payments)
8. [Security](#security)
9. [API reference](#api-reference)
10. [Object-oriented design](#object-oriented-design)
11. [Testing](#testing)
12. [Project layout](#project-layout)
13. [Limitations](#limitations)

---

## Two grounds

Use the switch at the top of the 3D page. Football (Dubai Grand Arena) is the default.

**Wankhede Stadium, Mumbai** has 9 stands, 75 blocks and 6 hospitality boxes (5,273 demo seats),
laid out from the stadium's seating chart, with a Mumbai v Chennai demo match. "Marine Drive view"
shows the neighbourhood. It is added to an existing database on the next start without touching
football bookings.

Prices are illustrative, not real ticket prices. They are set in `service/cricket/Ring.java`
(per ring), `CricketStand.java` (per stand) and `HospitalityBox.java`.

The Java plan is in `service/cricket/` (`CricketBlock` and `HospitalityBox` extend `SeatingArea`);
the browser draws it with `wankhede.js`, `wankhede-city.js` and `wankhede-plan.js`.

---

## Running it

### Requirements

- **JDK 21** — Spring Boot 3.5 needs Java 17 or later, so Java 11 will not compile this project
- **Maven 3.9+**

```bash
java -version    # must report 21
mvn -version
```

### Start

```bash
# Optional: an administrator account, created on first start if it does not exist
export SMART_STADIUM_ADMIN_EMAIL=admin@example.com
export SMART_STADIUM_ADMIN_PASSWORD=ChangeMe123!
# Windows PowerShell:
#   $env:SMART_STADIUM_ADMIN_EMAIL="admin@example.com"
#   $env:SMART_STADIUM_ADMIN_PASSWORD="ChangeMe123!"

mvn spring-boot:run
```

Then open **http://localhost:8080** — you will be sent to the login page.

The **first** start builds and saves 9,456 seats into `data/smart-stadium-v2.db`, so it is
slower than later starts.

### Pages

| Page | Purpose |
|---|---|
| `/login.html` | Sign in with an email address **or** a username |
| `/register.html` | Create an account |
| `/forgot-password.html` | Request a reset code (printed to the server console) |
| `/dashboard.html` | Matches, stadiums, search and filters |
| `/` | The 3D stadium and seat picker |
| `/checkout.html` | Review the held seats, with the hold countdown |
| `/payment.html` | The payment portal |
| `/confirmation.html` | QR tickets and the receipt |
| `/tickets.html` | Booking history, PDF download, gate check-in |
| `/profile.html` | Account details and password change |
| `/admin.html` | Control room (administrators only) |

### First run, end to end

1. Register an account and sign in
2. Sign in as the administrator and open `/admin.html`
3. **Create a match**, then press **Put on sale**
4. Back on the dashboard, press **Book now**
5. Pick seats in 3D, confirm, and pay with `4242 4242 4242 4242`

### Starting over

```bash
rm -f data/smart-stadium-v2.db      # Windows: del data\smart-stadium-v2.db
```

The schema and the demo bowl are rebuilt on the next start. Point the database somewhere
else with `SMART_STADIUM_DB=/path/to/other.db`, and switch the seeded bowl off with
`smartstadium.inventory.seed-demo-bowl=false`.

---

## Technologies, and why

| Choice | Reason |
|---|---|
| **Java 21** | Spring Boot 3.5 requires 17+. Records, sealed types and text blocks keep the model classes short. |
| **Spring Boot 3.5** | One dependency gives the web layer, dependency injection, validation and JPA, with no XML. |
| **SQLite** | A single file, no server to install and no credentials to configure, so the project runs anywhere a JDK does. It is still a real SQL database with foreign keys, unique indexes and CHECK constraints. |
| **Spring Data JPA / Hibernate** | Repository interfaces instead of hand-written JDBC, while the schema stays under our control. |
| **Flyway** | The schema is versioned in `db/migration` and applied automatically, so no one has to run SQL by hand. |
| **BCrypt** (`spring-security-crypto`) | Password hashing with a per-password salt and an adjustable work factor. |
| **Three.js** | Renders the bowl. It draws only; every price, status and rule comes from Java. |
| **OpenPDF** | PDF tickets. It is the LGPL/MPL continuation of iText 4, so it suits a project like this one, unlike the AGPL-licensed current iText. |

**Deliberately not used:** a full Spring Security filter chain (bearer tokens plus explicit
role checks are easier to read and to explain), Thymeleaf or React (the pages are plain
modules served statically), and a QR library (the project has its own `QrCode`).

### Why not MySQL

MySQL would also work, and the JPA layer would barely change. SQLite was chosen because a
marker can clone the repository and run it with no database server, no user accounts and
no connection string to edit. Switching would mean changing the driver, the dialect and the
URL in `application.properties`, and translating the two migrations — the Java would not
change.

---

## What the application does

**Accounts** — registration with full name, username, email, phone and a confirmed
password; login by email or username; bearer-token sessions; a working "remember me";
forgot-password with single-use, expiring codes; profile editing and password change;
customer and administrator roles.

**Browsing** — a dashboard of upcoming matches and stadiums, with live search over teams,
stadium and city, status filters and a stadium filter, plus the cheapest available seat
per venue.

**Choosing seats** — the 3D bowl: aerial view, stand, block, individual seat, then the
view from that seat before buying. Up to 8 seats per booking, with a keyboard-accessible
seat list as an alternative to the 3D view.

**Buying** — seats are held for 10 minutes while a PENDING booking is created; the
customer reviews it, pays by Apple Pay, card or net banking, and the booking is confirmed
only when the payment succeeds.

**Tickets** — one per seat, each with a signed QR code, viewable on screen, downloadable
as a PDF, and scannable at the gate (one admission per ticket).

**Administration** — create stadiums, stands, sections and matches; move a match through
its lifecycle; see every registered user, every booking and every payment attempt; watch
seat availability per section; change the price of seats still on sale.

---

## Architecture

```
Browser  ── ES modules, Three.js ─────────────────────────────┐
                                                              │  JSON over HTTP
┌─────────────────────────────────────────────────────────────▼──────────────┐
│ api/            REST controllers and DTOs                                   │
│ payment/        PaymentService + three PaymentProcessor implementations      │
│ service/        BookingService, SeatInventoryService, AccountService, …      │
│ ticketing/      Ticket issue, QR, signing, PDF, gate check-in               │
│ domain/         Seat, Section, Stadium, Match, Booking, Account             │
│ persistence/    Entities, repositories, InventoryStore, InventoryMapper      │
└─────────────────────────────────────────────▼───────────────────────────────┘
                                       SQLite, schema owned by Flyway
```

Two rules hold the layering together:

**The domain does not know about the database.** `Seat`, `Section` and `Booking` are plain
Java. A separate `persistence` package holds the entities, and `InventoryMapper` converts
in both directions. The domain can be unit-tested without Spring, which is why most of the
test suite needs no application context.

**The browser does not own any rule.** Prices, availability, seat status and the payable
amount all come from Java. The payment form cannot change what is charged: the amount is
read from the booking, never from the request body.

### Memory and the database

The live seating aggregate is held in memory because the rest of the application passes
`Seat` objects around and must see each other's changes. Every change is written to the
database as it happens and read back on the next start. **The database is the record;
memory is the single live copy.**

---

## Database schema

Two migrations, both in `src/main/resources/db/migration`.

### V1 — seat inventory

```
stadium ──< stand ──< section ──< seat_row ──< seat
                 └──────────────────────────< seat   (seats attached straight to a stand)
stadium ──< football_match
```

`seat` carries a CHECK constraint that it has **exactly one** parent — a row or a stand,
never both and never neither. `football_match` is named that way because `MATCH` is a
reserved word in SQLite.

### V2 — accounts, bookings, payments

```
app_user ──< booking ──< booked_ticket >── seat
                  ├──< payment
                  └──< seat_hold    >── seat
booking >── football_match
```

| Table | Holds |
|---|---|
| `app_user` | Account, BCrypt hash, role. Unique on email and on username |
| `booking` | PENDING → CONFIRMED / CANCELLED / EXPIRED, total, expiry |
| `booked_ticket` | One row per seat sold, with the price actually paid |
| `payment` | Every attempt, successful or failed |
| `seat_hold` | Seats reserved while a customer is in the payment portal |

**Three constraints carry real weight:**

```sql
-- A seat cannot be sold twice for the same match. Cancelled tickets are excluded,
-- so a released seat can be sold again.
CREATE UNIQUE INDEX idx_booked_ticket_seat_per_match
    ON booked_ticket (match_id, seat_id) WHERE status <> 'CANCELLED';

-- Two customers cannot hold the same seat for the same match.
CREATE UNIQUE INDEX idx_seat_hold_seat_per_match ON seat_hold (match_id, seat_id);

-- Every transaction reference is unique.
CREATE UNIQUE INDEX idx_payment_transaction ON payment (transaction_id);
```

The first one is the important one. The Java checks availability before holding anything,
but that check and the write are not one atomic step, so the database has the final word.

### Why values are stored as text

Money is kept as the exact `BigDecimal` string and timestamps as ISO-8601 text. SQLite has
dynamic typing and will happily turn a `NUMERIC` money column into a floating-point `REAL`,
which loses precision on prices. Storing the string means nothing depends on how a
particular driver or dialect handles decimals and dates.

---

## The booking and payment workflow

```
1. Customer picks seats in the 3D view
2. POST /api/bookings
      → seats move to HELD
      → booking written as PENDING, expiring in 10 minutes
      → one seat_hold row per seat
3. /checkout.html — review, with a live countdown
4. /payment.html  — choose a method and pay
5. POST /api/payments
      → PaymentService picks the processor for the method
      → the attempt is recorded either way
      ├── success → booking.confirm(): seats become BOOKED,
      │             booked_ticket rows written, holds deleted, tickets issued
      └── failure → booking stays PENDING, seats stay held, the customer may retry
6. /confirmation.html — QR tickets and the receipt
```

**If the customer walks away.** A scheduled job runs every 60 seconds, finds PENDING
bookings past their expiry, releases their seats and marks them EXPIRED. The same sweep
runs before new seats are held, so an abandoned checkout never blocks a seat somebody is
trying to buy now.

**If the server stops mid-payment.** On startup every PENDING booking is expired and its
seats released. Their live `Booking` objects are gone, so they could never be confirmed;
leaving the seats held would take them off sale forever.

**A ticket survives a restart without storing its QR code.** The payload is signed again
from the saved ticket id and booking reference, which reproduces the original exactly.

---

## Payments

Three methods behind one interface:

```java
public interface PaymentProcessor {
    PaymentMethod method();
    default boolean supports(PaymentMethod wanted) { return method() == wanted; }
    PaymentResult process(PaymentRequest request);
}
```

`PaymentService` holds no payment logic. It asks each processor whether it supports the
chosen method and hands the request to the one that does, so **a real gateway is added by
writing one new class** and changing nothing else.

| Processor | What is real | What is simulated |
|---|---|---|
| `CardProcessor` | Luhn checksum, expiry, brand detection, CVV length per brand | The gateway call |
| `ApplePayProcessor` | Token shape and rejection of foreign tokens | The Apple Pay sheet |
| `NetBankingProcessor` | Bank selection and credential checks | The bank's own page |

### Test credentials

| Method | Input | Result |
|---|---|---|
| Card | `4242 4242 4242 4242`, any future expiry, any 3 digits | Succeeds |
| Card | `4000 0000 0002 0000` | Declined by the issuer |
| Card | `4000 0000 0000 0119` | Insufficient funds |
| Card | `378282246310005` + 4-digit code | Succeeds (Amex) |
| Apple Pay | **Pay with Apple Pay** | Succeeds |
| Apple Pay | **Simulate a declined wallet** | Declined |
| Net banking | Any bank, user id ≥ 4 characters, password `demo1234` | Succeeds |
| Net banking | User id ending `fail` | Rejected by the bank |

### What is never stored

Card numbers, security codes and banking passwords are read by the processor and dropped.
The `payment` table holds the **brand and the last four digits** of a card, or the bank's
name — which is what a real gateway returns and all a receipt needs. Nothing sensitive is
logged, and no response echoes it back.

---

## Security

| Concern | How it is handled |
|---|---|
| Passwords | BCrypt with a per-password salt. Only the hash is ever written |
| Sessions | Random 256-bit bearer tokens. "Remember me" chooses `localStorage` over `sessionStorage` |
| Brute force | `LoginAttemptService` locks an account after repeated failures |
| Roles | `CurrentAccountResolver.requireAdmin` guards every administrative endpoint |
| Reading someone else's booking | A booking that is not yours answers **404**, not 403, so the endpoint cannot be used to discover which ids exist |
| Account discovery | Forgot-password answers identically whether or not the address is registered |
| Reset codes | Single use, 30-minute expiry, removed before being spent so a double submit cannot reuse one |
| Open redirects | The `next=` parameter after login accepts same-site paths only |
| Amount tampering | The charge comes from the booking in the database, never from the request |
| Ticket forgery | Each QR payload is signed with HMAC-SHA256 and compared in constant time |
| Double admission | The gate registry marks a ticket used on the first scan |
| Injection | JPA parameter binding throughout; the browser sets text with `textContent`, never `innerHTML` |

---

## API reference

### Public

| Method | Path | Purpose |
|---|---|---|
| `GET` | `/api/health` | Liveness |
| `GET` | `/api/stadiums` | Stadiums with capacity and availability |
| `GET` | `/api/stadiums/{id}/inventory` | Stands and sections |
| `GET` | `/api/stadiums/{id}/inventory?includeSeats=true` | Every row and seat |
| `GET` | `/api/matches` · `/api/matches/{id}` | Matches |
| `POST` | `/api/auth/register` · `/login` · `/logout` | Accounts |
| `POST` | `/api/auth/forgot-password` · `/reset-password` | Password reset |
| `POST` | `/api/tickets/check-in` | Gate scan |

### Signed in

| Method | Path | Purpose |
|---|---|---|
| `GET` · `PUT` | `/api/auth/me` | Read or update the profile |
| `POST` | `/api/auth/change-password` | Change the password |
| `POST` | `/api/bookings` | Hold seats, create a PENDING booking |
| `GET` | `/api/bookings/mine` | Own booking history |
| `GET` | `/api/bookings/{id}` | One booking, if it is yours |
| `GET` | `/api/bookings/{id}/tickets` | Digital tickets |
| `GET` | `/api/bookings/{id}/pdf` | Tickets as a PDF |
| `POST` | `/api/bookings/{id}/cancel` | Release held seats |
| `GET` | `/api/payments/methods` | Methods and banks on offer |
| `POST` | `/api/payments` | Pay for a booking |

### Administrator

| Method | Path | Purpose |
|---|---|---|
| `GET` | `/api/admin/overview` | Headline numbers, including revenue |
| `GET` | `/api/admin/users` | Everyone registered |
| `GET` | `/api/admin/bookings` | Every booking |
| `GET` | `/api/admin/payments` | Every payment attempt |
| `GET` | `/api/admin/availability` | Occupancy and price per section |
| `POST` | `/api/admin/sections/{id}/price` | Reprice seats still on sale |
| `POST` | `/api/admin/stadiums` · `/{id}/stands` · `/matches` | Create catalogue entries |
| `POST` | `/api/matches/{id}/on-sale` · `/sold-out` · `/complete` · `/cancel` | Match lifecycle |

Errors are uniform: a timestamp, the status, the error and a message — **400** validation,
**401** not signed in, **403** not an administrator, **404** not found, **409** a conflict
such as a seat taken in the meantime.

---

## Object-oriented design

| Idea | Where |
|---|---|
| **Abstraction** | `Seat` is abstract; `SeatingArea` defines `toSection()` as a template method |
| **Inheritance** | `RegularSeat`, `PremiumSeat`, `VIPSeat`; `TierBlock` and `Skybox` |
| **Polymorphism** | `calculatePrice()` per seat type; `PaymentProcessor` per payment method |
| **Encapsulation** | Seat state changes only through `hold()`, `confirmBooking()`, `reprice()` |
| **Composition** | `Stadium → Stand → Section → SeatRow → Seat` |
| **Interfaces** | `Priceable`, `Bookable`, `PaymentProcessor` |
| **Enums with behaviour** | `Zone.priced()`, `Tier`, `PaymentMethod.displayName()` |
| **Factory** | `SeatFactory.create(category, …)` returns the matching subclass |
| **Immutable values** | `DigitalTicket`, `BookingReference`, `PaymentResult` as records |

**A worked example — repricing.** `Section.reprice(price)` changes the section's asking
price and walks its seats, but `Seat.reprice` throws if the seat is not `AVAILABLE`. A seat
somebody is buying, or has bought, keeps its price; the ticket already carries what was
paid. The rule lives in the object that owns the state rather than in a service, which is
why `SectionRepricingTest` can prove it without starting Spring.

---

## Testing

```bash
mvn test            # unit tests
mvn clean verify    # full build
```

| Test | Covers |
|---|---|
| `CardProcessorTest` | Luhn, expiry edges, brand detection, CVV length, decline paths, no card number in any result |
| `PaymentProcessorsTest` | Apple Pay tokens, net-banking credentials, one processor per method, unique transaction ids |
| `SectionRepricingTest` | Repricing skips held and sold seats; invalid prices are refused |
| `SeatPricingTest`, `BookingTest` | Pricing polymorphism and booking invariants |
| `SeatInventoryTest`, `InventoryMapperTest` | Seat generation and mapping both ways |
| `MatchLifecycleTest` | Allowed status transitions |
| `AuthModuleTest` | Email rules, password policy, lockout and unlock |
| `TicketModuleTest` | Reference format, signing, check-in, replay refusal |
| `MatchControllerSecurityTest` | Administrator-only endpoints reject a customer |

### Manual checks worth running

| # | Check | Expected |
|---|---|---|
| 1 | Register, restart the server, sign in | Works — accounts are in the database |
| 2 | Register the same email twice | "An account with this email already exists." |
| 3 | Sign in with the username instead of the email | Works |
| 4 | Open `/dashboard.html` signed out | Redirected to login, then back after signing in |
| 5 | Book seats, then open the seat map in another browser | Those seats show as taken |
| 6 | Pay with `4000 0000 0002 0000` | Declined; seats still held; retry succeeds |
| 7 | Leave checkout open past the countdown | Seats released, booking EXPIRED |
| 8 | Restart while a booking is PENDING | Booking expired on startup, seats back on sale |
| 9 | Download the PDF | One page per seat, QR scannable |
| 10 | Scan the same ticket twice | Second scan refused |
| 11 | Open `/admin.html` as a customer | Sent back to the dashboard |
| 12 | Reprice a part-sold section | Only the free seats change |

---

## Project layout

```
smart-stadium/
├── src/main/java/com/smartstadium/
│   ├── api/               controllers + dto/
│   ├── auth/              email, password policy, lockout
│   ├── domain/            booking/ match/ seat/ stadium/ user/
│   ├── payment/           processors, PaymentService
│   ├── persistence/       entity/ repository/ mapper, store
│   ├── service/           booking, inventory, accounts, catalogue
│   └── ticketing/         tickets, QR, signing, PDF, gate
├── src/main/resources/
│   ├── db/migration/      V1 inventory, V2 accounts and payments
│   └── static/            pages, modules, Three.js, fonts
├── src/test/java/
└── pom.xml
```

---

## Limitations

- **No real money moves.** Every processor is a labelled simulation.
- **Tokens and reset codes live in memory**, so a restart signs everyone out. Seat
  inventory, accounts, bookings, tickets and payments are all persisted.
- **One writer at a time.** SQLite allows a single writer, and the connection pool is set
  to one to match. Fine for a demonstration; a busy site would want PostgreSQL or MySQL.
- **Seat holds are cleared on startup** rather than resumed.
- **No email.** Reset codes are printed to the server console.
- **The 3D view draws only the demo bowl's section codes** (101–328 and SB1–SB16). A
  section added through the admin console appears in the seat list but not in the 3D bowl.
- **Not production-ready.** Real payments, HTTPS, refunds and audit logging would all be
  required first.
