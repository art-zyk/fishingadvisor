'use strict';

/* ======================= Настройки ======================= */
const CFG = {
  radiusM: 2000,       // радиус анализа вокруг выбранной точки, м
  gridN: 40,           // количество ячеек по большей стороне области
  defaultMaxDepth: 4,  // макс. глубина для модели, если ничего не известно, м
  overpass: [
    'https://overpass-api.de/api/interpreter',
    'https://overpass.kumi.systems/api/interpreter'
  ]
};
const HPA_TO_MM = 0.750062;
const R_EARTH = 6371000;
const HOUR = 3600000;

const PERIOD = { dawn: 'утренняя зорька', day: 'день', dusk: 'вечерняя зорька', night: 'ночь' };
const PERIOD_IDX = { dawn: 0, day: 1, dusk: 2, night: 3 };
const SRC = {
  user: 'ваши данные CSV',
  osm: 'отметки глубин OSM',
  gebco: 'батиметрия GEBCO',
  model: 'модель по удалённости от берега'
};

/* ======================= Виды рыб центральной России =======================
 t        — температура воды, °C: [минимум, начало оптимума, конец оптимума, максимум]
 dw, dc   — предпочитаемые глубины, м: в тёплой (от 8 °C) и в холодной воде
 tw       — множитель глубины в сумерки и ночью (меньше 1 — рыба выходит на мелководье)
 shoreOpt — оптимальное расстояние от берега, м
 shore, drop, veg, inflow, wind — тяга (0..1) к берегу, бровкам и свалам,
            зарослям, устьям притоков, прибойному (ветровому) берегу
 press    — чувствительность к перепадам давления (0..1)
 falling  — активизируется при падении давления
 overcast — предпочитает пасмурную погоду
 act      — активность: [утренняя зорька, день, вечерняя зорька, ночь]
*/
const SPECIES = [
  { id: 'bream', name: 'Лещ', t: [6, 16, 22, 27], dw: [3, 8], dc: [6, 15], tw: 0.6, shoreOpt: 50, shore: 0.2, drop: 0.7, veg: 0.2, inflow: 0.3, press: 0.9, falling: false, overcast: false, wind: 0.7, act: [1, 0.5, 0.9, 0.8],
    tips: 'Фидер с прикормкой, донка. Мотыль, опарыш, червь, кукуруза, перловка. Русловые бровки и ямы; ночью выходит на прикормленные отмели.' },
  { id: 'carp', name: 'Карп', t: [12, 20, 26, 30], dw: [1.5, 4], dc: [3, 6], tw: 0.7, shoreOpt: 25, shore: 0.4, drop: 0.4, veg: 0.6, inflow: 0.3, press: 0.7, falling: false, overcast: false, wind: 0.8, act: [1, 0.6, 0.9, 0.9],
    tips: 'Карповые монтажи, флэт-фидер. Бойлы, пеллетс, кукуруза, горох. Границы растительности, ветровой берег, илистые участки.' },
  { id: 'sazan', name: 'Сазан', t: [12, 18, 25, 29], dw: [2, 6], dc: [4, 9], tw: 0.6, shoreOpt: 40, shore: 0.3, drop: 0.7, veg: 0.4, inflow: 0.5, press: 0.7, falling: false, overcast: false, wind: 0.7, act: [1, 0.5, 0.9, 0.8],
    tips: 'Донные снасти, фидер. Кукуруза, горох, жмых, бойлы, червь. Русловые бровки, коряжник, участки со слабым течением.' },
  { id: 'crucian', name: 'Карась', t: [10, 18, 25, 30], dw: [0.5, 2.5], dc: [1.5, 4], tw: 1, shoreOpt: 8, shore: 0.9, drop: 0.1, veg: 1, inflow: 0.1, press: 0.6, falling: false, overcast: false, wind: 0.3, act: [1, 0.7, 0.9, 0.3],
    tips: 'Поплавочная удочка, лёгкий фидер. Червь, опарыш, манка, хлеб, тесто. Окна в траве, тростник, мелководье с илом.' },
  { id: 'roach', name: 'Плотва', t: [4, 14, 20, 26], dw: [1, 4], dc: [3, 8], tw: 0.8, shoreOpt: 15, shore: 0.6, drop: 0.4, veg: 0.7, inflow: 0.5, press: 0.6, falling: false, overcast: false, wind: 0.5, act: [1, 0.8, 0.9, 0.2],
    tips: 'Поплавок, фидер. Мотыль, опарыш, тесто, перловка, пшеница. Границы травы, свалы у берега; зимой — мормышка.' },
  { id: 'pike', name: 'Щука', t: [2, 12, 20, 26], dw: [1.5, 5], dc: [3, 8], tw: 0.7, shoreOpt: 15, shore: 0.6, drop: 0.5, veg: 0.9, inflow: 0.4, press: 0.6, falling: true, overcast: true, wind: 0.3, act: [1, 0.7, 0.9, 0.2],
    tips: 'Воблеры, колебалки, вертушки, джиг; живец на жерлицы. Кромка травы, коряжник, входы в заливы.' },
  { id: 'zander', name: 'Судак', t: [4, 14, 20, 26], dw: [4, 10], dc: [6, 14], tw: 0.5, shoreOpt: 60, shore: 0.2, drop: 1, veg: 0.1, inflow: 0.3, press: 0.8, falling: false, overcast: true, wind: 0.4, act: [0.9, 0.5, 1, 0.9],
    tips: 'Джиг и поролон на свалах, отводной поводок, живец (тюлька, уклейка). Ночью и в сумерках выходит на мелководье.' },
  { id: 'perch', name: 'Окунь', t: [4, 15, 22, 28], dw: [1, 6], dc: [4, 10], tw: 0.8, shoreOpt: 20, shore: 0.4, drop: 0.8, veg: 0.5, inflow: 0.5, press: 0.7, falling: false, overcast: false, wind: 0.5, act: [0.9, 1, 0.8, 0.1],
    tips: 'Микроджиг, вертушки, отводной; зимой — мормышка и балансир. Бровки, скопления малька, «котлы».' },
  { id: 'ide', name: 'Язь', t: [6, 14, 22, 26], dw: [1.5, 5], dc: [3, 8], tw: 0.7, shoreOpt: 20, shore: 0.5, drop: 0.6, veg: 0.5, inflow: 0.7, press: 0.6, falling: false, overcast: true, wind: 0.5, act: [1, 0.6, 1, 0.5],
    tips: 'Поплавок, фидер, лёгкий спиннинг. Червь, горох, кузнечик, мелкие воблеры. Устья ручьёв, нависающие кусты, ямы.' },
  { id: 'tench', name: 'Линь', t: [12, 18, 25, 29], dw: [0.8, 3], dc: [2, 5], tw: 0.9, shoreOpt: 10, shore: 0.8, drop: 0.2, veg: 1, inflow: 0.1, press: 0.7, falling: false, overcast: true, wind: 0.3, act: [1, 0.5, 0.9, 0.4],
    tips: 'Поплавок с насадкой на дне. Червь, опарыш, перловка. Заросшие тихие участки, окна в кувшинках, раннее утро.' },
  { id: 'chub', name: 'Голавль', t: [6, 14, 22, 26], dw: [0.5, 3], dc: [2, 6], tw: 1, shoreOpt: 10, shore: 0.7, drop: 0.5, veg: 0.4, inflow: 0.9, press: 0.5, falling: false, overcast: false, wind: 0.4, act: [1, 0.8, 0.9, 0.4],
    tips: 'Лёгкий спиннинг (мелкие воблеры, вертушки), поплавок в проводку. Перекаты, нависающие деревья, струи.' },
  { id: 'asp', name: 'Жерех', t: [10, 16, 22, 27], dw: [0.5, 4], dc: [2, 6], tw: 1, shoreOpt: 30, shore: 0.3, drop: 0.5, veg: 0.1, inflow: 0.9, press: 0.6, falling: false, overcast: false, wind: 0.6, act: [1, 0.8, 0.9, 0.05],
    tips: 'Кастмастеры, девоны, поверхностные воблеры, дальний заброс. Котлы на перекатах, участки ниже плотин, слияния струй.' },
  { id: 'catfish', name: 'Сом', t: [16, 22, 27, 30], dw: [4, 12], dc: [8, 20], tw: 0.4, shoreOpt: 40, shore: 0.3, drop: 1, veg: 0.2, inflow: 0.3, press: 0.8, falling: true, overcast: true, wind: 0.2, act: [0.6, 0.2, 0.9, 1],
    tips: 'Донки и квок. Выползки, живец, лягушка, печень. Глубокие ямы, коряжник; ночью выходит на мелководье.' },
  { id: 'burbot', name: 'Налим', t: [0, 1, 8, 15], dw: [5, 15], dc: [3, 10], tw: 0.6, shoreOpt: 40, shore: 0.2, drop: 0.8, veg: 0, inflow: 0.5, press: 0.5, falling: true, overcast: true, wind: 0.2, act: [0.6, 0.2, 0.8, 1],
    tips: 'Донки и жерлицы ночью в холодной воде. Ёрш, кусочки рыбы, пучок червей. Каменистое и песчаное дно, ямы.' },
  { id: 'silverbream', name: 'Густера', t: [6, 15, 22, 27], dw: [2, 6], dc: [4, 10], tw: 0.6, shoreOpt: 30, shore: 0.3, drop: 0.6, veg: 0.3, inflow: 0.3, press: 0.8, falling: false, overcast: false, wind: 0.6, act: [1, 0.6, 0.9, 0.6],
    tips: 'Фидер, поплавок. Мотыль, опарыш, червь. Свалы и бровки рядом с лещовыми местами.' },
  { id: 'rudd', name: 'Краснопёрка', t: [10, 17, 24, 28], dw: [0.5, 2.5], dc: [1.5, 4], tw: 1, shoreOpt: 8, shore: 0.9, drop: 0.1, veg: 1, inflow: 0.1, press: 0.5, falling: false, overcast: false, wind: 0.3, act: [0.8, 1, 0.8, 0.1],
    tips: 'Поплавок у поверхности. Опарыш, хлеб, тесто, ручейник. Тростник, кувшинки, тёплые мелководья.' }
];

/* ======================= Утилиты ======================= */
const $ = id => document.getElementById(id);
const sleep = ms => new Promise(r => setTimeout(r, ms));
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const toRad = d => d * Math.PI / 180;
const toDeg = r => r * 180 / Math.PI;
const f1 = x => Number(x).toLocaleString('ru-RU', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const pct = x => Math.round(x * 100) + '%';
const signed = x => (x >= 0 ? '+' : '') + f1(x);
const esc = s => String(s).replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));

function compass(deg) {
  const n = ['С', 'СВ', 'В', 'ЮВ', 'Ю', 'ЮЗ', 'З', 'СЗ'];
  return n[Math.floor(((((deg % 360) + 360) % 360) + 22.5) / 45) % 8];
}
function windName(deg) {
  const n = ['северный', 'северо-восточный', 'восточный', 'юго-восточный', 'южный', 'юго-западный', 'западный', 'северо-западный'];
  return n[Math.floor(((((deg % 360) + 360) % 360) + 22.5) / 45) % 8];
}
function moonName(ph) {
  if (ph < 0.03 || ph > 0.97) return 'новолуние';
  if (ph < 0.22) return 'растущий серп';
  if (ph < 0.28) return 'первая четверть';
  if (ph < 0.47) return 'растущая луна';
  if (ph < 0.53) return 'полнолуние';
  if (ph < 0.72) return 'убывающая луна';
  if (ph < 0.78) return 'последняя четверть';
  return 'убывающий серп';
}
function fmtTime(epoch, off, withDate) {
  const d = new Date(epoch + off * 1000);
  const hh = String(d.getUTCHours()).padStart(2, '0');
  const mm = String(d.getUTCMinutes()).padStart(2, '0');
  if (!withDate) return `${hh}:${mm}`;
  const dd = String(d.getUTCDate()).padStart(2, '0');
  const mo = String(d.getUTCMonth() + 1).padStart(2, '0');
  return `${dd}.${mo} ${hh}:${mm}`;
}
const localDate = (epoch, off) => new Date(epoch + off * 1000).toISOString().slice(0, 10);

function parseNum(s) {
  const v = parseFloat(String(s || '').replace(',', '.').trim());
  return Number.isFinite(v) ? v : null;
}
function parseDepthValue(raw) {
  if (!raw) return null;
  const m = String(raw).match(/\d+([.,]\d+)?/);
  if (!m) return null;
  const v = parseFloat(m[0].replace(',', '.'));
  return v > 0 ? v : null;
}
function heatColor(v) {
  return `hsl(${Math.round((1 - v) * 240)}, 100%, 50%)`;
}

/* ======================= Геометрия ======================= */
const NP = { x: 0, y: 0 }; // ближайшая точка последнего вызова segDist

function toLocal(lat, lon, o) {
  return [toRad(lon - o.lon) * R_EARTH * Math.cos(toRad(o.lat)), toRad(lat - o.lat) * R_EARTH];
}
function segDist(px, py, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay, len2 = dx * dx + dy * dy;
  const t = len2 === 0 ? 0 : clamp(((px - ax) * dx + (py - ay) * dy) / len2, 0, 1);
  NP.x = ax + t * dx;
  NP.y = ay + t * dy;
  return Math.hypot(px - NP.x, py - NP.y);
}
function bearing(x, y) {
  return (toDeg(Math.atan2(x, y)) + 360) % 360;
}

/* ======================= Сеть ======================= */
async function fetchJson(url, opts = {}, timeoutMs = 60000) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const r = await fetch(url, { ...opts, signal: ctrl.signal });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    return await r.json();
  } catch (e) {
    if (e.name === 'AbortError') throw new Error('превышено время ожидания');
    throw e;
  } finally {
    clearTimeout(timer);
  }
}

async function overpass(query) {
  let last = null;
  for (const url of CFG.overpass) {
    try {
      return await fetchJson(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: 'data=' + encodeURIComponent(query)
      }, 90000);
    } catch (e) {
      last = e;
    }
  }
  throw last || new Error('Overpass API недоступен');
}

/* ======================= Водоём из OpenStreetMap ======================= */
function readGeom(g) {
  return (g || []).filter(p => p && p.lat != null && p.lon != null).map(p => ({ lat: p.lat, lon: p.lon }));
}

function makeWater(tags, outlines, id) {
  let count = 0;
  for (const l of outlines) count += l.length - 1;
  const segs = new Float64Array(count * 4);
  let k = 0;
  const b = { minLat: Infinity, minLon: Infinity, maxLat: -Infinity, maxLon: -Infinity };
  for (const l of outlines) {
    for (let i = 0; i < l.length; i++) {
      const p = l[i];
      if (p.lat < b.minLat) b.minLat = p.lat;
      if (p.lat > b.maxLat) b.maxLat = p.lat;
      if (p.lon < b.minLon) b.minLon = p.lon;
      if (p.lon > b.maxLon) b.maxLon = p.lon;
      if (i > 0) {
        segs[k++] = l[i - 1].lat; segs[k++] = l[i - 1].lon;
        segs[k++] = p.lat; segs[k++] = p.lon;
      }
    }
  }
  return {
    id,
    name: tags.name || 'Безымянный водоём',
    isRiver: ['river', 'canal', 'stream', 'oxbow'].includes(tags.water) || tags.waterway === 'riverbank',
    depthHint: parseDepthValue(tags.max_depth || tags.maxdepth || tags.depth),
    outlines,
    segs,
    bounds: b
  };
}

/** Правило чётности по всем сегментам: учитывает острова и составные контуры. */
function waterContains(w, lat, lon) {
  const b = w.bounds;
  if (lat < b.minLat || lat > b.maxLat || lon < b.minLon || lon > b.maxLon) return false;
  const s = w.segs;
  let inside = false;
  for (let i = 0; i < s.length; i += 4) {
    const aLat = s[i], aLon = s[i + 1], bLat = s[i + 2], bLon = s[i + 3];
    if ((aLat > lat) !== (bLat > lat)) {
      const x = aLon + (lat - aLat) * (bLon - aLon) / (bLat - aLat);
      if (lon < x) inside = !inside;
    }
  }
  return inside;
}

function localSegs(w, o, limit) {
  const out = [];
  const s = w.segs;
  for (let i = 0; i < s.length; i += 4) {
    const a = toLocal(s[i], s[i + 1], o);
    const b = toLocal(s[i + 2], s[i + 3], o);
    if (segDist(0, 0, a[0], a[1], b[0], b[1]) <= limit) out.push(a[0], a[1], b[0], b[1]);
  }
  return out;
}

function parseWater(json) {
  const out = [];
  for (const el of json.elements || []) {
    const lines = [];
    if (el.type === 'way') {
      lines.push(readGeom(el.geometry));
    } else if (el.type === 'relation') {
      for (const m of el.members || []) {
        if (m.type !== 'way') continue;
        if (!['outer', 'inner', ''].includes(m.role || '')) continue;
        lines.push(readGeom(m.geometry));
      }
    }
    const valid = lines.filter(l => l.length >= 2);
    if (valid.length) out.push(makeWater(el.tags || {}, valid, `${el.type}/${el.id}`));
  }
  return out;
}

async function findWaterBody(p) {
  const lat = p.lat.toFixed(6), lon = p.lon.toFixed(6);
  const q = `[out:json][timeout:60];
is_in(${lat},${lon})->.a;
(
  way(pivot.a)["natural"="water"];
  relation(pivot.a)["natural"="water"];
  way(pivot.a)["landuse"="reservoir"];
  relation(pivot.a)["landuse"="reservoir"];
  way(pivot.a)["waterway"="riverbank"];
  relation(pivot.a)["waterway"="riverbank"];
  way(around:300,${lat},${lon})["natural"="water"];
  relation(around:300,${lat},${lon})["natural"="water"];
  way(around:300,${lat},${lon})["landuse"="reservoir"];
);
out tags geom;`;
  const json = await overpass(q);
  const cands = parseWater(json).filter(w => waterContains(w, p.lat, p.lon));
  if (!cands.length) return null;
  const area = w => (w.bounds.maxLat - w.bounds.minLat) * (w.bounds.maxLon - w.bounds.minLon);
  cands.sort((a, b) => area(a) - area(b)); // самый конкретный объект (залив внутри водохранилища и т. п.)
  return cands[0];
}

/* ======================= Заросли, притоки, отметки глубин ======================= */
async function loadContext(b) {
  const bb = [b.minLat, b.minLon, b.maxLat, b.maxLon].map(v => v.toFixed(6)).join(',');
  const q = `[out:json][timeout:60];
(
  way["natural"="wetland"](${bb});
  way["wetland"](${bb});
  way["waterway"~"^(river|stream|canal|ditch|drain)$"](${bb});
  node["depth"](${bb});
  node["seamark:sounding"](${bb});
);
out tags geom;`;
  return overpass(q);
}

function processContext(json, water, origin) {
  const ctx = { vegSegs: [], vegLines: [], inflows: [], depthNodes: [] };
  if (!json) return ctx;
  const shore = water ? localSegs(water, origin, CFG.radiusM * 3) : [];

  const nearWater = p => {
    if (!water) return false;
    if (waterContains(water, p.lat, p.lon)) return true;
    const [x, y] = toLocal(p.lat, p.lon, origin);
    for (let i = 0; i < shore.length; i += 4) {
      if (segDist(x, y, shore[i], shore[i + 1], shore[i + 2], shore[i + 3]) < 40) return true;
    }
    return false;
  };

  for (const el of json.elements || []) {
    const t = el.tags || {};
    if (el.type === 'node') {
      const d = parseDepthValue(t.depth || t['seamark:sounding']);
      if (d != null) ctx.depthNodes.push({ lat: el.lat, lon: el.lon, depth: d });
      continue;
    }
    const g = readGeom(el.geometry);
    if (g.length < 2) continue;

    if (t.natural === 'wetland' || t.wetland) {
      ctx.vegLines.push(g);
      for (let i = 1; i < g.length; i++) {
        const a = toLocal(g[i - 1].lat, g[i - 1].lon, origin);
        const b = toLocal(g[i].lat, g[i].lon, origin);
        ctx.vegSegs.push(a[0], a[1], b[0], b[1]);
      }
    } else if (t.waterway && water) {
      if (t.name && t.name === water.name) continue; // осевая линия самой реки
      const ends = [g[0], g[g.length - 1]];
      const near = ends.map(nearWater);
      for (let i = 0; i < 2; i++) {
        if (near[i] && !near[1 - i]) {
          const [x, y] = toLocal(ends[i].lat, ends[i].lon, origin);
          if (ctx.inflows.every(f => Math.hypot(f.x - x, f.y - y) > 50)) {
            ctx.inflows.push({ lat: ends[i].lat, lon: ends[i].lon, x, y, name: t.name || '' });
          }
        }
      }
    }
  }
  return ctx;
}

/* ======================= Погода (Open-Meteo) ======================= */
function fill(arr) {
  const out = (arr || []).slice();
  let last = null;
  for (let i = 0; i < out.length; i++) {
    if (out[i] == null) out[i] = last; else last = out[i];
  }
  const first = out.find(v => v != null) ?? 0;
  for (let i = 0; i < out.length; i++) {
    if (out[i] == null) out[i] = first; else break;
  }
  return out;
}

async function loadWeather(p) {
  const url = 'https://api.open-meteo.com/v1/forecast' +
    `?latitude=${p.lat.toFixed(4)}&longitude=${p.lon.toFixed(4)}&timezone=auto` +
    '&hourly=temperature_2m,surface_pressure,cloud_cover,wind_speed_10m,wind_direction_10m,wind_gusts_10m,precipitation' +
    '&daily=sunrise,sunset,temperature_2m_max,temperature_2m_min' +
    '&past_days=40&forecast_days=3&wind_speed_unit=ms';
  const j = await fetchJson(url);
  const off = j.utc_offset_seconds || 0;
  const ep = s => Date.parse(s + 'Z') - off * 1000;
  const H = j.hourly, D = j.daily;
  const T = fill(H.temperature_2m), P = fill(H.surface_pressure), C = fill(H.cloud_cover);
  const W = fill(H.wind_speed_10m), WD = fill(H.wind_direction_10m), G = fill(H.wind_gusts_10m), PR = fill(H.precipitation);
  const hourly = H.time.map((s, i) => ({
    t: ep(s), temp: T[i], pres: P[i], cloud: C[i], wind: W[i], dir: WD[i], gust: G[i] ?? 0, prec: PR[i] ?? 0
  }));
  const daily = D.time.map((s, i) => ({
    date: s,
    tMax: D.temperature_2m_max[i],
    tMin: D.temperature_2m_min[i],
    sunrise: D.sunrise[i] ? ep(D.sunrise[i]) : null,
    sunset: D.sunset[i] ? ep(D.sunset[i]) : null
  }));
  return { off, hourly, daily };
}

/* ======================= Батиметрия GEBCO (OpenTopoData) ======================= */
async function gebco(points, onProgress) {
  const out = [];
  const total = Math.ceil(points.length / 100);
  for (let i = 0; i < points.length; i += 100) {
    if (i > 0) await sleep(1100); // лимит публичного API — 1 запрос в секунду
    if (onProgress) onProgress(i / 100 + 1, total);
    const loc = points.slice(i, i + 100).map(p => `${p.lat.toFixed(6)},${p.lon.toFixed(6)}`).join('|');
    const j = await fetchJson(`https://api.opentopodata.org/v1/gebco2020?locations=${loc}`);
    for (const r of j.results) out.push(r.elevation == null ? null : r.elevation);
  }
  return out;
}

/* ======================= Глубины из CSV ======================= */
function parseCsv(text) {
  const out = [];
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const parts = /[;\t]/.test(line)
      ? line.split(/[;\t]/).map(s => s.trim().replace(',', '.'))
      : line.split(',').map(s => s.trim());
    if (parts.length < 3) continue;
    const lat = parseFloat(parts[0]), lon = parseFloat(parts[1]), depth = parseFloat(parts[2]);
    if (![lat, lon, depth].every(Number.isFinite)) continue;
    if (Math.abs(lat) > 90 || Math.abs(lon) > 180) continue;
    out.push({ lat, lon, depth: Math.abs(depth) });
  }
  return out;
}

function idw(x, y, pts, radius) {
  const near = [];
  for (const p of pts) {
    const d = Math.hypot(p.x - x, p.y - y);
    if (d <= radius) near.push([d, p]);
  }
  if (!near.length) return null;
  near.sort((a, b) => a[0] - b[0]);
  let ws = 0, vs = 0;
  for (const [d, p] of near.slice(0, 8)) {
    const w = 1 / Math.max(d, 1) ** 2;
    ws += w;
    vs += w * p.d;
  }
  return { d: vs / ws, src: near[0][1].src };
}

/* ======================= Сетка акватории ======================= */
function areaBounds(center, water) {
  const dLat = toDeg(CFG.radiusM / R_EARTH);
  const dLon = dLat / Math.cos(toRad(center.lat));
  const b = { minLat: center.lat - dLat, maxLat: center.lat + dLat, minLon: center.lon - dLon, maxLon: center.lon + dLon };
  if (water) {
    b.minLat = Math.max(b.minLat, water.bounds.minLat);
    b.maxLat = Math.min(b.maxLat, water.bounds.maxLat);
    b.minLon = Math.max(b.minLon, water.bounds.minLon);
    b.maxLon = Math.min(b.maxLon, water.bounds.maxLon);
  }
  return b;
}

async function buildGrid(center, water, b, ctx, userPts, maxDepthUser, progress) {
  const notes = [];
  const hM = toRad(b.maxLat - b.minLat) * R_EARTH;
  const wM = toRad(b.maxLon - b.minLon) * R_EARTH * Math.cos(toRad(center.lat));
  const cellM = Math.max(Math.max(hM, wM) / CFG.gridN, 8);
  const rows = Math.max(1, Math.ceil(hM / cellM));
  const cols = Math.max(1, Math.ceil(wM / cellM));
  const stepLat = (b.maxLat - b.minLat) / rows;
  const stepLon = (b.maxLon - b.minLon) / cols;

  const pts = userPts.map(p => ({ ...p, src: 'user' }))
    .concat(ctx.depthNodes.map(p => ({ ...p, src: 'osm' })))
    .map(p => {
      const [x, y] = toLocal(p.lat, p.lon, center);
      return { x, y, d: p.depth, src: p.src };
    });
  const idwR = Math.max(200, cellM * 2.5);
  const mode = water ? 'osm' : (pts.length ? 'points' : 'gebco');

  const all = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const lat = b.minLat + (r + 0.5) * stepLat;
      const lon = b.minLon + (c + 0.5) * stepLon;
      const [x, y] = toLocal(lat, lon, center);
      const known = pts.length ? idw(x, y, pts, idwR) : null;
      const isWater = mode === 'osm' ? waterContains(water, lat, lon) : mode === 'points' ? known != null : true;
      all.push({ r, c, lat, lon, x, y, known, isWater, gebco: null });
    }
  }

  if (mode === 'gebco') {
    progress('Загрузка батиметрии GEBCO…');
    const vals = await gebco(all, (i, n) => progress(`GEBCO: запрос ${i} из ${n}`));
    all.forEach((n, i) => {
      n.gebco = vals[i];
      n.isWater = vals[i] != null && vals[i] < 0;
    });
  } else if (mode === 'osm') {
    const need = all.filter(n => n.isWater && !n.known);
    if (need.length) {
      progress('Проверка батиметрии GEBCO…');
      let probe = null;
      try {
        probe = (await gebco([center]))[0];
      } catch (e) {
        probe = null;
      }
      if (probe != null && probe < -1) {
        try {
          await sleep(1100);
          const vals = await gebco(need, (i, n) => progress(`GEBCO: запрос ${i} из ${n}`));
          need.forEach((n, i) => { n.gebco = vals[i]; });
        } catch (e) {
          notes.push('GEBCO недоступен — использована модель глубин.');
        }
      } else {
        notes.push('В GEBCO нет глубин для этого водоёма (для озёр и рек центральной России это обычная ситуация) — использована модель глубин.');
      }
    }
  }

  const wet = all.filter(n => n.isWater);
  if (!wet.length) {
    throw new Error('Не удалось определить акваторию. Выберите точку внутри водоёма, который отмечен на карте OSM, или загрузите CSV с глубинами.');
  }

  // Расстояние до берега и направление на ближайший берег
  if (mode === 'osm') {
    const limit = CFG.radiusM * 3;
    const segs = localSegs(water, center, limit);
    for (const n of wet) {
      let best = limit, bx = 0, by = 0;
      for (let i = 0; i < segs.length; i += 4) {
        const d = segDist(n.x, n.y, segs[i], segs[i + 1], segs[i + 2], segs[i + 3]);
        if (d < best) { best = d; bx = NP.x; by = NP.y; }
      }
      n.shore = best;
      n.shoreBearing = best < limit ? bearing(bx - n.x, by - n.y) : null;
    }
  } else {
    const dry = all.filter(n => !n.isWater);
    for (const n of wet) {
      if (!dry.length) { n.shore = CFG.radiusM; n.shoreBearing = null; continue; }
      let best = Infinity, bn = null;
      for (const d of dry) {
        const dd = Math.hypot(d.x - n.x, d.y - n.y);
        if (dd < best) { best = dd; bn = d; }
      }
      n.shore = Math.max(0, best - cellM / 2);
      n.shoreBearing = bearing(bn.x - n.x, bn.y - n.y);
    }
  }

  // Итоговая глубина
  const knownDepths = wet
    .map(n => n.known ? n.known.d : (n.gebco != null && n.gebco < 0 ? -n.gebco : null))
    .filter(v => v != null);
  const maxDepth = maxDepthUser
    || (water && water.depthHint)
    || (knownDepths.length ? Math.max(...knownDepths) : null)
    || CFG.defaultMaxDepth;
  const maxShore = Math.max(1, ...wet.map(n => n.shore));
  const norm = 1 - Math.exp(-3);
  for (const n of wet) {
    if (n.known) {
      n.depth = n.known.d; n.src = n.known.src;
    } else if (n.gebco != null && n.gebco < 0) {
      n.depth = -n.gebco; n.src = 'gebco';
    } else {
      n.depth = 0.3 + (maxDepth - 0.3) * (1 - Math.exp(-3 * n.shore / maxShore)) / norm;
      n.src = 'model';
    }
  }

  // Уклон дна (бровки и свалы)
  const idx = new Map();
  for (const n of wet) idx.set(n.r * cols + n.c, n);
  for (const n of wet) {
    let s = 0;
    for (const [dr, dc] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const r2 = n.r + dr, c2 = n.c + dc;
      if (r2 < 0 || r2 >= rows || c2 < 0 || c2 >= cols) continue;
      const m = idx.get(r2 * cols + c2);
      if (m) s = Math.max(s, Math.abs(n.depth - m.depth) / cellM);
    }
    n.slope = s;
  }

  // Расстояние до зарослей и до устьев притоков
  const vs = ctx.vegSegs;
  const hl = stepLat / 2, ho = stepLon / 2;
  const cells = wet.map(n => {
    let vegDist = Infinity;
    for (let i = 0; i < vs.length; i += 4) {
      const d = segDist(n.x, n.y, vs[i], vs[i + 1], vs[i + 2], vs[i + 3]);
      if (d < vegDist) vegDist = d;
    }
    let inflowDist = Infinity;
    for (const f of ctx.inflows) inflowDist = Math.min(inflowDist, Math.hypot(f.x - n.x, f.y - n.y));
    return {
      key: n.r * cols + n.c, r: n.r, c: n.c, lat: n.lat, lon: n.lon, x: n.x, y: n.y,
      depth: n.depth, src: n.src, shore: n.shore, shoreBearing: n.shoreBearing, slope: n.slope,
      vegDist, inflowDist,
      bounds: [[n.lat - hl, n.lon - ho], [n.lat + hl, n.lon + ho]]
    };
  });

  const counts = {};
  for (const c of cells) counts[c.src] = (counts[c.src] || 0) + 1;
  notes.push('Источники глубин: ' + Object.entries(counts).map(([k, v]) => `${SRC[k]} — ${v} ячеек`).join(', ') + '.');
  if (counts.model) {
    notes.push('В режиме модели глубина плавно растёт от берега к центру, поэтому реальные бровки и ямы не определяются. Для точности загрузите CSV с эхолота.');
    if (!maxDepthUser && !(water && water.depthHint)) {
      notes.push(`Для модели принята макс. глубина ${f1(maxDepth)} м. Укажите реальную глубину и повторите анализ.`);
    }
  }
  if (water && water.isRiver) {
    notes.push('Течение не моделируется: на реке дополнительно ищите границы струи, ямы за перекатами и обратные течения.');
  }
  notes.push(`Размер ячейки сетки ≈ ${Math.round(cellM)} м.`);

  return { cells, cellM, rows, cols, b, stepLat, stepLon, maxDepth, notes };
}

/* ======================= Условия ======================= */
function dayPeriod(t, day, off) {
  if (!day || day.sunrise == null || day.sunset == null) {
    const h = new Date(t + off * 1000).getUTCHours();
    return h >= 7 && h <= 19 ? 'day' : 'night';
  }
  const sr = day.sunrise, ss = day.sunset;
  if (t >= sr - HOUR && t < sr + 2 * HOUR) return 'dawn';
  if (t >= ss - 2 * HOUR && t < ss + HOUR) return 'dusk';
  if (t >= sr + 2 * HOUR && t < ss - 2 * HOUR) return 'day';
  return 'night';
}

/** Фаза Луны 0..1 (0 — новолуние, 0.5 — полнолуние). */
function moonPhase(epoch) {
  const jd = epoch / 86400000 + 2440587.5;
  const x = (jd - 2451550.1) / 29.530588853;
  return ((x % 1) + 1) % 1;
}

/** Вода инерционна: температура «догоняет» среднесуточную температуру воздуха с лагом около недели. */
function estimateWaterTemp(w, date) {
  const days = w.daily.filter(d => d.date <= date && d.tMax != null && d.tMin != null);
  if (!days.length) return { temp: 4, recentAir: 0 };
  const mean = d => (d.tMax + d.tMin) / 2;
  const first = days.slice(0, 7);
  let wt = clamp(first.reduce((s, d) => s + mean(d), 0) / first.length, 0.5, 30);
  for (const d of days) wt = clamp(wt + 0.12 * (mean(d) - wt), 0.5, 32);
  const last = days.slice(-7);
  return { temp: wt, recentAir: last.reduce((s, d) => s + mean(d), 0) / last.length };
}

function buildConditions(w, hourOffset, waterOverride) {
  const target = Math.floor(Date.now() / HOUR) * HOUR + hourOffset * HOUR;
  let idx = 0, best = Infinity;
  for (let i = 0; i < w.hourly.length; i++) {
    const d = Math.abs(w.hourly[i].t - target);
    if (d < best) { best = d; idx = i; }
  }
  const h = w.hourly[idx];
  const p3 = w.hourly[Math.max(0, idx - 3)].pres;
  const p24 = w.hourly[Math.max(0, idx - 24)].pres;
  const date = localDate(h.t, w.off);
  const day = w.daily.find(d => d.date === date);
  const phase = moonPhase(h.t);
  const est = estimateWaterTemp(w, date);
  const waterTemp = waterOverride != null ? waterOverride : est.temp;

  return {
    t: h.t,
    airTemp: h.temp,
    pressure: h.pres,
    trend3h: h.pres - p3,
    trend24h: h.pres - p24,
    cloud: h.cloud,
    windSpeed: h.wind,
    windDir: h.dir,
    gust: h.gust,
    precip: h.prec,
    sunrise: day ? day.sunrise : null,
    sunset: day ? day.sunset : null,
    period: dayPeriod(h.t, day, w.off),
    moonPhase: phase,
    moonIllum: (1 - Math.cos(2 * Math.PI * phase)) / 2,
    waterTemp,
    waterSrc: waterOverride != null ? 'введена вами' : 'оценка по температуре воздуха за 40 дней',
    ice: waterTemp <= 1.5 && est.recentAir < -2
  };
}

/* ======================= Оценка ======================= */
function rangeScore(x, a, b, c, d) {
  if (x >= b && x <= c) return 1;
  if (x <= a || x >= d) return 0.05;
  if (x < b) return 0.05 + 0.95 * (x - a) / (b - a);
  return 0.05 + 0.95 * (d - x) / (d - c);
}

/** Упрощённая стратификация: летом с глубиной холоднее, зимой у дна около 4 °C. */
function waterTempAtDepth(surface, depth) {
  if (surface >= 4) return depth <= 3 ? surface : 4 + (surface - 4) * Math.exp(-(depth - 3) / 5);
  return depth <= 0.5 ? surface : 4 - (4 - surface) * Math.exp(-(depth - 0.5) / 1.5);
}

function activity(sp, c) {
  const r = [];
  const time = sp.act[PERIOD_IDX[c.period]];
  r.push(`Время суток (${PERIOD[c.period]}): ${pct(time)}`);

  const tr = c.trend3h;
  let pressure;
  if (Math.abs(tr) < 1) {
    pressure = 1;
    r.push('Давление стабильное — благоприятно');
  } else if (tr < 0 && sp.falling) {
    pressure = 0.95;
    r.push('Давление падает — хищник часто активизируется перед сменой погоды');
  } else if (tr < 0) {
    pressure = 1 - 0.6 * sp.press * Math.min(1, -tr / 4);
    r.push(`Давление падает — клёв может ослабнуть (${pct(pressure)})`);
  } else {
    pressure = 1 - 0.4 * sp.press * Math.min(1, tr / 4);
    r.push(`Давление растёт — рыба может стать осторожнее (${pct(pressure)})`);
  }
  if (Math.abs(c.trend24h) > 8) {
    pressure *= 1 - 0.3 * sp.press;
    r.push(`Резкий перепад давления за сутки (${signed(c.trend24h * HPA_TO_MM)} мм) — рыба может быть пассивна`);
  }

  let cloud = 1;
  if (c.period === 'day' && !c.ice) {
    if (sp.overcast) {
      if (c.cloud >= 60) r.push('Пасмурно — хорошо для этого вида');
      else { cloud = 0.8; r.push('Ясно — вид предпочитает пасмурную погоду'); }
    } else if (c.cloud > 50) {
      cloud = 0.92;
    }
  }

  let wind = 1, windDir = 1;
  if (c.ice) {
    r.push('Подо льдом ветер и волна почти не влияют на рыбу');
  } else {
    if (c.windSpeed < 1) { wind = 0.85; r.push('Штиль — рыба осторожнее'); }
    else if (c.windSpeed <= 7) r.push(`Ветер ${f1(c.windSpeed)} м/с — комфортный, рябь маскирует рыболова`);
    else if (c.windSpeed <= 11) { wind = 0.75; r.push('Сильный ветер — ловить сложнее'); }
    else { wind = 0.5; r.push('Штормовой ветер — рыбалка может быть опасна'); }
    if (c.gust > 15) { wind *= 0.85; r.push(`Порывы до ${f1(c.gust)} м/с — опасно выходить на лодке`); }
    if (c.windSpeed >= 1.5) {
      const d = c.windDir;
      if (d >= 337.5 || d < 112.5) {
        windDir = 0.92;
        r.push(`Ветер ${windName(d)} — по наблюдениям рыболовов при северном и восточном ветре клёв часто хуже`);
      } else if (d >= 157.5 && d < 292.5) {
        r.push(`Ветер ${windName(d)} — южный и западный ветер считаются благоприятными`);
      }
    }
  }

  let precip = 1;
  if (c.precip > 3) { precip = 0.75; r.push('Сильные осадки'); }
  else if (c.precip > 0.2 && sp.overcast && !c.ice) r.push('Небольшой дождь может активизировать рыбу');

  const tS = rangeScore(c.waterTemp, ...sp.t);
  r.push(`Вода ≈ ${f1(c.waterTemp)} °C — комфорт для вида ${pct(tS)}`);

  const moon = Math.abs(c.moonIllum - 0.5) > 0.4 ? 1.05 : 1;
  if (moon > 1) r.push('Новолуние или полнолуние — по наблюдениям, активность часто выше');

  const value = clamp(time * pressure * cloud * wind * windDir * precip * Math.pow(tS, 0.7) * moon, 0.02, 1);
  return { value, reasons: r };
}

function score(env, c, sp) {
  const grid = env.grid;
  const act = activity(sp, c);
  const range = c.waterTemp < 8 ? sp.dc : sp.dw;
  const k = c.period === 'day' ? 1 : sp.tw;
  const dMin = range[0] * k, dMax = range[1] * k;
  const downwind = (c.windDir + 180) % 360;
  const hasVeg = env.ctx.vegSegs.length > 0;
  const hasInflow = env.ctx.inflows.length > 0;

  const cells = grid.cells.map(cell => {
    const depthS = rangeScore(cell.depth, dMin * 0.4, dMin, dMax, dMax * 1.7);
    const tCell = waterTempAtDepth(c.waterTemp, cell.depth);
    const tempS = Math.max(0.05, rangeScore(tCell, ...sp.t));
    const dropS = Math.min(1, cell.slope / 0.12);
    const struct = 1 - 0.7 * sp.drop + 0.7 * sp.drop * dropS;
    const shoreS = Math.exp(-(((cell.shore - sp.shoreOpt) / (sp.shoreOpt + 20)) ** 2));
    const shore = 1 - 0.7 * sp.shore + 0.7 * sp.shore * shoreS;

    let windB = 1;
    if (!c.ice && c.windSpeed >= 3 && cell.shore < 120 && cell.shoreBearing != null) {
      const cosd = Math.cos(toRad(cell.shoreBearing - downwind));
      if (cosd > 0) windB = 1 + 0.3 * sp.wind * cosd * Math.min(1, c.windSpeed / 8);
    }
    const vegS = hasVeg ? Math.exp(-((cell.vegDist / 60) ** 2)) : 0;
    const veg = hasVeg ? 1 - 0.5 * sp.veg + 0.5 * sp.veg * vegS : 1;
    const inflowS = hasInflow ? Math.exp(-((cell.inflowDist / 150) ** 2)) : 0;
    const inflow = 1 + 0.35 * sp.inflow * inflowS;

    const spatial = clamp(depthS * Math.sqrt(tempS) * struct * shore * windB * veg * inflow, 0, 1);
    const reasons = [
      `Глубина ≈ ${f1(cell.depth)} м (${SRC[cell.src]}); сейчас вид держится на ${f1(dMin)}–${f1(dMax)} м`,
      `Температура у дна ≈ ${f1(tCell)} °C`,
      `До берега ≈ ${Math.round(cell.shore)} м`
    ];
    if (dropS > 0.5) reasons.push('Перепад глубин (бровка или свал)');
    if (windB > 1.05) reasons.push('Ветер дует в этот берег — сюда сносит корм');
    if (vegS > 0.5 && sp.veg >= 0.5) reasons.push('Рядом заросли (тростник, камыш, топь по данным OSM)');
    if (inflowS > 0.4 && sp.inflow >= 0.4) reasons.push('Рядом впадение или исток ручья или реки');
    return { cell, spatial, score: 100 * spatial * act.value, reasons };
  });

  const minSep = Math.max(grid.cellM * 3, 60);
  const top = [];
  for (const s of [...cells].sort((a, b) => b.score - a.score)) {
    if (top.length >= 5) break;
    if (top.every(t => Math.hypot(t.cell.x - s.cell.x, t.cell.y - s.cell.y) >= minSep)) top.push(s);
  }

  const maxSpatial = Math.max(...cells.map(s => s.spatial), 0);
  const notes = [...env.notes];
  if (maxSpatial < 0.35) {
    notes.push('В этой части водоёма мало подходящих для вида участков (глубина или температура вне предпочтений). Попробуйте другой вид или другое место.');
  }
  const month = new Date(c.t + env.weather.off * 1000).getUTCMonth() + 1;
  if (month >= 4 && month <= 6) {
    notes.push('Весной и в начале лета в центральной России обычно действует нерестовый запрет. Сроки, разрешённые снасти и места лова зависят от региона и меняются — проверьте актуальные правила рыболовства для вашего водоёма.');
  }
  if (c.ice) {
    notes.push('Судя по температуре, водоём, вероятно, покрыт льдом, и оценка дана для зимней рыбалки. Выходите на лёд только при надёжной толщине.');
  }
  notes.push('Оценки эвристические: это подсказка, где начать поиск, а не гарантия клёва.');

  const byKey = new Map(cells.map(s => [s.cell.key, s]));
  return { c, sp, act, cells, top, byKey, notes, maxSpatial };
}

/* ======================= Карта ======================= */
const map = L.map('map', { preferCanvas: true }).setView([55.75, 37.62], 7);
const osmLayer = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
  maxZoom: 19, attribution: '&copy; участники OpenStreetMap'
}).addTo(map);
const satLayer = L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', {
  maxZoom: 19, attribution: 'Снимки &copy; Esri'
});
L.control.layers({ 'Карта OSM': osmLayer, 'Спутник Esri': satLayer }).addTo(map);

const heatLayer = L.layerGroup().addTo(map);
const waterLayer = L.layerGroup().addTo(map);
const ctxLayer = L.layerGroup().addTo(map);
const topLayer = L.layerGroup().addTo(map);
let pointMarker = null;
let topMarkers = [];

const windCtl = L.control({ position: 'topright' });
windCtl.onAdd = () => {
  const d = L.DomUtil.create('div', 'map-box hidden');
  d.id = 'windCtl';
  return d;
};
windCtl.addTo(map);

const legend = L.control({ position: 'bottomright' });
legend.onAdd = () => {
  const d = L.DomUtil.create('div', 'map-box');
  d.innerHTML = '<b>Привлекательность места</b><div class="scale"></div>' +
    '<div style="display:flex;justify-content:space-between"><span>низкая</span><span>высокая</span></div>' +
    '<div class="small">— контур водоёма · - - заросли · ● притоки</div>';
  return d;
};
legend.addTo(map);

/* ======================= Состояние и интерфейс ======================= */
const state = {
  point: null,
  speciesId: 'bream',
  hour: 0,
  userDepth: [],
  env: null,
  result: null,
  token: 0,
  searchResults: []
};

function setStatus(text) {
  $('status').textContent = text;
}

function setBusy(b) {
  $('analyzeBtn').disabled = b;
  $('progress').classList.toggle('hidden', !b);
}

function renderSpecies() {
  $('species').innerHTML = SPECIES.map(s =>
    `<button class="chip ${s.id === state.speciesId ? 'active' : ''}" data-id="${s.id}">${esc(s.name)}</button>`
  ).join('');
  $('species').querySelectorAll('.chip').forEach(el => {
    el.onclick = () => {
      state.speciesId = el.dataset.id;
      renderSpecies();
      rescore();
    };
  });
}

function updateHourLabel() {
  const h = state.hour;
  let text = h === 0 ? 'сейчас' : `через ${h} ч`;
  if (state.env) text += ` (${fmtTime(Math.floor(Date.now() / HOUR) * HOUR + h * HOUR, state.env.weather.off, true)})`;
  $('hourLabel').textContent = text;
}

function setHour(h) {
  state.hour = h;
  $('hour').value = h;
  updateHourLabel();
  rescore();
}

function setPoint(lat, lon) {
  state.point = { lat, lon };
  if (!pointMarker) {
    pointMarker = L.circleMarker([lat, lon], { radius: 7, color: '#d00', weight: 2, fillColor: '#fff', fillOpacity: 1 }).addTo(map);
  } else {
    pointMarker.setLatLng([lat, lon]);
  }
  setStatus(`Точка: ${lat.toFixed(5)}, ${lon.toFixed(5)}. Выберите рыбу и нажмите «Анализ».`);
}

async function analyze() {
  if (!state.point) {
    setStatus('Сначала выберите точку на воде — нажмите на карту.');
    return;
  }
  const token = ++state.token;
  const p = { ...state.point };
  const notes = [];
  setBusy(true);
  try {
    const md = parseNum($('maxDepth').value);
    const maxDepthUser = md != null && md > 0 ? md : null;

    setStatus('Поиск водоёма в OpenStreetMap…');
    let water = null;
    try {
      water = await findWaterBody(p);
    } catch (e) {
      notes.push(`OpenStreetMap недоступен (${e.message}) — контур водоёма не загружен.`);
    }
    if (token !== state.token) return;
    notes.push(water
      ? `Водоём: ${water.name}${water.isRiver ? ' (река)' : ''}, контур из OpenStreetMap.`
      : 'Контур водоёма в OpenStreetMap не найден.');

    const area = areaBounds(p, water);
    setStatus('Загрузка погоды, зарослей и притоков…');
    const [weather, ctxJson] = await Promise.all([
      loadWeather(p),
      loadContext(area).catch(e => {
        notes.push(`Не удалось загрузить заросли и притоки из OSM (${e.message}).`);
        return null;
      })
    ]);
    if (token !== state.token) return;
    const ctx = processContext(ctxJson, water, p);
    if (ctx.vegLines.length) notes.push(`Найдено участков зарослей в OSM: ${ctx.vegLines.length}.`);
    if (ctx.inflows.length) notes.push(`Найдено впадений и истоков водотоков: ${ctx.inflows.length}.`);
    if (ctx.depthNodes.length) notes.push(`Найдено отметок глубин в OSM: ${ctx.depthNodes.length}.`);

    setStatus('Построение сетки глубин…');
    const grid = await buildGrid(p, water, area, ctx, state.userDepth, maxDepthUser, setStatus);
    if (token !== state.token) return;

    state.env = { p, water, ctx, grid, weather, area, notes: notes.concat(grid.notes) };
    drawEnv();
    map.fitBounds([[area.minLat, area.minLon], [area.maxLat, area.maxLon]]);
    updateHourLabel();
    rescore();
  } catch (e) {
    if (token === state.token) setStatus('Ошибка: ' + (e.message || e));
  } finally {
    if (token === state.token) setBusy(false);
  }
}

function rescore() {
  const env = state.env;
  if (!env) return;
  const sp = SPECIES.find(s => s.id === state.speciesId);
  const waterOverride = parseNum($('waterTemp').value);
  const c = buildConditions(env.weather, state.hour, waterOverride);
  const res = score(env, c, sp);
  res.hourly = Array.from({ length: 48 }, (_, h) => {
    const ch = buildConditions(env.weather, h, waterOverride);
    return { h, a: activity(sp, ch).value, period: ch.period, t: ch.t };
  });
  state.result = res;
  renderResult();
  drawResult();
  setStatus(`Готово: ${sp.name}, ${fmtTime(c.t, env.weather.off, true)}`);
}

function cellPopup(sc, rank) {
  const head = (rank ? `№${rank} · ` : '') + `оценка ${Math.round(sc.score)} из 100`;
  return `<b>${head}</b><br>` + sc.reasons.map(esc).join('<br>');
}

function renderResult() {
  const r = state.result, off = state.env.weather.off, c = r.c;
  const li = arr => '<ul>' + arr.map(s => `<li>${esc(s)}</li>`).join('') + '</ul>';
  const maxA = Math.max(...r.hourly.map(x => x.a), 0.01);
  const bars = r.hourly.map(x =>
    `<div class="bar ${x.period === 'night' ? 'night' : ''} ${x.h === state.hour ? 'sel' : ''}" data-h="${x.h}"` +
    ` style="height:${Math.max(3, 100 * x.a / maxA)}%" title="${fmtTime(x.t, off, true)} — ${pct(x.a)}"></div>`
  ).join('');
  const best = [...r.hourly].sort((a, b) => b.a - a.a).slice(0, 3).sort((a, b) => a.h - b.h);
  const places = r.top.map((sc, i) =>
    `<div class="card place" data-i="${i}"><b>№${i + 1} · оценка ${Math.round(sc.score)} из 100</b>` +
    `<div class="small">${sc.cell.lat.toFixed(5)}, ${sc.cell.lon.toFixed(5)}</div>${li(sc.reasons)}</div>`
  ).join('');

  $('result').innerHTML = `
    <div class="card">
      <h3>Условия на ${fmtTime(c.t, off, true)}</h3>
      <div>Воздух ${f1(c.airTemp)} °C · вода ≈ ${f1(c.waterTemp)} °C</div>
      <div class="small">Температура воды: ${esc(c.waterSrc)}</div>
      <div>Давление ${Math.round(c.pressure * HPA_TO_MM)} мм рт. ст. · за 3 ч ${signed(c.trend3h * HPA_TO_MM)} · за сутки ${signed(c.trend24h * HPA_TO_MM)}</div>
      <div>Ветер ${windName(c.windDir)} (${compass(c.windDir)}) ${f1(c.windSpeed)} м/с, порывы до ${f1(c.gust)} м/с</div>
      <div>Облачность ${Math.round(c.cloud)}% · осадки ${f1(c.precip)} мм</div>
      <div>Восход ${c.sunrise ? fmtTime(c.sunrise, off) : '—'} · закат ${c.sunset ? fmtTime(c.sunset, off) : '—'} · ${PERIOD[c.period]}</div>
      <div>Луна: ${moonName(c.moonPhase)}, освещённость ${Math.round(c.moonIllum * 100)}%</div>
      ${c.ice ? '<div class="warn">Вероятен ледостав — проверяйте толщину льда.</div>' : ''}
    </div>
    <div class="card">
      <h3>Прогноз клёва: ${esc(r.sp.name)} — ${pct(r.act.value)}</h3>
      ${li(r.act.reasons)}
      <div class="small"><b>Снасти и приманки:</b> ${esc(r.sp.tips)}</div>
    </div>
    <div class="card">
      <h3>Активность на 48 часов</h3>
      <div class="bars">${bars}</div>
      <div class="bar-axis"><span>сейчас</span><span>+24 ч</span><span>+48 ч</span></div>
      <div class="small">Лучшее время: ${best.map(x => fmtTime(x.t, off, true)).join(', ')}. Нажмите на столбец, чтобы пересчитать места на это время.</div>
    </div>
    <h3 style="margin:14px 0 0">Лучшие места</h3>
    ${places}
    <div class="card"><h3>Примечания</h3>${li(r.notes)}</div>`;

  $('result').querySelectorAll('.bar').forEach(el => { el.onclick = () => setHour(+el.dataset.h); });
  $('result').querySelectorAll('.place').forEach(el => {
    el.onclick = () => {
      const i = +el.dataset.i, sc = r.top[i];
      map.setView([sc.cell.lat, sc.cell.lon], Math.max(map.getZoom(), 15));
      if (topMarkers[i]) topMarkers[i].openPopup();
    };
  });
}

function drawEnv() {
  waterLayer.clearLayers();
  ctxLayer.clearLayers();
  const env = state.env;
  if (env.water) {
    for (const line of env.water.outlines) {
      L.polyline(line.map(p => [p.lat, p.lon]), { color: '#0b5ed7', weight: 2, interactive: false }).addTo(waterLayer);
    }
  }
  for (const line of env.ctx.vegLines) {
    L.polyline(line.map(p => [p.lat, p.lon]), { color: '#2e8b57', weight: 2, dashArray: '4 3', interactive: false }).addTo(ctxLayer);
  }
  for (const f of env.ctx.inflows) {
    L.circleMarker([f.lat, f.lon], { radius: 6, color: '#007c99', fillColor: '#00b4d8', fillOpacity: 0.9 })
      .bindTooltip('Впадение или исток' + (f.name ? `: ${esc(f.name)}` : ''))
      .addTo(ctxLayer);
  }
}

function drawResult() {
  heatLayer.clearLayers();
  topLayer.clearLayers();
  topMarkers = [];
  const r = state.result;
  for (const sc of r.cells) {
    const v = r.maxSpatial > 0 ? sc.spatial / r.maxSpatial : 0;
    L.rectangle(sc.cell.bounds, { stroke: false, fillColor: heatColor(v), fillOpacity: 0.12 + 0.5 * v, interactive: false }).addTo(heatLayer);
  }
  r.top.forEach((sc, i) => {
    const m = L.marker([sc.cell.lat, sc.cell.lon], {
      icon: L.divIcon({ className: 'num-icon', html: String(i + 1), iconSize: [26, 26] })
    }).bindPopup(cellPopup(sc, i + 1)).addTo(topLayer);
    topMarkers.push(m);
  });

  const c = r.c, el = $('windCtl');
  el.classList.remove('hidden');
  el.innerHTML = `<span class="wind-arrow" style="transform:rotate(${Math.round(c.windDir)}deg)">↓</span> ` +
    `${compass(c.windDir)} ${f1(c.windSpeed)} м/с<div class="small">стрелка — куда дует ветер</div>`;
}

function findCell(lat, lon) {
  const r = state.result, g = state.env && state.env.grid;
  if (!r || !g) return null;
  const row = Math.floor((lat - g.b.minLat) / g.stepLat);
  const col = Math.floor((lon - g.b.minLon) / g.stepLon);
  if (row < 0 || row >= g.rows || col < 0 || col >= g.cols) return null;
  return r.byKey.get(row * g.cols + col) || null;
}

async function search() {
  const q = $('search').value.trim();
  if (!q) return;
  $('searchResults').innerHTML = '<div class="small">Поиск…</div>';
  try {
    const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&limit=6&accept-language=ru&q=${encodeURIComponent(q)}`;
    const res = await fetchJson(url, {}, 20000);
    state.searchResults = res;
    if (!res.length) {
      $('searchResults').innerHTML = '<div class="small">Ничего не найдено.</div>';
      return;
    }
    $('searchResults').innerHTML = res.map((x, i) => `<button data-i="${i}">${esc(x.display_name)}</button>`).join('');
    $('searchResults').querySelectorAll('button').forEach(el => {
      el.onclick = () => {
        const x = state.searchResults[+el.dataset.i];
        const bb = x.boundingbox.map(Number); // [юг, север, запад, восток]
        map.fitBounds([[bb[0], bb[2]], [bb[1], bb[3]]]);
        const isWater = x.category === 'natural' || x.category === 'water' || x.category === 'waterway' ||
          (x.category === 'landuse' && x.type === 'reservoir');
        if (isWater) setPoint(+x.lat, +x.lon);
        else setStatus('Нажмите на карте точку на воде.');
        $('searchResults').innerHTML = '';
      };
    });
  } catch (e) {
    $('searchResults').innerHTML = `<div class="small">Ошибка поиска: ${esc(e.message)}</div>`;
  }
}

/* ======================= События ======================= */
map.on('click', e => {
  setPoint(e.latlng.lat, e.latlng.lng);
  const sc = findCell(e.latlng.lat, e.latlng.lng);
  if (sc) L.popup().setLatLng(e.latlng).setContent(cellPopup(sc)).openOn(map);
});

$('analyzeBtn').onclick = analyze;
$('searchBtn').onclick = search;
$('search').addEventListener('keydown', e => { if (e.key === 'Enter') search(); });

$('hour').addEventListener('input', e => {
  state.hour = +e.target.value;
  updateHourLabel();
});
$('hour').addEventListener('change', () => rescore());
$('waterTemp').addEventListener('change', () => rescore());
$('maxDepth').addEventListener('change', () => {
  if (state.env) setStatus('Глубина изменена — нажмите «Анализ», чтобы пересчитать сетку.');
});

$('locateBtn').onclick = () => {
  if (!navigator.geolocation) {
    setStatus('Браузер не поддерживает геолокацию.');
    return;
  }
  setStatus('Определяю местоположение…');
  navigator.geolocation.getCurrentPosition(
    pos => {
      const { latitude, longitude } = pos.coords;
      map.setView([latitude, longitude], 15);
      setPoint(latitude, longitude);
    },
    err => setStatus('Не удалось определить местоположение: ' + err.message),
    { enableHighAccuracy: true, timeout: 15000 }
  );
};

$('csv').addEventListener('change', async e => {
  const f = e.target.files[0];
  if (!f) return;
  const text = await f.text();
  state.userDepth = parseCsv(text);
  $('csvInfo').textContent = state.userDepth.length
    ? `Загружено точек глубин: ${state.userDepth.length}. Нажмите «Анализ».`
    : 'В файле не найдено точек. Формат строки: широта,долгота,глубина';
  e.target.value = '';
});

renderSpecies();