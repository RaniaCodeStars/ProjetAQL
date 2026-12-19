# Traceability matrix

Links each requirement in [requirements.md](requirements.md) to its code and tests.
Paths are relative to `logiciel/`. Each test title carries the tag of the
requirement it covers, for example `[REQ-10]`.

`tests/traceability.test.ts` fails if a requirement is missing here, if a file does
not exist, or if a listed test file does not contain the requirement's tag.

"Planned" marks work in a later milestone. None may remain at delivery.

| REQ | Modules | Tests |
|---|---|---|
| REQ-01 | src/sim/profiles.ts, src/sim/controller.ts | tests/sim/cycle.test.ts |
| REQ-02 | src/sim/profiles.ts, src/sim/controller.ts | tests/sim/cycle.test.ts |
| REQ-03 | src/sim/controller.ts, src/sim/plant.ts | tests/sim/cycle.test.ts |
| REQ-04 | src/sim/controller.ts | tests/sim/cycle.test.ts |
| REQ-05 | src/sim/controller.ts | tests/sim/safety.test.ts |
| REQ-06 | src/sim/controller.ts, src/ui/text.ts, src/render/controlPanel.ts | tests/sim/cycle.test.ts, tests/ui/ui.test.ts |
| REQ-07 | src/sim/controller.ts, src/render/controlPanel.ts | tests/sim/cycle.test.ts, tests/render/visuals.test.ts |
| REQ-08 | src/sim/controller.ts, src/ui/buzzer.ts | tests/sim/cycle.test.ts |
| REQ-09 | src/sim/controller.ts, src/render/controlPanel.ts, src/ui/controls.ts | tests/sim/cycle.test.ts, tests/e2e/controls.spec.ts |
| REQ-10 | src/sim/controller.ts | tests/sim/safety.test.ts, tests/e2e/controls.spec.ts |
| REQ-11 | src/sim/controller.ts | tests/sim/safety.test.ts |
| REQ-12 | src/sim/hardware.ts, src/sim/simulation.ts, src/ui/telemetryPanel.ts | tests/sim/safety.test.ts, tests/e2e/faults.spec.ts |
| REQ-13 | src/sim/profiles.ts, src/sim/hardware.ts | tests/sim/physics.test.ts |
| REQ-14 | src/sim/profiles.ts, src/sim/hardware.ts | tests/sim/physics.test.ts |
| REQ-15 | src/sim/hardware.ts | tests/sim/physics.test.ts |
| REQ-16 | src/sim/profiles.ts, src/render/powerCord.ts | tests/sim/physics.test.ts, tests/render/visuals.test.ts |
| REQ-17 | src/sim/simulation.ts, src/render/cookerModel.ts | tests/sim/physics.test.ts |
| REQ-18 | src/sim/hardware.ts | tests/sim/physics.test.ts |
| REQ-19 | src/sim/clock.ts, src/sim/simulation.ts | tests/sim/physics.test.ts |
| REQ-20 | ../documents/traceability.md | tests/traceability.test.ts |
| REQ-21 | electron/main.ts | tests/e2e/view.spec.ts |
| REQ-22 | package.json | Planned (milestone 6) |
| REQ-23 | ../documents/requirements.md, package.json | tests/traceability.test.ts |
| REQ-24 | Planned (milestone 6) | Planned |
| REQ-25 | src/sim/simulation.ts, eslint.config.js, tsconfig.sim.json | tests/sim/physics.test.ts |
| REQ-26 | src/sim/random.ts, src/sim/clock.ts, src/sim/simulation.ts | tests/sim/physics.test.ts |
| REQ-27 | src/sim/stateMachine.ts | tests/sim/stateMachine.test.ts |
| REQ-28 | src/sim/plant.ts | tests/sim/physics.test.ts |
| REQ-29 | src/sim/controller.ts | tests/sim/cycle.test.ts, tests/e2e/controls.spec.ts |
| REQ-30 | src/render/scene.ts, src/render/cookerModel.ts | tests/e2e/view.spec.ts |
| REQ-31 | src/render/scene.ts, src/render/contents.ts, src/render/visuals.ts | tests/render/visuals.test.ts, tests/e2e/controls.spec.ts |
| REQ-32 | src/render/visuals.ts, src/render/effects.ts, src/render/contents.ts, src/render/controlPanel.ts | tests/render/visuals.test.ts, tests/render/effects.test.ts |
| REQ-33 | src/sim/simulation.ts, src/render/scene.ts, src/ui/controls.ts, src/app/main.ts | tests/sim/stateMachine.test.ts, tests/e2e/controls.spec.ts |
| REQ-34 | src/sim/simulation.ts, src/sim/clock.ts, src/ui/controls.ts | tests/sim/physics.test.ts, tests/e2e/controls.spec.ts |
| REQ-35 | src/sim/profiles.ts, src/sim/plant.ts, src/ui/controls.ts | tests/sim/cycle.test.ts, tests/ui/ui.test.ts |
| REQ-36 | src/sim/simulation.ts, src/ui/telemetry.ts, src/ui/telemetryPanel.ts, src/ui/chart.ts, src/ui/history.ts | tests/sim/physics.test.ts, tests/ui/ui.test.ts, tests/e2e/controls.spec.ts |
| REQ-37 | src/sim/controller.ts, src/ui/controls.ts | tests/sim/safety.test.ts, tests/e2e/faults.spec.ts |
| REQ-38 | src/sim/plant.ts, src/render/effects.ts, src/ui/controls.ts | tests/sim/safety.test.ts, tests/render/visuals.test.ts, tests/e2e/faults.spec.ts |
| REQ-39 | src/sim/plant.ts, src/ui/controls.ts | tests/sim/safety.test.ts, tests/e2e/faults.spec.ts |
| REQ-40 | src/sim/controller.ts, src/sim/hardware.ts, src/ui/controls.ts | tests/sim/safety.test.ts, tests/e2e/faults.spec.ts |
| REQ-41 | src/sim/hardware.ts, src/sim/controller.ts, src/ui/controls.ts | tests/sim/safety.test.ts, tests/e2e/faults.spec.ts |
| REQ-42 | tsconfig.json, eslint.config.js | tests/traceability.test.ts |
