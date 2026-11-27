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

- **`open-settings.yaml`:** the settings button is parent-locked (hold 3 s; in `__DEV__` builds the countdown is skipped, so run the flows against a Release build). Maestro's `longPressOn` holds only ~3 s, as long as the countdown, so the flow holds with a 5 s `swipe` that does not move, at `96%,5%` (the gear on both iPad and the Android tablet).
- **Android:** `maestro --device <emulator> test -e APP_ID=com.issiedice .maestro/` (needs `JAVA_HOME=/opt/homebrew/opt/openjdk@21`). The flows read `appId: ${APP_ID || "..."}`: an `env:` default would override `-e`.

- **No Detox config:** IssieDice uses Maestro only; there is no `.detoxrc.js`.

- **Screenshots:** Maestro writes screenshots to `~/.maestro/tests/<timestamp>/` by default. Pass `--output <dir>` to redirect them.
