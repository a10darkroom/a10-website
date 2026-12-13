/**
 * A10 DARKROOM — booking backend (Google Apps Script web app).
 *
 * What it does
 *  - The website form POSTs a request here. A "⏳ REQUEST" event is created in the
 *    Google Calendar "A10 BOOKING" (created on first run) and the owner gets an e-mail
 *    with three buttons: ACCEPT / REJECT / MOVE. The guest gets a "we got it" e-mail.
 *  - ACCEPT → event becomes "✅", guest gets a confirmation.
 *  - REJECT → event is removed, guest gets an e-mail (with an optional message).
 *  - MOVE   → pick a new date/time; event is moved, guest gets the new time.
 *  - You can also just drag or delete the event in Google Calendar: within ~5 minutes a trigger
 *    notices it and e-mails the guest (moved → new time, deleted → rejected).
 *  - GET ?action=busy returns busy slots so the website greys them out.
 *
 * No secrets live in this file. Each booking has its own random token in the links.
 * Setup: see booking/README.md.
 */

const CFG = {
  CALENDAR_NAME: 'A10 BOOKING',
  TZ: 'Europe/Warsaw',
  OPEN_HOUR: 10,      // first possible start
  CLOSE_HOUR: 22,     // everything must end by this hour
  DAYS_AHEAD: 60,     // how far ahead guests can book
  MAX_PER_EMAIL_PER_DAY: 3,
  SITE: 'https://a10darkroom.com',
  BRAND: 'A10 DARKROOM',
};

const P = PropertiesService.getScriptProperties();

/* ---------- entry points ---------- */

function doGet(e) {
  const q = (e && e.parameter) || {};
  if (q.action === 'busy') return json_(busy_(q.from, Number(q.days) || 31));
  if (q.action === 'info') return json_(info_(q.t));       // 1.1: strona decyzji na a10darkroom.com
  if (q.action === 'do') return json_(decide_(q));
  if (q.action === 'decide') return redirect_(q);           // stare linki z maili
  return json_({ ok: true, service: 'A10 booking' });
}

function doPost(e) {
  try {
    const b = JSON.parse((e.postData && e.postData.contents) || '{}');
    if (b.type === 'rent') return json_(rentRequest_(b));   // 1.3: prośba o wypożyczenie sprzętu (zakładka RENT)
    return json_(createRequest_(b));
  } catch (err) {
    return json_({ ok: false, error: 'server', detail: String(err) });
  }
}

/* ---------- calendar ---------- */

function cal_() {
  const id = P.getProperty('CAL_ID');
  if (id) { const c = CalendarApp.getCalendarById(id); if (c) return c; }
  const found = CalendarApp.getCalendarsByName(CFG.CALENDAR_NAME);
  const c = found.length ? found[0] : CalendarApp.createCalendar(CFG.CALENDAR_NAME, { timeZone: CFG.TZ, color: CalendarApp.Color.YELLOW });
  P.setProperty('CAL_ID', c.getId());
  return c;
}

function busy_(from, days) {
  const start = from ? parseLocal_(from, '00:00') : startOfToday_();
  const end = new Date(start.getTime() + Math.min(days, 92) * 864e5);
  const out = cal_().getEvents(start, end).map(ev => ({
    s: Utilities.formatDate(ev.getStartTime(), CFG.TZ, "yyyy-MM-dd'T'HH:mm"),
    e: Utilities.formatDate(ev.getEndTime(), CFG.TZ, "yyyy-MM-dd'T'HH:mm"),
  }));
  return { ok: true, tz: CFG.TZ, open: CFG.OPEN_HOUR, close: CFG.CLOSE_HOUR, busy: out };
}

/* ---------- new request ---------- */

function createRequest_(b) {
  if (b.website) return { ok: true }; // honeypot: bots fill hidden fields
  const s = k => String(b[k] || '').trim().slice(0, 120);
  const r = { first: s('first'), last: s('last'), email: s('email').toLowerCase(), phone: s('phone'),
              space: s('space'), date: s('date'), start: s('start'), hours: Number(b.hours) || 0,
              lang: b.lang === 'pl' ? 'pl' : 'en',
              base: decideBase_(b.base) };
  if (!r.first || !r.last) return { ok: false, error: 'name' };
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(r.email)) return { ok: false, error: 'email' };
  if (!r.space) return { ok: false, error: 'space' };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(r.date) || !/^\d{2}:\d{2}$/.test(r.start)) return { ok: false, error: 'time' };
  if (r.hours < 1 || r.hours > 12) return { ok: false, error: 'hours' };

  const start = parseLocal_(r.date, r.start);
  const end = new Date(start.getTime() + r.hours * 36e5);
  const h0 = Number(r.start.slice(0, 2)), h1 = h0 + r.hours;
  if (start < new Date() || start > new Date(Date.now() + CFG.DAYS_AHEAD * 864e5)) return { ok: false, error: 'time' };
  if (h0 < CFG.OPEN_HOUR || h1 > CFG.CLOSE_HOUR) return { ok: false, error: 'hours' };

  const lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    const cache = CacheService.getScriptCache(), ck = 'n_' + r.email;
    const n = Number(cache.get(ck) || 0);
    if (n >= CFG.MAX_PER_EMAIL_PER_DAY) return { ok: false, error: 'limit' };
    if (cal_().getEvents(start, end).length) return { ok: false, error: 'busy' };

    const token = Utilities.getUuid().replace(/-/g, '');
    const ev = cal_().createEvent(title_('pending', r), start, end, { description: desc_(r, token) });
    ev.setColor(CalendarApp.EventColor.YELLOW);
    const rec = Object.assign(r, { id: ev.getId(), token: token, status: 'pending', s: start.getTime(), e: end.getTime() });
    save_(rec);
    cache.put(ck, String(n + 1), 21600);

    mailOwner_(rec);
    mailGuest_(rec, 'received');
    return { ok: true };
  } finally { lock.releaseLock(); }
}

/* ---------- RENT: prośba o wypożyczenie sprzętu (1.3) ---------- */
// Mail idzie na skrzynkę A10 (odpowiedz = do gościa), gość dostaje potwierdzenie przyjęcia prośby.
// Ceny przychodzą ze strony (data/rent.json); właściciel i tak potwierdza wycenę mailem.
function rentRequest_(b) {
  if (b.website) return { ok: true };
  const s = (v, n) => String(v || '').trim().slice(0, n || 120);
  const r = { first: s(b.first), last: s(b.last), email: s(b.email).toLowerCase(), phone: s(b.phone),
              from: s(b.from, 10), days: Math.round(Number(b.days) || 0), msg: s(b.msg, 1500), lang: b.lang === 'pl' ? 'pl' : 'en' };
  const items = (Array.isArray(b.items) ? b.items : []).slice(0, 40)
    .map(i => ({ name: s(i && i.name), price: Math.max(0, Number(i && i.price) || 0) })).filter(i => i.name);
  if (!r.first || !r.last) return { ok: false, error: 'name' };
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(r.email)) return { ok: false, error: 'email' };
  if (!items.length) return { ok: false, error: 'items' };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(r.from) || parseLocal_(r.from, '23:59') < new Date()) return { ok: false, error: 'time' };
  if (r.days < 1 || r.days > 30) return { ok: false, error: 'days' };
  const cache = CacheService.getScriptCache(), ck = 'r_' + r.email, n = Number(cache.get(ck) || 0);
  if (n >= CFG.MAX_PER_EMAIL_PER_DAY) return { ok: false, error: 'limit' };
  const to = parseLocal_(r.from, '12:00'); to.setDate(to.getDate() + r.days - 1);
  const end = Utilities.formatDate(to, CFG.TZ, 'yyyy-MM-dd');
  const perDay = items.reduce((a, i) => a + i.price, 0), total = perDay * r.days;
  const zl = v => v.toLocaleString('pl-PL') + ' zł';
  const rows = items.map(i => '<tr><td style="padding:6px 0;border-bottom:1px solid #ECE9E2">' + esc_(i.name) +
    '</td><td style="padding:6px 0;border-bottom:1px solid #ECE9E2;text-align:right;white-space:nowrap">' + zl(i.price) + ' / dzień</td></tr>').join('');
  const body = '<p style="font-size:18px"><b>' + esc_(r.first + ' ' + r.last) + '</b> chce wypożyczyć sprzęt</p>' +
    '<table style="width:100%;border-collapse:collapse;font-size:15px">' + rows + '</table>' +
    '<p><b>Termin:</b> ' + r.from + ' – ' + end + ' (' + r.days + (r.days === 1 ? ' dzień' : ' dni') + ')<br>' +
    '<b>Razem:</b> ' + zl(total) + ' <span style="color:#6E6B66">(' + zl(perDay) + ' × ' + r.days + ')</span></p>' +
    '<p>' + esc_(r.email) + (r.phone ? '<br>' + esc_(r.phone) : '') + '<br>Język: ' + r.lang.toUpperCase() + '<br>Regulamin i kaucja 10%: ' + (b.terms ? 'zaakceptowane ✅' : 'BRAK zgody') + '</p>' +
    (r.msg ? '<p><b>Wiadomość:</b><br>' + esc_(r.msg).replace(/\n/g, '<br>') + '</p>' : '') +
    '<p style="color:#6E6B66;font-size:13px">Kliknij „Odpowiedz”, żeby napisać do gościa (dostępność, kaucja, odbiór).</p>';
  MailApp.sendEmail({ to: Session.getEffectiveUser().getEmail(), replyTo: r.email, name: CFG.BRAND + ' rent',
    subject: '📷 RENT: ' + r.first + ' ' + r.last + ' · ' + r.from + ' · ' + r.days + (r.days === 1 ? ' dzień' : ' dni') + ' · ' + zl(total),
    htmlBody: wrap_('Prośba o wypożyczenie', body) });
  const pl = r.lang === 'pl';
  const g = '<p style="font-size:18px">' + (pl ? 'Dzięki, ' : 'Thanks, ') + esc_(r.first) + (pl ? '! Dostaliśmy Twoją prośbę. Potwierdzimy dostępność i kaucję mailem.' : '! We got your request. We will confirm availability and the deposit by e-mail.') + '</p>' +
    '<table style="width:100%;border-collapse:collapse;font-size:15px">' + rows.replace(/ \/ dzień/g, pl ? ' / dzień' : ' / day').replace(/ zł/g, pl ? ' zł' : ' pln') + '</table>' +
    '<p><b>' + (pl ? 'Termin' : 'Dates') + ':</b> ' + r.from + ' – ' + end + '<br><b>' + (pl ? 'Razem' : 'Total') + ':</b> ' + (pl ? zl(total) : total + ' pln') + '</p>' +
    '<p style="color:#6E6B66">' + (pl ? 'Pytania? Po prostu odpowiedz na tego maila.' : 'Questions? Just reply to this e-mail.') + '<br>Chmielna 10A/21B, Warszawa · +48 698-791-455 · @a10_darkroom</p>';
  MailApp.sendEmail({ to: r.email, name: CFG.BRAND, replyTo: Session.getEffectiveUser().getEmail(),
    subject: CFG.BRAND + ' · ' + (pl ? 'Mamy Twoją prośbę o wypożyczenie' : 'We got your rental request'), htmlBody: wrap_(pl ? 'Prośba o wypożyczenie' : 'Rental request', g) });
  cache.put(ck, String(n + 1), 21600);
  return { ok: true };
}

/* ---------- owner decisions (links from the e-mail / event) ---------- */

// 1.1: przyciski w mailu prowadzą na stronę a10darkroom.com/decyzja.html (strona Google
// psuła się przy kilku zalogowanych kontach). Strona pyta skrypt przez fetch (bez ciasteczek).
function decideBase_(u) {
  u = String(u || '');
  return /^https:\/\/a10darkroom\.com\/(dev\/)?$/.test(u) || /^http:\/\/(localhost|127\.0\.0\.1):\d+\/$/.test(u) ? u : CFG.SITE + '/';
}
// Rezerwacje sprzed 1.1 nie mają `base`: kierujemy je na /dev/, gdzie decyzja.html jest zawsze.
function decideLink_(r, d) { return (r.base || CFG.SITE + '/dev/') + 'decyzja.html?t=' + r.token + '&d=' + d; }
function redirect_(q) {
  const rec = load_(q.t);
  const url = decideLink_(rec || { token: esc_(q.t || '') }, esc_(q.d || ''));
  return HtmlService.createHtmlOutput('<p><a href="' + url + '" target="_top">A10 BOOKING →</a></p><script>window.top.location.href=' + JSON.stringify(url) + '</script>');
}
function info_(t) {
  const r = load_(t);
  if (!r) return { ok: false, error: 'gone' };
  return { ok: true, name: r.first + ' ' + r.last, email: r.email, phone: r.phone, space: r.space, status: r.status,
           when: whenText_(r, 'pl'), date: Utilities.formatDate(new Date(r.s), CFG.TZ, 'yyyy-MM-dd'),
           start: Utilities.formatDate(new Date(r.s), CFG.TZ, 'HH:mm'), hours: r.hours };
}
function decide_(q) {
  const lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    const rec = load_(q.t);
    if (!rec) return { ok: false, error: 'gone' };
    const ev = cal_().getEventById(rec.id);
    const msg = String(q.m || '').slice(0, 1500);
    if (q.d === 'accept') {
      rec.status = 'ok';
      if (ev) { ev.setTitle(title_('ok', rec)); ev.setColor(CalendarApp.EventColor.GREEN); }
      save_(rec); mailGuest_(rec, 'accepted', msg);
      return { ok: true, done: 'accept', email: rec.email, when: whenText_(rec, 'pl') };
    }
    if (q.d === 'reject') {
      rec.status = 'rejected'; save_(rec);
      if (ev) ev.deleteEvent();
      mailGuest_(rec, 'rejected', msg); forget_(rec);
      return { ok: true, done: 'reject', email: rec.email };
    }
    if (q.d === 'move') {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(q.nd || '') || !/^\d{2}:\d{2}$/.test(q.nt || '')) return { ok: false, error: 'time' };
      const hours = Math.max(1, Math.min(12, Number(q.nh) || rec.hours));
      const s = parseLocal_(q.nd, q.nt), e = new Date(s.getTime() + hours * 36e5);
      const clash = cal_().getEvents(s, e).filter(x => x.getId() !== rec.id);
      if (clash.length) return { ok: false, error: 'busy' };
      rec.s = s.getTime(); rec.e = e.getTime(); rec.hours = hours; rec.status = 'ok';
      rec.date = q.nd; rec.start = q.nt;
      if (ev) { ev.setTime(s, e); ev.setTitle(title_('ok', rec)); ev.setColor(CalendarApp.EventColor.GREEN); }
      save_(rec); mailGuest_(rec, 'moved', msg);
      return { ok: true, done: 'move', email: rec.email, when: whenText_(rec, 'pl') };
    }
    return { ok: false, error: 'action' };
  } finally { lock.releaseLock(); }
}

/* ---------- changes made directly in Google Calendar ---------- */

// Time trigger (see setup()): every 5 minutes, compares the A10 BOOKING calendar with saved bookings.
function onCalendarChange() {
  const lock = LockService.getScriptLock(); if (!lock.tryLock(20000)) return;
  try {
    const all = P.getProperties();
    Object.keys(all).filter(k => k.indexOf('b_') === 0).forEach(k => {
      const rec = JSON.parse(all[k]);
      if (rec.status === 'rejected') return;
      const ev = cal_().getEventById(rec.id);
      if (!ev) { // deleted in the calendar → treat as rejected
        rec.status = 'rejected'; save_(rec); mailGuest_(rec, 'rejected', ''); forget_(rec); return;
      }
      const s = ev.getStartTime().getTime(), e = ev.getEndTime().getTime();
      if (s !== rec.s || e !== rec.e) { // dragged / edited in the calendar → treat as moved
        rec.s = s; rec.e = e; rec.hours = Math.round((e - s) / 36e5 * 2) / 2;
        rec.date = Utilities.formatDate(new Date(s), CFG.TZ, 'yyyy-MM-dd');
        rec.start = Utilities.formatDate(new Date(s), CFG.TZ, 'HH:mm');
        rec.status = 'ok';
        ev.setTitle(title_('ok', rec)); ev.setColor(CalendarApp.EventColor.GREEN);
        save_(rec); mailGuest_(rec, 'moved', '');
      }
    });
    // drop records of bookings that ended more than 2 days ago
    Object.keys(all).filter(k => k.indexOf('b_') === 0).forEach(k => {
      const rec = JSON.parse(all[k]); if (rec.e < Date.now() - 2 * 864e5) forget_(rec);
    });
  } finally { lock.releaseLock(); }
}

/* ---------- one-time setup: run this once from the editor ---------- */

function setup() {
  const c = cal_();
  ScriptApp.getProjectTriggers().forEach(t => ScriptApp.deleteTrigger(t));
  // Wyzwalacz kalendarza (forUserCalendar) zwracał „błąd serwera”, więc zmiany w kalendarzu sprawdzamy co 5 minut.
  ScriptApp.newTrigger('onCalendarChange').timeBased().everyMinutes(5).create();
  Logger.log('Calendar: ' + c.getName() + ' (' + c.getId() + ')');
}

/* ---------- e-mails ---------- */

function mailOwner_(r) {
  const btn = (d, label, bg, fg) => '<a href="' + decideLink_(r, d) + '" style="display:inline-block;padding:12px 22px;margin:0 8px 8px 0;border-radius:999px;background:' + bg + ';color:' + fg + ';font:700 15px Arial,sans-serif;text-decoration:none">' + label + '</a>';
  const html = wrap_('Nowa rezerwacja', '<p style="font-size:18px"><b>' + esc_(r.first + ' ' + r.last) + '</b> chce zarezerwować <b>' + esc_(r.space) + '</b></p>' +
    '<p>' + whenText_(r, 'pl') + '</p><p>' + esc_(r.email) + (r.phone ? '<br>' + esc_(r.phone) : '') + '</p>' +
    '<p>' + btn('accept', 'AKCEPTUJ', '#E3FF01', '#1C1B1B') + btn('move', 'PRZESUŃ', '#1C1B1B', '#ECE9E2') + btn('reject', 'ODRZUĆ', '#ECE9E2', '#1C1B1B') + '</p>' +
    '<p style="color:#6E6B66;font-size:13px">Możesz też przeciągnąć albo usunąć wpis w kalendarzu A10 BOOKING — gość dostanie maila automatycznie.</p>');
  MailApp.sendEmail({ to: Session.getEffectiveUser().getEmail(), subject: '⏳ Booking: ' + r.first + ' ' + r.last + ' · ' + r.date + ' ' + r.start,
    htmlBody: html, replyTo: r.email, name: CFG.BRAND + ' booking' });
}

const TXT = {
  en: {
    received: ['We got your booking request', 'Thanks, {name}! We got your request and will confirm it soon.'],
    accepted: ['Your booking is confirmed', 'See you, {name}! Your booking is confirmed.'],
    rejected: ['We can’t make this time', 'Sorry, {name}, we can’t take this booking.'],
    moved: ['Your booking has a new time', '{name}, we had to move your booking. Here is the new time.'],
    when: 'When', what: 'What', note: 'Message from us', reply: 'Questions? Just reply to this e-mail.',
    other: 'Pick another time at a10darkroom.com/#booking or reply to this e-mail.',
  },
  pl: {
    received: ['Mamy Twoją prośbę o rezerwację', 'Dzięki, {name}! Dostaliśmy Twoją prośbę i wkrótce ją potwierdzimy.'],
    accepted: ['Rezerwacja potwierdzona', 'Do zobaczenia, {name}! Twoja rezerwacja jest potwierdzona.'],
    rejected: ['Ten termin nie wyjdzie', 'Przykro nam, {name}, nie możemy przyjąć tej rezerwacji.'],
    moved: ['Nowy termin Twojej rezerwacji', '{name}, musieliśmy przesunąć Twoją rezerwację. Oto nowy termin.'],
    when: 'Kiedy', what: 'Co', note: 'Wiadomość od nas', reply: 'Pytania? Po prostu odpowiedz na tego maila.',
    other: 'Wybierz inny termin na a10darkroom.com/#booking albo odpowiedz na tego maila.',
  },
};

function mailGuest_(r, kind, msg) {
  const t = TXT[r.lang] || TXT.en;
  const head = t[kind][0], lead = t[kind][1].replace('{name}', esc_(r.first));
  let body = '<p style="font-size:18px">' + lead + '</p>';
  if (kind !== 'rejected') body += '<p><b>' + t.what + ':</b> ' + esc_(r.space) + '<br><b>' + t.when + ':</b> ' + whenText_(r, r.lang) + '</p>';
  if (msg) body += '<p><b>' + t.note + ':</b><br>' + esc_(msg).replace(/\n/g, '<br>') + '</p>';
  if (kind === 'rejected') body += '<p>' + t.other + '</p>';
  body += '<p style="color:#6E6B66">' + t.reply + '<br>Chmielna 10A/21B, Warszawa · +48 698-791-455 · @a10_darkroom</p>';
  MailApp.sendEmail({ to: r.email, subject: CFG.BRAND + ' · ' + head, htmlBody: wrap_(head, body), name: CFG.BRAND,
    replyTo: Session.getEffectiveUser().getEmail() });
}

function wrap_(h, inner) {
  return '<div style="background:#ECE9E2;padding:28px;font:16px/1.5 Arial,sans-serif;color:#1C1B1B">' +
    '<div style="max-width:560px;margin:0 auto"><div style="background:#1C1B1B;color:#ECE9E2;padding:18px 22px;font:800 20px Arial,sans-serif;letter-spacing:.04em">A10 DARKROOM</div>' +
    '<div style="background:#fff;padding:24px 22px"><h2 style="margin:0 0 14px;font-size:24px">' + esc_(h) + '</h2>' + inner + '</div></div></div>';
}

/* ---------- helpers ---------- */

function title_(st, r) { return (st === 'ok' ? '✅ ' : '⏳ PROŚBA · ') + r.first + ' ' + r.last + ' · ' + r.space + ' (' + r.hours + ' h)'; }
function desc_(r, token) {
  const link = d => decideLink_(Object.assign({}, r, { token: token }), d);
  return 'Gość: ' + r.first + ' ' + r.last + '\nE-mail: ' + r.email + (r.phone ? '\nKontakt: ' + r.phone : '') +
    '\nCo: ' + r.space + '\nJęzyk: ' + r.lang.toUpperCase() +
    '\n\nAKCEPTUJ: ' + link('accept') + '\nPRZESUŃ: ' + link('move') + '\nODRZUĆ: ' + link('reject') +
    '\n\n(Możesz też przeciągnąć lub usunąć ten wpis — gość dostanie maila.)';
}
function whenText_(r, lang) {
  const s = new Date(r.s), e = new Date(r.e);
  const days = lang === 'pl' ? ['niedziela','poniedziałek','wtorek','środa','czwartek','piątek','sobota'] : ['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];
  const dow = days[Number(Utilities.formatDate(s, CFG.TZ, 'u')) % 7];
  return dow + ', ' + Utilities.formatDate(s, CFG.TZ, 'dd.MM.yyyy') + ', ' + Utilities.formatDate(s, CFG.TZ, 'HH:mm') + '–' + Utilities.formatDate(e, CFG.TZ, 'HH:mm');
}
function parseLocal_(d, t) {
  // build a Date for wall-clock time d (yyyy-MM-dd) t (HH:mm) in CFG.TZ
  const guess = new Date(d + 'T' + t + ':00Z');
  const off = Utilities.formatDate(guess, CFG.TZ, 'Z'); // e.g. +0100
  const sign = off[0] === '-' ? -1 : 1, mins = sign * (Number(off.slice(1, 3)) * 60 + Number(off.slice(3, 5)));
  return new Date(guess.getTime() - mins * 6e4);
}
function startOfToday_() { return parseLocal_(Utilities.formatDate(new Date(), CFG.TZ, 'yyyy-MM-dd'), '00:00'); }
function save_(rec) { P.setProperty('b_' + rec.token, JSON.stringify(rec)); }
function load_(token) { const v = token && P.getProperty('b_' + String(token).replace(/[^a-f0-9]/g, '')); return v ? JSON.parse(v) : null; }
function forget_(rec) { P.deleteProperty('b_' + rec.token); }
function esc_(s) { return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
function json_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
function page_(h, inner) {
  return HtmlService.createHtmlOutput('<meta name="viewport" content="width=device-width,initial-scale=1"><style>body{margin:0;background:#ECE9E2;color:#1C1B1B;font:17px/1.5 Arial,sans-serif}main{max-width:520px;margin:0 auto;padding:28px 20px}h1{font-size:30px;margin:0 0 16px}label{display:block;margin:14px 0 0;font-weight:700;font-size:14px}input,textarea{display:block;width:100%;box-sizing:border-box;margin-top:6px;padding:12px;border:1.5px solid #CFCBC2;border-radius:10px;font:16px Arial,sans-serif;background:#fff}button{margin-top:20px;padding:14px 26px;border:0;border-radius:999px;background:#1C1B1B;color:#ECE9E2;font:700 16px Arial,sans-serif;cursor:pointer}</style><main><h1>' + esc_(h) + '</h1>' + inner + '</main>')
    .setTitle('A10 BOOKING').addMetaTag('viewport', 'width=device-width, initial-scale=1');
}
