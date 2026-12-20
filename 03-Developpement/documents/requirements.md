# Requirements: rice cooker simulation

Version 2.0 (ambiguities resolved with the approved plan, 19/12/2026)

## Sources and precedence

| Source | Meaning |
|---|---|
| **PDF** | `documents/project.pdf`, "Plan Projet, Cuiseur de Riz", version 6.0, 24/11/2026. Source of truth. |
| **Brief** | The development brief for this simulator. Applies where the PDF is silent. |

The PDF is a project plan, not a detailed requirements specification. It names the
cooker's functions and limits but gives few behavioural details. It refers to the
original FFE statement of work (11 January 2016), which is not in this folder.

Page numbers are those printed in the PDF footer. Section numbers are those of the
section headings, which differ from the PDF's table of contents.

**Status:** `Clear` = stated and testable. `Resolved (A-nn)` = the source left
it open; see "Ambiguities and how they were resolved" below.

## 1. Functional requirements from the PDF

| ID | Requirement | PDF source | Status |
|---|---|---|---|
| REQ-01 | The cooker offers three cooking modes: fast, normal and slow. | §1.1 p4, §1.3 p5 | Resolved (A-01) |
| REQ-02 | Each cooking mode follows its own temperature curve, tracked with the temperature sensor. | §3.1a p14 | Resolved (A-01) |
| REQ-03 | The cooker soaks the rice for 1 hour. | §1.1 p4, §1.3 p5 | Resolved (A-02) |
| REQ-04 | The cooker keeps the rice warm for 4 hours. | §1.1 p4, §1.3 p5 | Resolved (A-03) |
| REQ-05 | The software regulates temperature and never commands heating at or above 140 °C. | §1.5 p6-7 | Clear |
| REQ-06 | The display shows the time remaining in the cycle. | §1.5 p6, §3.1a p14 | Resolved (A-04) |
| REQ-07 | An "in operation" indicator shows when the cooker is running. | §1.5 p6, §3.1a p14 | Clear |
| REQ-08 | A buzzer sounds at the end of a cooking cycle. | §1.5 p6, §3.1a p14 | Clear |
| REQ-09 | Buttons let the user choose the cooking mode, soaking and keep-warm. | §3.1a p15, §3.3 p20 | Resolved (A-05) |

## 2. Safety requirements from the PDF

| ID | Requirement | PDF source | Status |
|---|---|---|---|
| REQ-10 | A cycle cannot start unless the pot-presence sensor detects the pot. | §1.5 p6, §3.1a p15 | Resolved (A-06) |
| REQ-11 | The software cuts the heater when the measured temperature reaches 140 °C. | §1.5 p6, §4 p22 (risk 4) | Clear |
| REQ-12 | A thermal cut-off independent of the software and the temperature sensor cuts the heater if the temperature exceeds 140 °C. | §3.1a p15, §4 p22 (risk 4) | Resolved (A-07) |

## 3. Hardware and interface requirements from the PDF

The PDF puts the physical hardware out of scope (§1.5 p7). The simulator models it
because the software connects to it.

| ID | Requirement | PDF source | Status |
|---|---|---|---|
| REQ-13 | The heating element is rated at 250 W for both markets. | §1.5 p6, §3.1a p14 | Clear |
| REQ-14 | The cooker works on 110 V/60 Hz (America) and 220 V/50-60 Hz (Asia), with parameters for each market. | §1.1 p4, §1.5 p6, §3.1a p15 | Clear |
| REQ-15 | Behaviour is tested for each market, including at low and high voltage limits. | §3.1b p15, §4 p22 (risk 5) | Resolved (A-08) |
| REQ-16 | Each market has its own cord and plug type. | §3.1a p15 | Clear |
| REQ-17 | The cooker has an insulated body and a removable non-stick pot. | §3.1a p14 | Clear |

### Sensors and actuators named in the PDF

| Kind | Device | Requirements |
|---|---|---|
| Sensor | Temperature sensor | REQ-02, REQ-05, REQ-11 |
| Sensor | Pot-presence sensor, at the bottom of the cooker | REQ-10 |
| Input | Control buttons (mode, soaking, keep-warm) | REQ-09 |
| Actuator | Heating element, 250 W | REQ-13 |
| Actuator | Display and "in operation" indicator | REQ-06, REQ-07 |
| Actuator | Buzzer | REQ-08 |
| Protection | Hardware thermal cut-off | REQ-12 |

The PDF names **no lid, no lid sensor and no water-level sensor** (see A-09).

## 4. Non-functional requirements from the PDF

| ID | Requirement | PDF source | Status |
|---|---|---|---|
| REQ-18 | Software modules are developed and tested against simulated sensors. | §1.6 p10 (task 5.1) | Clear |
| REQ-19 | Long phases (1 h, 4 h) can be tested in accelerated simulated time. | §4 p22 (risk 6) | Clear |
| REQ-20 | A traceability matrix links requirements to modules and tests. | §1.6 p9 (task 3.4), §1.5 p7 | Clear |
| REQ-21 | The software stores no personal data. | §2.4 p14 | Clear |
| REQ-22 | Source code and an executable are delivered, identified as version 1.0. | §1.4 p5, §2.3 p12-13 | Clear |
| REQ-23 | Documents are kept in `documents/` and code in `logiciel/`. | §2.2 p12 | Resolved (A-10) |

## 5. Requirements from the brief

These are not in the PDF.

| ID | Requirement | Status |
|---|---|---|
| REQ-24 | The product is a Windows desktop app, and `npm run dist` builds its installer. | Clear |
| REQ-25 | The simulation engine runs without rendering or UI. | Clear |
| REQ-26 | The engine uses a fixed time step and is deterministic for a given seed. | Clear |
| REQ-27 | The engine has an explicit state machine. | Clear |
| REQ-28 | The thermal model covers heater power, heat loss, boiling at about 100 °C and evaporation. | Clear |
| REQ-29 | When the free water is gone, the temperature rise ends cooking. Keep-warm then starts by itself if it was selected. | Resolved (A-01, A-03) |
| REQ-30 | A procedural 3D cooker is shown with an orbit, zoom and pan camera, readable at 1080p. | Clear |
| REQ-31 | The lid opens and closes with animation and reveals the pot, rice and water level. | Clear |
| REQ-32 | The view shows LEDs, steam, boiling, falling water, rice cooking and lid rattle, driven by engine state. | Clear |
| REQ-33 | The user can plug or unplug the cooker and start or cancel a cycle, from the 3D panel and the side panel. | Clear |
| REQ-34 | The user can set water, rice, ambient temperature and simulation speed (1x to 100x). | Clear |
| REQ-35 | The user can choose a rice type that affects the model. The PDF mentions only cooking tests with different types (§3.1b p16). | Clear |
| REQ-36 | Telemetry shows state, temperature graph, elapsed time, water level, sensors, actuators and a timestamped event log. | Clear |
| REQ-37 | Fault, no water: the sensor passes 105 °C with no boiling plateau, so the heater stops with a dry-heating fault. | Resolved (A-09) |
| REQ-38 | Fault, overfilled pot: it boils over and loses water. The simulator warns; the cooker cannot detect it. | Resolved (A-09) |
| REQ-39 | Fault, lid left open: heat and steam escape, so cooking is slower. No cooker fault. | Resolved (A-09) |
| REQ-40 | Fault, temperature sensor failure: a disconnected sensor stops the heater with a fault. A stuck reading goes undetected, so the hardware cut-off protects the cooker (REQ-12). | Resolved (A-09) |
| REQ-41 | Fault, power cut: everything stops and the cycle is lost. The cooker returns to idle when power is back. | Resolved (A-09) |
| REQ-42 | The code uses TypeScript strict mode and ESLint, with no unjustified `any`. | Clear |

## 6. Ambiguities and how they were resolved

None of these values or behaviours come from the PDF. "User" = chosen by the user;
"Assumption" = proposed by the developer in the approved plan. The FFE statement of
work may answer some of them and should be checked.

| ID | What the PDF leaves open | Resolution | Origin |
|---|---|---|---|
| A-01 | No durations, temperatures or curves for the three modes. | Fast: full power. Normal: reduced power at the boil. Slow: 15 min at 60 °C, then reduced power at the boil. Cooking ends when the water is gone, not after a fixed time. | Assumption |
| A-02 | Is soaking optional, is it heated, and does cooking follow? | Optional, heater off, then the selected cooking mode starts by itself. | Assumption |
| A-03 | Is keep-warm automatic? No holding temperature or end behaviour. | Runs after cooking only if selected. Holds about 68 °C for 4 h, then returns to idle. | User (selection), assumption (rest) |
| A-04 | Cooking has no fixed duration to count down. | Exact countdown for soaking and keep-warm; an estimate while cooking. | Assumption |
| A-05 | Three buttons are budgeted, with no start or cancel. | Start and Cancel buttons added, as in the brief. | Assumption |
| A-06 | Only starting without the pot is covered, not removing it. | Removing the pot during a cycle stops the heater with a fault. | Assumption |
| A-07 | Both protections use 140 °C; reset is not described. | Software acts when the reading reaches 140 °C, hardware when the true temperature exceeds it. The hardware cut-off stays open until cooled below 60 °C and reset. | Assumption |
| A-08 | No voltage limits. | Tested at ±10 % of nominal. | Assumption |
| A-09 | No behaviour for water, overfilling, lid or power cut, and no sensor for water or lid. | Only the PDF's two sensors are used. See REQ-37 to REQ-41. | User |
| A-10 | The PDF uses `documents/` and `logiciel/`; the brief uses `docs/` and `src/`. | The PDF's folders. | User |

## 7. Out of scope

| Item | Reason |
|---|---|
| Manufacture and assembly of the 2,000 units | Excluded by the PDF (§1.3 p5) |
| Distribution, marketing and sales | Excluded by the PDF (§1.3 p5) |
| After-sales service and consumer maintenance | Excluded by the PDF (§1.3 p5) |
| Choice of microcontroller and real-time OS, and tests on the real board (§4 p22, risk 10) | The simulator runs on Windows and needs no board |
| Retirement from service (§2.4 p13-14) | Happens after the project closes |
| Schedule, budget, team roles and reviews | Project management, not product behaviour |
| Quality plan, operation guide, maintenance documentation, test report and acceptance record (§2.3 p12) | Required from the team by the PDF, but not requested in the brief |
