// Family events: today first, then the next two weeks, from the FamilyWall calendar.
const M = Modifier, { Normal, Medium, SemiBold, Bold } = FontWeight, middle = Alignment.CenterVertically, LANG = "de-CH";
const K = { ground: ColorProvider("#1F4E79", "#10293F"), ink: ColorProvider("#FFFFFF", "#FFFFFF"), soft: ColorProvider("#D6E3EF", "#C2D0DC"), box: ColorProvider("#163A5C", "#1B3E5E"), accent: ColorProvider("#CFE4FF", "#CFE4FF"), onAccent: ColorProvider("#10293F", "#10293F"), track: ColorProvider("#3F709D", "#34607F") };
const edge = ctx => (ctx.width < 150 || ctx.height < 130 ? 16 : 20);
const say = (text, size, weight, color, m = M, more) => Text(String(text), m, { fontSize: size, fontWeight: weight, color, letterSpacing: 0, maxLines: 1, overflow: TextOverflow.Ellipsis, ...(more?.maxLines > 1 && size < 20 ? { lineHeight: size * 1.3 } : {}), ...more });
const heroSize = (value, room, most = 34) => [48, 34, 28].find(s => s <= most && [...String(value)].reduce((w, c) => w + (/[a-z .,:]/.test(c) ? 0.52 : c > '\u2E7F' ? 1 : 0.6), 0) * s <= room * 0.92) ?? 20;
const well = (K, m, tight, ...kids) => Column(m.background(K.box, RoundedCornerShape(16)).padding(tight ? 6 : 12), ...kids);
const pill = (text, onClick, fill, ink, m = M, high = 40) => Button(m.height(high), { onClick, shape: CircleShape, colors: ButtonDefaults.buttonColors({ containerColor: fill, contentColor: ink }), contentPadding: PaddingValues({ horizontal: 10 }) }, say(text, 15, SemiBold));
const disc = (icon, says, onClick, fill, ink, m = M, size = 40) => FilledIconButton(m.size(size), { onClick, colors: IconButtonDefaults.filledIconButtonColors({ containerColor: fill, contentColor: ink }) }, Icon(icon, M.size(20), { bold: true, contentDescription: says }));
const fits = (room, pitch, ctx) => Math.max(1, Math.floor(room / (pitch * Math.min(ctx.fontScale, 1.2)) + (ctx.fontScale > 1 ? 0.15 : 0)));
// Dates: a day is a whole number since 1970.
const DAY = 86400000;
const dayAt = (year, month, day) => Date.UTC(year, month - 1, day) / DAY;
const FORMATS = new Map(), formatOf = (locale, options) => { const key = locale + JSON.stringify(options); if (!FORMATS.has(key)) FORMATS.set(key, new Intl.DateTimeFormat(locale, options)); return FORMATS.get(key); };
const dayOf = (when, zone) => {
  if (typeof when === "string" && /^\d{4}-\d{2}-\d{2}([T ][\d:.]+)?$/.test(when)) return dayAt(+when.slice(0, 4), +when.slice(5, 7), +when.slice(8, 10));
  if (typeof when === "number" && Math.abs(when) < 1e7) return when;
  const date = new Date(typeof when === "number" && when >= 1e9 && when < 4e9 ? when * 1000 : when ?? NaN), p = {};
  if (isNaN(date)) return NaN;
  for (const { type, value } of formatOf("en-US", { timeZone: zone, year: "numeric", month: "numeric", day: "numeric" }).formatToParts(date)) p[type] = +value;
  return dayAt(p.year, p.month, p.day);
};
const partsOf = day => { const d = new Date(day * DAY); return { year: d.getUTCFullYear(), month: d.getUTCMonth() + 1, n: d.getUTCDate(), weekday: d.getUTCDay() }; };
const sayDay = (day, locale, options = { weekday: "short", month: "short", day: "numeric" }) => formatOf(locale, { ...options, timeZone: "UTC" }).format(new Date(day * DAY));
const midnights = (now, n = 3) => Array.from({ length: n }, (_, i) => { const d = new Date(now); return { at: new Date(d.getFullYear(), d.getMonth(), d.getDate() + i + 1).getTime() + 1000, state: {} }; });
const wd = day => sayDay(day, LANG, { weekday: "short" }).replace(".", "");

const EVERY = 30, LATE = (2 * EVERY + 1) * 60000, SPAN = 16;
const clock = e => (/^\d/.test(e.time) ? e.time : "");
const str = v => (typeof v === "string" ? v : "");
const seen = r => { if (!r.text) return r.data; try { return JSON.parse(r.text); } catch { return r.data; } };
// Only what render() shows. Dates and times are read as they stand there: FamilyWall sends them in the family's zone.
const rowsOf = d => {
  if (!Array.isArray(d?.events)) throw new Error("list_events gave another shape");
  return d.events.filter(e => e && e.id && (e.date || e.start)).slice(0, 80).map(e => {
    const from = str(e.date) || str(e.start), to = str(e.end_date) || str(e.end) || from, a = dayOf(from.slice(0, 10)), z = dayOf(to.slice(0, 10)), holiday = str(e.calendar) === "Feiertage";
    return { id: String(e.id), title: str(e.title).replace(/\s*\(regionaler Feiertag\)/, "") || "Ohne Titel", a, z: Math.max(a, to.slice(11, 16) === "00:00" ? z - 1 : z) || a, time: holiday ? "Feiertag" : e.all_day ? "Ganztags" : from.slice(11, 16) || "Ganztags", holiday };
  }).filter(e => e.a > 0);
};
async function pull(ctx) {
  const s = ctx.state, r = await connector.call("list_events", { days: SPAN });
  if (!r.text && !r.data) return;   // the phone's own check sends nothing
  s.events = rowsOf(seen(r)); s.at = ctx.now;
  if (s.twoTaps && !s.armed) s.byTap = s.twoTaps = false;   // the server marks the tool now
  s.armed = null;
}

widget = {
  initialState: { events: [], at: 0, armed: null, byTap: false, twoTaps: false }, refreshMinutes: EVERY,
  leftOut: { small: ["refresh"] },
  async load(ctx) {
    if (ctx.state.byTap) return;
    try { await pull(ctx); } catch (e) { if (!/changes things/.test(e.message)) throw e; ctx.state.byTap = true; }
  },
  timeline(ctx) { const a = ctx.state.armed; return [a && a.until > ctx.now ? { at: a.until, state: { armed: null } } : null, ...midnights(ctx.now)].filter(Boolean).sort((x, y) => x.at - y.at); },
  actions: {
    async refresh(ctx) {
      try { await pull(ctx); } catch (e) { if (!e.declined && !e.confirm) throw e; ctx.state.twoTaps = !!e.confirm; ctx.state.armed = e.confirm ? { until: ctx.now + 20000 } : null; }
    },
  },
  render(ctx) {
    const W = ctx.width, H = ctx.height, E = edge(ctx), s = ctx.state, small = ctx.size === "small", wide = ctx.size === "wide", large = ctx.size === "large", flat = wide && H < 130;
    const today = dayOf(ctx.now, ctx.timeZone), room = W - 2 * E, old = s.at && ctx.now - s.at > LATE;
    const live = s.events.filter(e => e.z >= today).map(e => ({ ...e, day: Math.max(e.a, today) })).sort((x, y) => x.day - y.day || x.holiday - y.holiday || clock(x).localeCompare(clock(y)));
    const list = live.some(e => e.day === today) ? live : [{ id: "none", title: "Nichts geplant", day: today, time: "" }, ...live];
    const near = (day, brief) => (day === today ? "Heute" : day === today + 1 ? "Morgen" : brief ? wd(day) + " " + partsOf(day).n + "." : wd(day) + ", " + partsOf(day).n + "." + partsOf(day).month + ".");
    const armed = s.armed && s.armed.until > ctx.now;
    const loadKey = (m = M.fillMaxWidth()) => pill(armed ? "Nochmals" : "Laden", action("refresh"), K.accent, K.onAccent, m);
    const again = disc("arrowClockwise", "Aktualisieren", action("refresh"), K.track, K.ink, M.requiredSize(32), 32);
    const age = old ? "Stand " + formatOf(LANG, { hour: "2-digit", minute: "2-digit", timeZone: ctx.timeZone }).format(new Date(s.at)) : null;

    // The shape: a tile for each day, today first and lit; a dot marks a day with events.
    const cols = Math.min(7, Math.floor((room + 6) / (small ? 32 : 36))), tileH = small ? 40 : 60;
    const one = day => { const now = day === today, has = live.some(e => e.a <= day && day <= e.z), ink = now ? K.onAccent : K.ink;
      return Column(M.weight(1).height(tileH).background(now ? K.accent : has ? K.track : K.box, RoundedCornerShape(12)), { verticalArrangement: Arrangement.spacedBy(small ? 2 : 4, middle), horizontalAlignment: Alignment.CenterHorizontally },
        small ? null : say(wd(day), 13, Normal, now ? K.onAccent : K.ink), say(partsOf(day).n, 15, SemiBold, ink),
        has ? Box(M.size(6).background(ink, CircleShape)) : Spacer(M.height(6))); };
    const strip = rows => Column(M.fillMaxWidth().semantics({ contentDescription: "Termine an " + Array.from({ length: rows * cols }, (_, i) => today + i).filter(day => live.some(e => e.a <= day && day <= e.z)).length + " von " + rows * cols + " Tagen" }), { verticalArrangement: Arrangement.spacedBy(6) }, Array.from({ length: rows }, (_, r) => Row(M.fillMaxWidth(), { horizontalArrangement: Arrangement.spacedBy(6) }, Array.from({ length: cols }, (_, i) => one(today + r * cols + i)))));

    const rows = (m, high, wideRoom) => {
      if (!s.at || !live.length) { const failed = !!ctx.loadError && !s.at, [big, note] = s.byTap && !s.at ? ["Bereit", "Tippe auf Laden"] : failed ? ["Keine Daten", "Bald wieder"] : !s.at ? ["Moment", "Termine kommen"] : ["Keine Termine", "Alles frei"];
        return well(K, m, small, { verticalArrangement: Arrangement.spacedBy(4, middle), horizontalAlignment: Alignment.CenterHorizontally }, small || wide ? null : Icon("calendar", M.size(20), { tint: K.accent }), say(big, small ? 13 : 15, SemiBold, K.ink, M, { maxLines: 2, textAlign: TextAlign.Center }), small || flat ? null : say(note, 13, Normal, K.soft, M, { maxLines: 2, textAlign: TextAlign.Center })); }
      const brief = wideRoom < 165, two = !flat && wideRoom < (large ? 300 : 200) && !(wide && high < 110), size = small || wide ? 13 : 15, k = Math.min(Math.max(list.length, 1), fits(high, two ? (size === 15 ? 68 : 60) : wide ? 40 : 52, ctx));
      return LazyColumn(m, items(list, { key: e => e.id }, e => { const now = e.day === today, tone = now ? K.accent : K.soft;
        const title = say(e.title, size, SemiBold, K.ink, M, { maxLines: two ? 2 : 1 });
        const cell = M.fillMaxWidth().fillParentMaxHeight(1 / k);
        return large ? Row(cell, { horizontalArrangement: Arrangement.spacedBy(12), verticalAlignment: middle }, say(near(e.day), 15, now ? SemiBold : Normal, tone, M.width(72)), Column(M.weight(1), { verticalArrangement: Arrangement.spacedBy(4) }, title, e.time ? say(e.time, 13, Normal, K.soft) : null))
          : Column(cell, { verticalArrangement: Arrangement.spacedBy(4, middle) }, title, say(near(e.day, brief) + ((brief ? clock(e) : e.time) ? " · " + e.time : ""), 13, Normal, tone)); }));
    };

    let body;
    if (wide) {
      const tw = flat ? 64 : Math.max(72, Math.min(120, W * 0.28)), lw = room - tw - 12 - (flat ? 44 : 0), inner = H - (flat ? 24 : 2 * E);
      const leaf = Column(M.width(tw).fillMaxHeight().background(K.accent, RoundedCornerShape(16)), { verticalArrangement: Arrangement.Center, horizontalAlignment: Alignment.CenterHorizontally },
        say(wd(today), 15, Normal, K.onAccent), say(partsOf(today).n, flat ? 28 : 48, Bold, K.onAccent), flat ? null : say(sayDay(today, LANG, { month: "short" }), 15, Normal, K.onAccent));
      const list2 = flat ? rows(M.weight(1).fillMaxHeight(), inner, lw)
        : Column(M.weight(1).fillMaxHeight(), { verticalArrangement: Arrangement.spacedBy(4) }, s.byTap ? loadKey() : Row(M.fillMaxWidth(), { verticalAlignment: middle }, say(age ?? "Termine", 15, Normal, K.soft, M.weight(1)), again), rows(M.fillMaxWidth().weight(1), inner - 36, lw));
      body = Row(M.fillMaxSize().padding({ horizontal: E, vertical: flat ? 12 : E }), { horizontalArrangement: Arrangement.spacedBy(12), verticalAlignment: middle }, flat && s.byTap ? loadKey(M.width(96)) : leaf, list2, flat && !s.byTap ? again : null);
    } else {
      const lines = !small && H >= 480 ? 2 : 1, tight = W < 170, date = sayDay(today, LANG, { day: "numeric", month: tight ? "short" : "long" }), size = heroSize(date, room);
      const head = small ? say(age ?? wd(today) + ", " + sayDay(today, LANG, { day: "numeric", month: "short" }), 15, SemiBold, K.ink)
        : Column(M.fillMaxWidth(), Row(M.fillMaxWidth(), { verticalAlignment: middle }, say(age ?? (tight ? wd(today) : sayDay(today, LANG, { weekday: "long" })), 15, Normal, K.soft, M.weight(1), { maxLines: age ? 2 : 1 }), s.byTap ? null : again), say(date, size, Bold, K.ink));
      const used = small ? 18 + 8 + 40 + 8 : 32 + size * 1.2 + 12 + lines * 66;
      body = Column(M.fillMaxSize().padding(E), { verticalArrangement: Arrangement.spacedBy(small ? 8 : 12) }, head, s.byTap ? loadKey() : strip(lines), rows(M.fillMaxWidth().weight(1), H - 2 * E - used, room));
    }
    return MaterialTheme({ colorScheme: { primary: K.accent, onPrimary: K.onAccent } }, Surface({ color: K.ground, contentColor: K.ink }, body));
  },
};
