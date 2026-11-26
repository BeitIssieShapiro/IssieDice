# Maestro flows (smoke e2e)

Install: `curl -fsSL "https://get.maestro.mobile.dev" | bash`
Run against a debug/release build on a booted simulator/emulator:

    maestro test .maestro/                       # iOS (bundle id com.issieshapiro.IssieDice)
    maestro test -e APP_ID=com.issiedice .maestro/   # Android

The app has no testIDs yet, so flows use visible English text and screen
points. Run the simulator in English. Adding `testID`s to the settings button,
the dice canvas and the settings sections would make these flows sturdier.
