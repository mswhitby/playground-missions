# Playground Missions — isolated prototype v0.1.0

An **original**, standalone proof of concept for cooperative classroom programming games. No dependency on CodinGame, school systems, the live Playground, Supabase, student identities, or grades. No package downloads, paid service, or account required.

## Run locally

Requirements: Node.js 20+ (tested with Node 24) and a normal web browser.

From this folder:

```sh
npm test
npm run check
npm start
```

Open `http://127.0.0.1:8787`. Create a room with a fictional call sign. Open a **separate browser profile or private window** and join the same room using the displayed code and a different fictional call sign. A duplicated tab could inherit the same session identity.

### Try it with a second device on your own trusted network

Only use fictional aliases. This prototype uses HTTP, not encrypted HTTPS, and is not meant for public hosting or real student data.

On the Linux laptop:

```sh
HOST=0.0.0.0 PORT=8787 npm start
hostname -I
```

Open the laptop's reachable LAN address and port 8787 on the second device. Both devices must be allowed to reach each other; school network policy, firewalls, or client isolation can prevent this. Do not change school network controls to bypass a restriction. The default localhost mode works without network sharing.

## Mission 001: Project Lockdown

Target: introductory game programming (Boolean expressions, movement arithmetic, game state). A two-player team must restore the power relay and cargo lift. The two repairs must be performed by **different players**. They unlock the emergency airlock, and the final repair completes the shared mission. Teams may inspect every terminal. Incorrect checks do not award progress.

- Click a station, repair its return expression, and select Test & repair.
- Inspect sample cases, get a hint, and reset the expression if needed.
- Watch your teammate's repair status and activity log update automatically (850 ms polling).
- A room supports up to four aliases, but the three-task mission is designed for two operators.
- Refresh retains the room session; drafts are in-memory per page. Leave clears that browser's token but does not remove its reserved seat. Rooms expire after two hours or a server restart.

**Scope:** This is a restricted C#-style expression editor, not a full C# compiler or Unity runtime. It supports numbers, Boolean values, named primitive variables, parentheses and logical/arithmetic/comparison operators. No statements, loops, method calls, properties, or arbitrary code execution. The server parses and interprets expressions and evaluates public formative cases. The syntax/number semantics are not claimed to match all C# behavior. No solutions or teacher keys are sent in the client bundle; the cases are intentionally public. This is not authoritative grading.

## Architecture

- `public/`: dependency-free web UI and lab schematic
- `src/mission.mjs`: authored mission data, dependencies, skill tags and formative check cases
- `src/expression.mjs`: bounded primitive expression parser/interpreter (no eval or arbitrary server execution)
- `src/server.mjs`: small in-memory Node HTTP service, cryptographic room codes and bearer tokens, per-room state isolation, distinct-contributor rule, rate limit on checks
- `test/mission.test.mjs`: executable unit and actual multi-client HTTP tests
- `test/browser-smoke.py`: two isolated Chromium contexts, desktop/mobile viewport, full mission and reload (optional Python/Playwright/Chromium prerequisites)

No dependency installation is needed to run the app or Node tests.

## Verification, 2026-12-03

- `npm run check`: passed (all JavaScript modules).
- `npm test`: passed 4 test groups (expression validation, puzzle checks, two-player HTTP flow, hosted pilot access guard).
- Two real HTTP clients on the same local server demonstrated distinct members, room isolation, rejected incorrect and premature repairs, contribution enforcement, shared unlock and final completion; unauthorized access rejected.
- Browser smoke authored but not completed in the development environment: the Chromium launcher exists but its executable was missing. Run the optional browser test on a machine with Python playwright and Chromium installed:
  `CHROMIUM=/path/to/chromium python3 test/browser-smoke.py`
- Not tested on a physical school device or network. No hosted deployment, production integration, or database migration.

## Next development gates

1. Test on two browser profiles on the Linux laptop; then verify connectivity on two permitted school devices.
2. Improve the visual world and feedback from the game state (first prototype is a schematic, not a 3D environment).
3. Pilot a 4-player mission and teacher session controls, rejoin/seat management, timed activities, reliable draft persistence and collaboration.
4. Separate environment, mission catalog and language runner interfaces; evaluate reusing the **existing Playground runtimes** instead of building another multi-language runner.
5. Decide whether to host using the existing approved site and Supabase identity/session service. Confirm network compatibility, authorization, private data rules, abuse controls, quotas and combined additional infrastructure cost under $20/month *before* integration.
6. A future trusted grader must be isolated from credentials and protected tests; no prototype room status or local practice points may become a verified grade.

This source is intentionally isolated. GitHub repo: `mswhitby/playground-missions`. The current repository is public, so only original formative practice and public developer fixtures belong here. The canonical `mswhitby/playground` and pending review PRs are untouched.

## Optional Render hosted pilot — configuration ready, not deployed

No laptop server is needed. The repository's `render.yaml` specifies a **single free web service**, no database, no subscription upgrade and no automatic deployments. Render supplies the port and it binds to all interfaces only in the hosted configuration. Health checks use `/health`.

1. Sign in to Render and choose **New → Blueprint**. Connect only `mswhitby/playground-missions`.
2. Confirm the instance plan is **Free**, the selected branch is `main`, and no paid resources appear. Do not proceed if Render requires a paid plan. Do not authorize automatic payment overages.
3. When prompted for `MISSION_ACCESS_CODE`, enter a unique random passphrase of at least 12 characters (prefer 24 or more). Never commit the value or use a school account password. This controls room creation and joining; it is not school authentication.
4. Approve the initial deployment only when ready. Render assigns an HTTPS URL. Open the same URL from two devices using different test aliases and the same pilot access code; join the same room with its six-character room code.
5. Do not use real student data or grade this activity. Free services can sleep, cold-start and restart; room state is ephemeral and expires after at most two hours. Test on the permitted school network before scheduling a class.

Alternatively, create a Node Web Service manually with build command `npm test && npm run check`, start `npm start`, free instance, `HOST=0.0.0.0`, `PILOT_HOSTED=1`, `MISSION_ACCESS_CODE` (secret), health check `/health`, and auto-deploy off. A hosted process refuses to start without a valid access code. The access code is never included in static content or an API response; room tokens protect state and checks. Limited failed access attempts are throttled. This is an access-controlled synthetic-data prototype, not production-ready student authentication.

### Repository status

Initialized as an independent public GitHub prototype, with original public practice cases and developer fixtures, no student information, secret, private challenge-bank material or protected assessment test. Keep real grading tests and account records separate. The main Playground remains unchanged. No Render service has been provisioned or deployed.
