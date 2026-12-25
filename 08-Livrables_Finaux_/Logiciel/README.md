# Cuiseur de riz: 3D rice cooker simulator

A Windows desktop app that simulates the FFE / Road Runner rice cooker: a 3D cooker
you can operate, driven by a deterministic simulation engine. The interface is in French.

- Requirements: [`../documents/requirements.md`](../documents/requirements.md)
- Traceability: [`../documents/traceability.md`](../documents/traceability.md)

## Run in development

Requires Node.js 22 or later. Run every command from `logiciel/`.

```
npm install
npm run dev
```

| Command | What it does |
|---|---|
| `npm run dev` | Opens the app with live reload of the interface |
| `npm start` | Builds, then opens the app |
| `npm test` | Unit tests: engine, visuals, telemetry, traceability |
| `npm run test:e2e` | Builds, then operates the real app window (about 2 minutes) |
| `npm run typecheck` / `npm run lint` | Static checks |

## Build the installer

```
npm run dist
```

This creates `release/Cuiseur-de-riz-Setup-1.0.0.exe`. An app that runs without
installation is in `release/win-unpacked/`. `npm run test:package` runs the end-to-end
tests against that packaged app.

The installer is not signed, so Windows SmartScreen may warn. Choose "Informations
complémentaires", then "Exécuter quand même".

## Run a full cycle

1. Click **Brancher**.
2. Choose a mode. Select **Maintien 4 h** to keep the rice warm after cooking.
3. Set the speed to 100×.
4. Click **Marche**. Normal mode takes about 48 simulated minutes, or 30 seconds at 100×.

Cooking ends by itself when the water is gone. Keep-warm follows only if it was selected.

## Controls

| Action | 3D view | Panels |
|---|---|---|
| Plug in or out | Click the plug or the outlet | Brancher / Débrancher |
| Mode, soaking, keep-warm, start, cancel | Click the front panel buttons | Cuiseur |
| Open or close the lid | Click the lid | Ouvrir / Fermer couvercle |
| Remove or replace the pot | Click the pot (lid open) | Retirer / Remettre marmite |
| Rice, water, market, voltage, speed, room temperature | | Marmite, Alimentation, Simulation |
| Faults | | Pannes |
| Orbit, zoom, pan | Drag, wheel, right-drag | |

Changing the rice or water always puts fresh raw rice in the pot. Contents are locked
during a cycle.

### Faults

| Button | What happens |
|---|---|
| Retirer l'eau | Fault E3 (dry heating) once the pot passes 105 °C without boiling |
| Trop remplir | The pot boils over. The cooker has no water sensor, so it reports no fault. |
| Couvercle ouvert | Heat and steam escape, so cooking is slower |
| Capteur débranché | Fault E4 at once during a cycle, or at the next start |
| Capteur bloqué | The software is misled. The hardware cut-off trips above 140 °C. |
| Coupure de courant | Everything stops. When power returns, the cooker is idle and the cycle is lost. |

Removing the pot during a cycle gives fault E1. Reaching 140 °C on the sensor gives E2;
in practice E3 stops the heater first, so E2 is covered by unit tests. **Annuler** clears
a fault once its cause is gone. After the thermal cut-off trips, let the pot cool below
60 °C, then reset it with the button that appears under the actuators.

## Architecture

```mermaid
flowchart LR
  subgraph sim["src/sim: engine, runs headless"]
    controller["Controller<br/>(embedded software)"]
    machine["State machine"]
    hardware["Sensors, heater,<br/>supply, thermal cut-off"]
    plant["Plant<br/>(pot, water, rice)"]
    controller --> machine
    controller -- heater command --> hardware
    hardware -- power --> plant
    plant -- temperature --> hardware
    hardware -- sensor readings --> controller
  end
  app["src/app<br/>clock and wiring"]
  render["src/render<br/>3D view"]
  ui["src/ui<br/>panels, graph, buzzer"]
  render -- clicks --> app
  ui -- commands --> app
  app -- commands, fixed steps --> sim
  sim -- snapshot, event log --> app
  app --> render
  app --> ui
```

- The controller sees only what the real cooker could: temperature sensor, pot-presence
  sensor and buttons. It never sees the water level or the lid.
- The engine advances in fixed 0.1 s steps. The same seed and commands give the same run.
- The view and panels hold no cooker logic. ESLint and a separate TypeScript
  configuration stop the engine from importing them or using the DOM.
- All constants are in `src/sim/profiles.ts`. `SPEC` holds the values fixed by the PDF;
  the rest are project assumptions.

## Known limitations

- The PDF gives no cooking curves, times or keep-warm temperature. The values used are
  plausible assumptions, not measurements of a real cooker.
- The pot and its contents share one temperature. There is no hot spot at the bottom.
- The remaining cooking time is an estimate. It is off by more with unusual loads or an
  open lid.
- Mains frequency is shown but does not affect the model.
- Closing the app loses the current run: nothing is saved, by design (REQ-21).
- Windows x64 only.

## Small additions beyond the requirements

- **Riz cru et eau conseillée**: refills the pot with the right amount of water.
- **Tension**: low, nominal or high supply, to demonstrate the voltage limits.
- Stuck-sensor fault, which demonstrates the hardware cut-off.
- Readout when hovering over the temperature graph.
