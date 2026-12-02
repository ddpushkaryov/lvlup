# LvlUP — Daily Planner

LvlUP is a swipeable two-page daily planner with morning and evening pages, plus a calendar history so you can see how you did over time.

Built with **Capacitor 8** — a web app running inside an Android shell, with biometric auth and local reminders. The whole interface is in Ukrainian.

## What it is

LvlUP started as a problem I couldn't solve on my own: no planner worked for me. So I built one.

- **Two swipeable pages** — a morning page to set your day, an evening page to reflect.
- **Calendar history** — see how you did over time.
- **Biometric auth** — your data stays on your device.
- **Local reminders** — nothing leaves your phone.

## Stack

- **Capacitor 8** (`@capacitor/core`, `@capacitor/android`, `@capacitor/cli`)
- **Biometric auth:** `@aparajita/capacitor-biometric-auth`
- **Local notifications:** `@capacitor/local-notifications`
- **Filesystem + share:** `@capacitor/filesystem`, `@capacitor/share`
- **Web:** vanilla HTML/CSS/JS (no build step)

## Getting started

```bash
npm install
npx capacitor sync
npx capacitor open android
```

The web app lives in `www/`. Sync it into the Android shell before opening the project.

## License

Personal project. All rights reserved.
