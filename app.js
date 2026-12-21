const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const en = document.documentElement.lang === 'en';
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

// Mobiles Menü nach Auswahl oder mit Escape schließen
const menu = $('.menu');
menu?.addEventListener('click', e => { if (e.target.closest('a')) menu.open = false; });
menu?.addEventListener('keydown', e => {
  if (e.key === 'Escape') { menu.open = false; $('summary', menu).focus(); }
});

// Untere Leiste nur zeigen, wenn weder der Hauptknopf im Einstieg noch das Formular sichtbar ist
const form = $('#form');
const bar = $('.bar');
if (bar) {
  const seen = new Set();
  const io = new IntersectionObserver(list => {
    for (const e of list) seen[e.isIntersecting ? 'add' : 'delete'](e.target);
    bar.classList.toggle('away', seen.size > 0);
  });
  [$('.hero .actions'), form].filter(Boolean).forEach(el => io.observe(el));
}

// Aktuellen Abschnitt in der Navigation markieren (nur Startseite)
const spy = new IntersectionObserver(list => {
  for (const e of list) for (const a of $$(`nav a[href="#${e.target.id}"]`)) {
    e.isIntersecting ? a.setAttribute('aria-current', 'true') : a.removeAttribute('aria-current');
  }
}, { rootMargin: '-40% 0px -55% 0px' });
new Set($$('nav a[href^="#"]:not(.btn)').map(a => a.hash)).forEach(h => $(h) && spy.observe($(h)));

// Dezentes Einblenden beim Scrollen; ohne JavaScript oder bei reduzierter Bewegung ist alles sofort sichtbar
if (!calm) {
  const io = new IntersectionObserver(list => list.filter(e => e.isIntersecting).forEach((e, n) => {
    io.unobserve(e.target);
    e.target.style.opacity = '';
    e.target.animate([{ opacity: 0, transform: 'translateY(12px)' }, { opacity: 1, transform: 'none' }],
      { duration: 350, delay: n * 40, easing: 'ease-out', fill: 'backwards' });
  }), { rootMargin: '0px 0px -10% 0px' });
  $$('.card').filter(el => el.getBoundingClientRect().top > innerHeight).forEach(el => { el.style.opacity = 0; io.observe(el); });
}

const longDate = iso => new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
const asOf = stand => en ? `${longDate(stand.slice(0, 10).split('.').reverse().join('-'))}, ${stand.slice(11)}` : `${stand} Uhr`;

// Belegte Nächte (siehe availability.py); ohne Daten bleibt der Hinweis "auf Anfrage" stehen
const stay = fetch(new URL('availability.json', document.currentScript.src), { cache: 'no-cache' }).then(r => r.ok ? r.json() : null).catch(() => null);

const cal = $('#kalender');
if (cal) stay.then(data => {
  if (!data) { $$('.cal-nav, .cal-months, .cal-legend', cal).forEach(el => el.remove()); return; }
  const busy = new Set(data.belegt[cal.dataset.slug]);
  const now = new Date();
  const iso = (y, m, d) => new Date(Date.UTC(y, m, d)).toISOString().slice(0, 10);
  const today = iso(now.getFullYear(), now.getMonth(), now.getDate());
  const el = (tag, cls, text) => Object.assign(document.createElement(tag), { className: cls || '', textContent: text ?? '' });
  const month = at => {
    const y = now.getFullYear(), m = now.getMonth() + at;
    const table = el('table');
    table.append(el('caption', '', new Date(y, m, 1).toLocaleDateString(en ? 'en-GB' : 'de-DE', { month: 'long', year: 'numeric' })));
    const head = table.createTHead().insertRow();
    (en ? ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'] : ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So']).forEach(d => { const th = el('th', '', d); th.scope = 'col'; head.append(th); });
    const body = table.createTBody();
    let row = body.insertRow();
    for (let i = (new Date(y, m, 1).getDay() + 6) % 7; i > 0; i--) row.insertCell();
    for (let d = 1, last = new Date(y, m + 1, 0).getDate(); d <= last; d++) {
      if (row.cells.length === 7) row = body.insertRow();
      const day = iso(y, m, d);
      const state = day < today ? 'past' : busy.has(day) ? 'busy' : day <= data.bis ? 'free' : 'past';
      const td = el('td', state, d);
      if (state !== 'past') td.append(el('span', 'sr', state === 'busy' ? (en ? ' booked' : ' belegt') : (en ? ' available' : ' frei')));
      row.append(td);
    }
    return table;
  };
  const max = (Number(data.bis.slice(0, 4)) - now.getFullYear()) * 12 + Number(data.bis.slice(5, 7)) - 1 - now.getMonth();
  let at = 0;
  const show = n => {
    at = Math.min(Math.max(n, 0), max);
    $('.cal-months', cal).replaceChildren(month(at), month(at + 1));
    $('.prev', cal).disabled = at === 0;
    $('.next', cal).disabled = at === max;
  };
  $('.prev', cal).onclick = () => show(at - 1);
  $('.next', cal).onclick = () => show(at + 1);
  $('.cal-stand', cal).textContent = en
    ? `As of ${asOf(data.stand)}. New arrivals are possible on departure days. Only our confirmation is binding.`
    : `Stand: ${asOf(data.stand)}. Am Abreisetag ist eine neue Anreise möglich. Verbindlich ist unsere Bestätigung.`;
  show(0);
});

// Anfrage: prüft die Angaben und übergibt sie an WhatsApp oder das E-Mail-Programm
if (form) {
  const f = form.elements;
  const now = new Date();
  const today = [now.getFullYear(), now.getMonth() + 1, now.getDate()].map(n => String(n).padStart(2, '0')).join('-');
  const day = iso => en ? longDate(iso) : iso.split('-').reverse().join('.');
  f.anreise.min = f.abreise.min = today;

  // Entwurf bis zum Schließen des Tabs behalten, auch beim Wechsel zwischen den Apartmentseiten
  const fields = ['apartment', 'anreise', 'abreise', 'personen', 'firma', 'nachricht'];
  try {
    const draft = JSON.parse(sessionStorage.getItem('anfrage') || '{}');
    for (const n of fields) if (draft[n] && !(n === 'apartment' && f.apartment.value)) f[n].value = draft[n];
  } catch { /* Speicher gesperrt oder beschädigt: Formular startet leer */ }
  const save = () => {
    try { sessionStorage.setItem('anfrage', JSON.stringify(Object.fromEntries(fields.map(n => [n, f[n].value])))); } catch { /* Speicher gesperrt */ }
  };

  const maxGuests = () => Number(f.apartment.selectedOptions[0].dataset.max);
  const checks = {
    anreise: () => !f.anreise.value ? (en ? 'Please choose your arrival date.' : 'Bitte wählen Sie Ihren Anreisetag.')
      : f.anreise.value < today ? (en ? 'The arrival date is in the past. Please choose a later date.' : 'Der Anreisetag liegt in der Vergangenheit. Bitte wählen Sie einen späteren Tag.') : '',
    abreise: () => !f.abreise.value ? (en ? 'Please choose your departure date.' : 'Bitte wählen Sie Ihren Abreisetag.')
      : f.abreise.value <= f.anreise.value ? (en ? 'Departure must be after arrival. Please choose a later date.' : 'Die Abreise muss nach der Anreise liegen. Bitte wählen Sie einen späteren Tag.') : '',
    personen: () => {
      const n = Number(f.personen.value);
      if (!Number.isInteger(n) || n < 1) return en ? 'Please enter the number of guests.' : 'Bitte geben Sie die Anzahl der Personen an.';
      if (n <= maxGuests()) return '';
      return en ? `There is space for up to ${maxGuests()} guests here. Please change the number or the apartment.`
        : `Hier ist Platz für höchstens ${maxGuests()} Personen. Bitte ändern Sie die Anzahl oder das Apartment.`;
    },
  };
  // Hinweis statt Sperre: Der Kalender kann älter sein als die letzte Buchung
  const hint = async () => {
    const data = await stay;
    const from = f.anreise.value, to = f.abreise.value;
    const taken = data?.belegt[f.apartment.value]?.some(d => d >= from && d < to);
    $('#belegt').textContent = !(from && to && taken) ? '' : en
      ? `According to the calendar (as of ${asOf(data.stand)}), this apartment is partly booked during your dates. You are still welcome to enquire without obligation.`
      : `Laut Kalender (Stand ${asOf(data.stand)}) ist dieses Apartment in Ihrem Zeitraum teilweise belegt. Sie können trotzdem unverbindlich anfragen.`;
  };
  hint();
  const summary = $('#summary');
  const isBad = n => f[n].getAttribute('aria-invalid') === 'true';
  const listErrors = () => {
    const bad = Object.keys(checks).filter(isBad);
    $('ul', summary).replaceChildren(...bad.map(n => {
      const li = document.createElement('li');
      const a = document.createElement('a');
      a.href = `#${n}`;
      a.textContent = $(`#${n}-err`).textContent;
      a.onclick = e => { e.preventDefault(); f[n].focus(); };
      li.append(a);
      return li;
    }));
    if (!bad.length) summary.hidden = true;
    return bad;
  };
  const check = n => {
    const msg = checks[n]();
    $(`#${n}-err`).textContent = msg;
    f[n].setAttribute('aria-invalid', String(!!msg));
  };

  form.addEventListener('focusout', e => { if (checks[e.target.name] && e.target.value) check(e.target.name); });
  form.addEventListener('input', e => {
    save();
    hint();
    if (e.target.name === 'anreise') f.abreise.min = f.anreise.value || today;
    if (e.target.name === 'apartment') check('personen');
    Object.keys(checks).filter(isBad).forEach(check);
    if (!summary.hidden) listErrors();
  });

  form.addEventListener('submit', e => {
    e.preventDefault();
    Object.keys(checks).forEach(check);
    const status = $('#form-status');
    status.classList.remove('done');
    if (listErrors().length) { summary.hidden = false; summary.focus(); return; }
    const text = (en ? [
      'Hello,\n\nI am interested in a stay at 3-2-1meins Apartments.\n',
      `Apartment: ${f.apartment.selectedOptions[0].text}`,
      `Arrival: ${day(f.anreise.value)}`,
      `Departure: ${day(f.abreise.value)}`,
      `Guests: ${f.personen.value}`,
      f.firma.value.trim() && `Company: ${f.firma.value.trim()}`,
      f.nachricht.value.trim() && `\n${f.nachricht.value.trim()}`,
      '\nPlease send me a non-binding offer.\n\nThank you!',
    ] : [
      'Guten Tag,\n\nich interessiere mich für einen Aufenthalt bei 3-2-1meins Apartments.\n',
      `Apartment: ${f.apartment.selectedOptions[0].text}`,
      `Anreise: ${day(f.anreise.value)}`,
      `Abreise: ${day(f.abreise.value)}`,
      `Personen: ${f.personen.value}`,
      f.firma.value.trim() && `Unternehmen: ${f.firma.value.trim()}`,
      f.nachricht.value.trim() && `\n${f.nachricht.value.trim()}`,
      '\nBitte senden Sie mir ein unverbindliches Angebot.\n\nVielen Dank!',
    ]).filter(Boolean).join('\n');
    const mail = e.submitter?.value === 'mail';
    if (mail) location.href = `mailto:${form.dataset.mail}?subject=${encodeURIComponent(en ? 'Apartment enquiry Remscheid' : 'Anfrage Apartment Remscheid')}&body=${encodeURIComponent(text.replace(/\n/g, '\r\n'))}`;
    else window.open(`https://wa.me/${form.dataset.wa}?text=${encodeURIComponent(text)}`, '_blank', 'noopener');
    status.classList.add('done');
    $('span', status).textContent = en
      ? `Your enquiry is ready. Please send it ${mail ? 'in your email app' : 'in WhatsApp'}.`
      : `Ihre Anfrage ist vorbereitet. Bitte senden Sie sie ${mail ? 'in Ihrem E-Mail-Programm' : 'in WhatsApp'} noch ab.`;
  });
}

// Fotoansicht: Knöpfe, Pfeiltasten und Wischen; nach unten wischen schließt
const viewer = $('.viewer');
if (viewer) {
  const links = $$('a[data-photo]');
  const img = $('img', viewer);
  let i = 0;
  const show = n => {
    i = (n + links.length) % links.length;
    img.src = links[i].href;
    img.alt = $('img', links[i]).alt;
    $('figcaption', viewer).textContent = `${i + 1} ${en ? 'of' : 'von'} ${links.length}: ${links[i].dataset.photo}`;
    if (!calm) img.animate([{ opacity: .3 }, { opacity: 1 }], { duration: 200, easing: 'ease-out' });
  };
  links.forEach((a, n) => a.addEventListener('click', e => { e.preventDefault(); show(n); viewer.showModal(); }));
  $('.prev', viewer).onclick = () => show(i - 1);
  $('.next', viewer).onclick = () => show(i + 1);
  $('.close', viewer).onclick = () => viewer.close();
  viewer.addEventListener('close', () => links[i].focus());
  viewer.addEventListener('keydown', e => {
    if (e.key === 'ArrowLeft') show(i - 1);
    if (e.key === 'ArrowRight') show(i + 1);
  });
  let start = null;
  viewer.addEventListener('touchstart', e => {
    start = e.touches.length === 1 ? [e.touches[0].clientX, e.touches[0].clientY] : null; // zwei Finger: Zoom nicht stören
  }, { passive: true });
  viewer.addEventListener('touchmove', e => {
    if (start) img.style.transform = `translate(${e.touches[0].clientX - start[0]}px, ${Math.max(0, e.touches[0].clientY - start[1])}px)`;
  }, { passive: true });
  const end = e => {
    img.style.transform = '';
    if (!start || e.type === 'touchcancel') return;
    const dx = e.changedTouches[0].clientX - start[0];
    const dy = e.changedTouches[0].clientY - start[1];
    start = null;
    if (dy > 100 && dy > Math.abs(dx)) viewer.close();
    else if (Math.abs(dx) > 50) show(i + (dx < 0 ? 1 : -1));
  };
  viewer.addEventListener('touchend', end);
  viewer.addEventListener('touchcancel', end);
}
