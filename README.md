# Piplup Pomodoro

My girlfriend needed to lock in and study, so I made her this Piplup themed Pomodoro Timer App with Electron.

The animations and sprites I also created myself in Aseprite, the Piplup changes based on what activity is being done (working, short break, long break etc)!

This was super fun to make.

## What it does

- **Pomodoro / short break / long break** — Switch between modes via tabs
- **Customizable durations** — Set your own timer lengths (default 25/5/15 min)
- **Desktop notifications** — Alerts when a session ends
- **Sound effects** — Optional audio cues
- **Dark mode** — Toggle in settings
- **Auto-start** — Option to automatically begin the next session
- **Progress bar** — Visual countdown for the current session

Runs as a standalone desktop app on macOS and Windows.

## Tech stack

- **Electron** — Cross-platform desktop shell
- **Vanilla JS** — No framework; plain HTML, CSS, and JavaScript
- **electron-builder** — Packaging for distribution

## Installation

### Prerequisites

You need [Node.js](https://nodejs.org/) installed (v18 or newer recommended).

### Mac

1. Clone or download this repo
2. Open Terminal, `cd` into the project folder
3. Install dependencies:

```bash
npm install
```

4. Run the app:

```bash
npm start
```

To build a distributable `.dmg`:

```bash
npm run build:mac
```

The built app will be in the `dist/mac-arm64` folder (or `dist/mac` on Intel Macs).

### Windows

1. Clone or download this repo
2. Open Command Prompt or PowerShell, `cd` into the project folder
3. Install dependencies:

```bash
npm install
```

4. Run the app:

```bash
npm start
```

To build a Windows installer (`.exe`):

```bash
npm run build:win
```

The installer will be in the `dist` folder.

## Keyboard shortcuts

- **Space** — Play / pause
- **Ctrl+R** — Reset timer
- **M** — Mute / unmute sound

## Project structure

```
├── main.js       — Electron main process, window setup, IPC
├── renderer.js   — Timer logic, UI updates, settings
├── index.html    — App layout and structure
├── styles.css    — Layout and theming
└── assets/       — Icons and optional Piplup GIFs
```
