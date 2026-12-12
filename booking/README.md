# A10 BOOKING — Google Calendar backend

`Code.gs` is a Google Apps Script web app that runs on the A10 Google account.

Flow: website form → request lands in the Google Calendar **A10 BOOKING** as "⏳ PROŚBA" →
owner gets an e-mail with **AKCEPTUJ / PRZESUŃ / ODRZUĆ** → the guest gets an e-mail for each step.
Dragging or deleting the event in Google Calendar also e-mails the guest (moved / rejected) — checked every 5 minutes.

## Setup (once)
1. script.google.com → New project "A10 BOOKING", paste `Code.gs` and `appsscript.json` (or `clasp push`).
2. Run `setup` once on the **a10darkroom** account (not a private one) and allow Calendar + Gmail access. It creates the calendar and a 5-minute trigger.
3. Deploy → New deployment → Web app, execute as **me**, access **Anyone**. Copy the `/exec` URL.
4. Put that URL in `index.html` → `const BOOK_URL = '…'`, commit, push.

Settings (hours, how far ahead, limits) are in `CFG` at the top of `Code.gs`.
After editing `Code.gs`: Deploy → Manage deployments → edit → New version (the URL stays the same).
