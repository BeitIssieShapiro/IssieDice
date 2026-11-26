# IssieDice

IssieDice is a React Native dice-rolling app with customizable dice faces, sound effects, and a hidden settings panel (long-press the corner in dev mode).

## Development

- Developer prefers to commit on their own — do not create commits without being asked.
- Do not run Metro yourself; the developer starts it manually.

## E2E Tests (Maestro)

**Tests:** `.maestro/` — `roll-dice.yaml` (core roll flow), `open-settings.yaml` (settings panel access).

**Run** (app installed and running, Maestro CLI installed):
```
maestro test .maestro/roll-dice.yaml         # single flow
maestro test .maestro/                       # all flows
```

**Key implementation notes:**

- **Framework:** [Maestro](https://maestro.mobile.dev/) — flows are YAML files that drive the app via its accessibility tree. No build step required; Maestro connects to the running app via its bundle ID (`com.issieshapiro.IssieDice`).

- **`open-settings.yaml` known issue:** The settings panel is revealed by a long-press on the corner button (in `__DEV__` mode, `countdown` hits 0 on `PressIn`). Maestro's `longPressOn` command may not correctly trigger React Native's `onPressIn` / `onLongPress` chain on all versions. If the panel doesn't appear, verify Maestro version and try adjusting the duration in the YAML.

- **No Detox config:** IssieDice uses Maestro only; there is no `.detoxrc.js`.

- **Screenshots:** Maestro writes screenshots to `~/.maestro/tests/<timestamp>/` by default. Pass `--output <dir>` to redirect them.
