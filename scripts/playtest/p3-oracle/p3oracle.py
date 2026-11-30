# Oráculo P3: calcula a mano (camino independiente de la app) las cifras esperadas
# del conjunto de límites de docs/prueba-a-fondo/README.md §6.4.
# Ejecutar: python -X utf8 p3oracle.py   (imprime un JSON con cada cifra)
# Zona Europe/Madrid implementada a mano: CET (+1) y CEST (+2) de último domingo de
# marzo 01:00Z a último domingo de octubre 01:00Z.
from datetime import datetime, timedelta, timezone
import statistics, json

def last_sunday(y, m):
    d = datetime(y, m + 1, 1) - timedelta(days=1) if m < 12 else datetime(y, 12, 31)
    while d.weekday() != 6:
        d -= timedelta(days=1)
    return d

def offset_for_utc(u):
    y = u.year
    s = last_sunday(y, 3).replace(hour=1, tzinfo=timezone.utc)
    e = last_sunday(y, 10).replace(hour=1, tzinfo=timezone.utc)
    return 2 if s <= u < e else 1

def L(s, fold=0):
    """'YYYY-MM-DD HH:MM:SS' hora de Madrid -> datetime UTC. fold=1: segunda vez (otoño)."""
    naive = datetime.strptime(s, '%Y-%m-%d %H:%M:%S')
    cands = []
    for off in (2, 1):
        u = (naive - timedelta(hours=off)).replace(tzinfo=timezone.utc)
        if offset_for_utc(u) == off:
            cands.append(u)
    if not cands:
        raise ValueError('hora inexistente ' + s)
    cands.sort()
    return cands[min(fold, len(cands) - 1)]

def local(u):
    return (u + timedelta(hours=offset_for_utc(u))).replace(tzinfo=None)

def offs(u):
    return '+0%d:00' % offset_for_utc(u)

TITLE150 = ('The Extraordinarily Long and Winding Chronicle of the Lighthouse Keeper '
            'Who Mapped Every Tide, Storm, Gull and Shipwreck Along the Coast Forever')
TITLE150 = (TITLE150 + ' ' * 200)[:150].rstrip()
while len(TITLE150) < 150:
    TITLE150 += 'x'
assert len(TITLE150) == 150

G = {}  # id -> dict
def game(gid, title, kind='lib', endless=False, emulated=False):
    G[gid] = dict(id=gid, title=title, kind=kind, endless=endless, emulated=emulated, pts=[], spend=[])

PT = {}
def pt(gid, pid, manual=None, deleted=False, platform='PC'):
    PT[pid] = dict(gid=gid, pid=pid, manual=manual, deleted=deleted, events=[], sessions=[], platform=platform)
    G[gid]['pts'].append(pid)

def ev(pid, typ, when, prec='datetime', fold=0):
    PT[pid]['events'].append(dict(type=typ, at=L(when, fold), prec=prec, local=when))

def ses(pid, start, end, device='D1', by='watcher', sfold=0, efold=0):
    s = L(start, sfold); e = L(end, efold) if end else None
    dur = round((e - s).total_seconds()) if e else None
    PT[pid]['sessions'].append(dict(start=s, end=e, dur=dur, device=device, by=by, ls=start, le=end))

def spend(gid, amount, when, cur='EUR', typ='purchase', prec='day'):
    G[gid]['spend'].append(dict(amount=amount, at=L(when), cur=cur, type=typ, prec=prec, local=when))

# ── El conjunto ───────────────────────────────────────────────
game('G01', 'Lanternfall')
pt('G01', 'G01-P1')
ev('G01-P1', 'started', '2024-01-01 10:00:00')
d = datetime(2024, 1, 1)
for i in range(900):
    day = (d + timedelta(days=i)).strftime('%Y-%m-%d')
    ses('G01-P1', day + ' 10:00:00', day + ' 12:13:20')
ev('G01-P1', 'completed', '2026-06-18 12:13:20')
spend('G01', 40.00, '2024-01-01 00:00:00')

game('G02', 'Q'); pt('G02', 'G02-P1')
ev('G02-P1', 'started', '2025-03-03 20:00:00'); ses('G02-P1', '2025-03-03 20:00:00', '2025-03-03 20:00:00')

game('G03', '20482048'); pt('G03', 'G03-P1'); pt('G03', 'G03-P2')
ev('G03-P1', 'started', '2025-03-04 20:00:00')
ses('G03-P1', '2025-03-04 20:00:00', '2025-03-04 20:00:01')
ses('G03-P1', '2025-03-05 20:00:00', '2025-03-05 20:00:59')
ses('G03-P1', '2025-03-06 20:00:00', '2025-03-06 20:01:00')
ev('G03-P1', 'dropped', '2025-03-10 00:00:00', 'day')
ev('G03-P2', 'started', '2025-09-01 18:00:00'); ses('G03-P2', '2025-09-01 18:00:00', '2025-09-01 19:30:00')

game('G04', 'Marathon of Ash'); pt('G04', 'G04-P1')
ev('G04-P1', 'started', '2025-11-14 18:00:00'); ses('G04-P1', '2025-11-14 18:00:00', '2025-11-16 10:00:00')
ev('G04-P1', 'completed', '2025-11-16 10:00:00')

game('G05', TITLE150); pt('G05', 'G05-P1')
ev('G05-P1', 'started', '2024-05-10 23:30:00'); ses('G05-P1', '2024-05-10 23:30:00', '2024-05-11 01:30:00')

game('G06', 'Pixel Garden \U0001F331\U0001F3AE'); pt('G06', 'G06-P1'); pt('G06', 'G06-P2')
ev('G06-P1', 'started', '2024-08-31 22:00:00'); ses('G06-P1', '2024-08-31 22:00:00', '2024-09-01 02:00:00')
ev('G06-P1', 'completed', '2024-09-01 02:00:00')
ev('G06-P2', 'started', '2025-12-20 21:00:00'); ses('G06-P2', '2025-12-20 21:00:00', '2025-12-20 23:00:00')
ev('G06-P2', 'completed', '2025-12-20 23:00:00')
spend('G06', 15.00, '2024-08-31 00:00:00', cur='USD')

game('G07', '"Quote" / Back\\slash'); pt('G07', 'G07-P1')
ev('G07-P1', 'started', '2025-12-31 22:00:00'); ses('G07-P1', '2025-12-31 22:00:00', '2026-01-01 04:00:00')
ev('G07-P1', 'on_hold', '2026-01-05 00:00:00', 'day')

game('G08', 'حكاية الرمال'); pt('G08', 'G08-P1')
ev('G08-P1', 'started', '2026-03-29 01:30:00'); ses('G08-P1', '2026-03-29 01:30:00', '2026-03-29 03:30:00')

game('G09', 'Twin Harbor'); pt('G09', 'G09-P1')
ev('G09-P1', 'started', '2026-10-25 01:30:00')
ses('G09-P1', '2026-10-25 01:30:00', '2026-10-25 03:30:00', sfold=0, efold=0)

game('G10', 'Twin Harbor'); pt('G10', 'G10-P1')

game('G11', '  Spaced Out  '); pt('G11', 'G11-P1')
ev('G11-P1', 'started', '2026-04-10 20:00:00'); ses('G11-P1', '2026-04-10 20:00:00', '2026-04-10 22:00:00')
game('G12', 'Ironwake'); pt('G12', 'G12-P1')
ev('G12-P1', 'started', '2026-04-10 21:00:00'); ses('G12-P1', '2026-04-10 21:00:00', '2026-04-10 23:00:00')

game('G13', 'Doubletap'); pt('G13', 'G13-P1')
ev('G13-P1', 'started', '2026-05-02 18:00:00')
ses('G13-P1', '2026-05-02 18:00:00', '2026-05-02 19:00:00')
ses('G13-P1', '2026-05-02 19:00:01', '2026-05-02 20:00:00')

game('G14', 'Elsewhere Saga'); pt('G14', 'G14-P1', manual=35)
ev('G14-P1', 'started', '2024-02-01 00:00:00', 'month'); ev('G14-P1', 'completed', '2024-06-01 00:00:00', 'month')

game('G15', 'Year Only'); pt('G15', 'G15-P1', manual=12)
ev('G15-P1', 'started', '2025-01-01 00:00:00', 'year'); ev('G15-P1', 'completed', '2025-01-01 00:00:00', 'year')

game('G16', 'Free Orbit'); pt('G16', 'G16-P1', manual=150)
ev('G16-P1', 'started', '2024-03-01 20:00:00'); ses('G16-P1', '2024-03-01 20:00:00', '2024-03-01 23:00:00')
spend('G16', 0, '2024-03-01 00:00:00')

game('G17', 'Gilded Shelf'); pt('G17', 'G17-P1')
spend('G17', 249.99, '2025-06-01 00:00:00')

game('G18', 'Cent Store'); pt('G18', 'G18-P1')
ev('G18-P1', 'started', '2026-02-02 20:00:00'); ses('G18-P1', '2026-02-02 20:00:00', '2026-02-02 20:30:00')
spend('G18', 0.01, '2026-02-02 00:00:00')

game('G19', 'Whale Tower'); pt('G19', 'G19-P1')
ev('G19-P1', 'started', '2026-03-01 20:00:00'); ses('G19-P1', '2026-03-01 20:00:00', '2026-03-01 21:00:00')
spend('G19', 999999.99, '2026-03-01 00:00:00')
spend('G19', -59.99, '2026-03-02 00:00:00', typ='ingame_spend')

game('G20', 'Neverending Fields', endless=True); pt('G20', 'G20-P1', manual=300)
ev('G20-P1', 'started', '2024-01-15 20:00:00')
ses('G20-P1', '2026-06-30 20:00:00', '2026-06-30 22:00:00')
ev('G20-P1', 'resting', '2026-07-01 00:00:00', 'day')

game('G21', 'Negative Hours'); pt('G21', 'G21-P1', manual=-10)
ev('G21-P1', 'started', '2026-01-10 00:00:00', 'day'); ev('G21-P1', 'dropped', '2026-01-20 00:00:00', 'day')

game('G22', 'Undated Legacy'); pt('G22', 'G22-P1', manual=20)

game('G23', 'Future Ending'); pt('G23', 'G23-P1')
ev('G23-P1', 'started', '2026-09-01 20:00:00'); ses('G23-P1', '2026-09-01 20:00:00', '2026-09-01 21:00:00')
ev('G23-P1', 'completed', '2030-01-01 00:00:00', 'day')

game('G24', 'Two Fronts'); pt('G24', 'G24-P1'); pt('G24', 'G24-P2')
ev('G24-P1', 'started', '2026-08-01 00:00:00', 'day')
ses('G24-P1', '2026-08-02 20:00:00', '2026-08-02 21:00:00')
ev('G24-P2', 'started', '2026-07-01 00:00:00', 'day')

game('G25', 'Ghost Entry', kind='deleted'); pt('G25', 'G25-P1')
ev('G25-P1', 'started', '2025-05-05 20:00:00'); ses('G25-P1', '2025-05-05 20:00:00', '2025-05-05 22:00:00')
spend('G25', 50, '2025-05-05 00:00:00')

game('G26', 'Lost Second'); pt('G26', 'G26-P1'); pt('G26', 'G26-P2', deleted=True); pt('G26', 'G26-P3')
ev('G26-P1', 'started', '2024-10-01 20:00:00'); ses('G26-P1', '2024-10-01 20:00:00', '2024-10-01 21:00:00')
ev('G26-P1', 'completed', '2024-10-05 00:00:00', 'day')
ev('G26-P3', 'started', '2025-10-01 20:00:00'); ses('G26-P3', '2025-10-01 20:00:00', '2025-10-01 21:00:00')

game('G27', 'Cartridge Kid', emulated=True); pt('G27', 'G27-P1', platform='Emulated')
ev('G27-P1', 'started', '2025-07-07 19:00:00'); ses('G27-P1', '2025-07-07 19:00:00', '2025-07-07 20:30:00')
game('G28', 'Disc Runner', emulated=True); pt('G28', 'G28-P1', platform='Emulated')
ev('G28-P1', 'started', '2025-07-08 19:00:00'); ses('G28-P1', '2025-07-08 19:00:00', '2025-07-08 20:00:00')
UNASSIGNED = dict(start=L('2025-07-09 19:00:00'), end=L('2025-07-09 19:45:00'), dur=2700)

game('G29', 'Elsewhere Live'); pt('G29', 'G29-P1')
ev('G29-P1', 'started', '2026-11-20 20:00:00')
ses('G29-P1', '2026-11-20 20:00:00', '2026-11-20 21:00:00', device='D2')
ses('G29-P1', '2026-12-10 10:00:00', None, device='D2')

game('G36', 'Paperwork Beaten'); pt('G36', 'G36-P1', manual=8)
ev('G36-P1', 'completed', '2025-02-14 12:00:00', 'unknown')

for gid, title in [('P30', 'Someday Spire'), ('P31', 'Pinned Peak'), ('P32', 'Unreleased Utopia'),
                   ('P33', 'Bought Not Played'), ('P34', 'Round Tripper'), ('P35', 'Long Wait')]:
    game(gid, title, kind='plan')
pt('P34', 'P34-P1')
spend('P33', 19.99, '2025-11-11 00:00:00')

NOW = L('2026-12-10 12:00:00')

# ── Derivaciones (reglas verificadas en el código) ─────────────
LIB = [g for g in G.values() if g['kind'] == 'lib']
def live_pts(g): return [PT[p] for p in g['pts'] if not PT[p]['deleted']]
def sessions_of(g): return [s for p in live_pts(g) for s in p['sessions']]
def events_of(g): return [e for p in live_pts(g) for e in p['events']]

def latest_real(events):
    best = None
    for e in events:  # orden de creación = orden de escritura; a igual instante gana el posterior
        if best is None or e['at'] >= best['at']:
            best = e
    return best

def manual_anchor_year(g, p):
    if g['endless']: return None
    evs = [e for e in p['events'] if e['prec'] != 'unknown']
    ends = [e['at'] for e in evs if e['type'] in ('completed', 'dropped', 'on_hold')]
    if ends: return local(max(ends)).year
    starts = [e['at'] for e in evs if e['type'] == 'started']
    return local(min(starts)).year if starts else None

out = {}
per_game = {}
for g in LIB:
    ss = sessions_of(g)
    tracked = sum(s['dur'] or 0 for s in ss)
    manual = sum((p['manual'] or 0) for p in live_pts(g))
    total_h = manual + tracked / 3600
    evs = events_of(g)
    st = latest_real(evs)
    spend_total = sum(s['amount'] for s in g['spend'])
    last_sess = max([(s['end'] or s['start']) for s in ss], default=None)
    last_ev = max([e['at'] for e in evs if e['prec'] != 'unknown'], default=None)
    last = max([x for x in (last_sess, last_ev) if x], default=None)
    per_game[g['id']] = dict(title=g['title'], total_h=total_h, tracked=tracked, manual=manual,
        sessions=len(ss), state=st['type'] if st else None, spend=spend_total,
        cph=(spend_total / total_h if total_h > 0 else None),
        last=local(last).strftime('%Y-%m-%d %H:%M') if last else None,
        manual_years=[(p['manual'], manual_anchor_year(g, p)) for p in live_pts(g) if p['manual'] is not None])

def fmt_h(h):
    m = round(h * 60)
    if m <= 0: return '0h'
    return f"{m // 60}h {m % 60}m" if m % 60 else f"{m // 60}h"

# todas las sesiones asignadas vivas de juegos de la biblioteca
ALL = [dict(s, gid=g['id'], title=g['title']) for g in LIB for s in sessions_of(g)]
CLOSED = [s for s in ALL if s['end'] is not None]

def year_hours(year):
    res = {}
    for g in LIB:
        tr = sum(s['dur'] or 0 for s in sessions_of(g) if local(s['start']).year == year)
        man = sum(m for m, y in per_game[g['id']]['manual_years'] if y == year)
        res[g['id']] = tr / 3600 + man
    return res

def hero(year):
    if year == 'all':
        hb = {gid: v['total_h'] for gid, v in per_game.items()}
        tg = len(LIB)
        measured = sum(s['dur'] for s in CLOSED) / 3600
    else:
        hb = year_hours(year)
        tg = sum(1 for h in hb.values() if h > 0)
        measured = sum(s['dur'] for s in CLOSED if local(s['start']).year == year) / 3600
    th = sum(hb.values())
    sp = sum(s['amount'] for g in G.values() if g['kind'] != 'deleted' for s in g['spend']
             if year == 'all' or local(s['at']).year == year)
    fin = sum(1 for g in G.values() if g['kind'] != 'deleted' for e in events_of(g)
              if e['type'] == 'completed' and e['prec'] != 'unknown' and (year == 'all' or local(e['at']).year == year))
    leader = None
    for g in LIB:
        h = hb[g['id']]
        if h <= 0: continue
        if leader is None or h > leader[1] or (h == leader[1] and g['title'] < leader[2]):
            leader = (g['id'], h, g['title'])
    undated = sum(m for v in per_game.values() for m, y in v['manual_years'] if y is None)
    top = sorted([(gid, h) for gid, h in hb.items() if h > 0], key=lambda x: -x[1])
    return dict(totalHours=th, totalHoursFmt=fmt_h(th), measured=measured, measuredFmt=fmt_h(measured),
        logged=max(0, th - measured), loggedFmt=fmt_h(max(0, th - measured)), totalGames=tg,
        finished=fin, spent=round(sp, 2), cph=(round(sp / th, 4) if th > 0 else None),
        leader=leader[0] if leader else None, leaderH=round(leader[1], 4) if leader else None,
        share=round(leader[1] / th, 4) if leader and th > 0 else None,
        mpShare=(round(top[0][1]/sum(h for _,h in top),4) if top else None), undated=undated, top6=[(gid, round(h, 4), fmt_h(h)) for gid, h in top[:6]], played=len(top))

for y in ('all', 2024, 2025, 2026):
    out[f'hero_{y}'] = hero(y)

def lengths(year):
    ds = [s['dur'] for s in CLOSED if year == 'all' or local(s['start']).year == year]
    lim = [1800, 3600, 7200, 14400]
    counts = [0] * 5
    for x in ds:
        i = next((k for k, l in enumerate(lim) if x < l), 4); counts[i] += 1
    sd = sorted(ds)
    med = statistics.median(sd) if sd else 0
    return dict(counts=counts, total=len(ds), median=med, medianFmt=fmt_h(med / 3600),
                longest=sd[-1] if sd else 0, longestFmt=fmt_h((sd[-1] if sd else 0) / 3600),
                underHour=sum(1 for x in ds if x < 3600),
                underHourPct=round(sum(1 for x in ds if x < 3600) / len(ds) * 100) if ds else 0)
for y in ('all', 2024, 2025, 2026):
    out[f'len_{y}'] = lengths(y)

# días medidos (todas las asignadas vivas, también abiertas; seconds solo cerradas)
days = {}
for s in ALL:
    dk = local(s['start']).date()
    d0 = days.setdefault(dk, dict(opened=0, closed=0, seconds=0))
    d0['opened'] += 1
    if s['end'] is not None:
        d0['closed'] += 1; d0['seconds'] += s['dur']
def months(year):
    m = {}
    for dk, v in days.items():
        if v['closed'] == 0 or dk.year != year: continue
        m[dk.month] = m.get(dk.month, 0) + v['seconds']
    return {k: (m.get(k, 0), fmt_h(m.get(k, 0) / 3600)) for k in range(1, 13)}
def weekdays(year):
    w = [0] * 7
    for dk, v in days.items():
        if v['closed'] == 0 or (year != 'all' and dk.year != year): continue
        w[dk.weekday()] += v['seconds']
    return w
for y in (2024, 2025, 2026):
    mm = months(y); out[f'months_{y}'] = mm
    out[f'months_{y}_total'] = (sum(v[0] for v in mm.values()), fmt_h(sum(v[0] for v in mm.values()) / 3600))
for y in ('all', 2024, 2025, 2026):
    w = weekdays(y); out[f'wd_{y}'] = w; out[f'wd_{y}_peak'] = ['Mon','Tue','Wed','Thu','Fri','Sat','Sun'][w.index(max(w))]
# récords (recordsFor): días ordenados de más reciente a más antiguo, gana el primero
def records(year):
    items = sorted(((dk, v) for dk, v in days.items() if v['closed'] > 0 and (year == 'all' or dk.year == year)), key=lambda x: x[0], reverse=True)
    bd = None
    for dk, v in items:
        if bd is None or v['seconds'] > bd[1]: bd = (str(dk), v['seconds'])
    bm = {}
    order = []
    for dk, v in items:
        k = (dk.year, dk.month)
        if k not in bm: order.append(k)
        bm[k] = bm.get(k, 0) + v['seconds']
    best = None
    for k in order:
        if best is None or bm[k] > best[1]: best = (k, bm[k])
    return dict(biggestDay=bd, busiestMonth=best)
for y in ('all', 2024, 2025, 2026):
    out[f'rec_{y}'] = records(y)
# rachas
keys = sorted(dk for dk, v in days.items() if v['opened'] > 0)
best = run = 0; prev = None
for dk in keys:
    run = run + 1 if prev and (dk - prev).days == 1 else 1
    best = max(best, run); prev = dk
today = local(NOW).date()
cur = 0; c = today if today in keys else today - timedelta(days=1)
while c in keys: cur += 1; c -= timedelta(days=1)
out['streak'] = dict(longest=best, current=cur)
# resumen de Sessions sin filtro
closed_secs = sum(s['dur'] for s in CLOSED)
meas = [s['dur'] for s in CLOSED]
out['sessions_summary'] = dict(seconds=closed_secs, secondsFmt=fmt_h(closed_secs / 3600), sessions=len(ALL),
    games=len({s['gid'] for s in ALL}), avgSec=round(sum(meas) / len(meas), 4), medianSec=statistics.median(sorted(meas)))
# estados
cnt = {}
for v in per_game.values(): cnt[v['state']] = cnt.get(v['state'], 0) + 1
out['states_all'] = cnt
def year_changes(year):
    c = {}
    for g in G.values():
        if g['kind'] == 'deleted': continue
        for e in events_of(g):
            if local(e['at']).year == year: c[e['type']] = c.get(e['type'], 0) + 1
    return c
for y in (2024, 2025, 2026, 2030): out[f'changes_{y}'] = year_changes(y)
# gasto por año
for y in (2024, 2025, 2026):
    out[f'spend_{y}'] = round(sum(s['amount'] for g in G.values() if g['kind'] != 'deleted' for s in g['spend'] if local(s['at']).year == y), 2)
# ritmo: segundos que arrancaron en los últimos 90 días (ventana en ms)
ws = NOW - timedelta(days=90)
out['pace_recent'] = sum(s['dur'] or 0 for s in ALL if s['start'] >= ws)
out['pace_window_start_local'] = str(local(ws))

out['per_game'] = {gid: dict(v, total_h=round(v['total_h'], 6), fmt=fmt_h(v['total_h']),
                       cph=(round(v['cph'], 6) if v['cph'] is not None else None)) for gid, v in per_game.items()}
# filas de sesiones no-G01, para la tabla B
rows = []
for g in list(G.values()):
    for p in g['pts']:
        for s in PT[p]['sessions']:
            if g['id'] == 'G01': continue
            rows.append((g['id'], p, s['ls'] + ' ' + offs(s['start']), (s['le'] + ' ' + offs(s['end'])) if s['end'] else 'abierta', s['dur'], s['device'], s['by']))
out['session_rows'] = rows
print(json.dumps(out, indent=1, default=str, ensure_ascii=False))
