'use strict';
// A private site for two people. Without a cookie every page shows one question
// ("name the hottest spice"); the right answer sets a long-lived signed cookie.
// The cookie also says who you are (Hayden or Rachel), first guessed from where
// your IP address looks to be, and changeable on the gate page or the home page.

const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const PEOPLE = { hayden: 'Hayden', rachel: 'Rachel' };
const COOKIE = 'dd';
const MAX_AGE_S = 400 * 24 * 60 * 60; // the longest browsers keep a cookie (Chrome caps at 400 days)
const ANSWERS = new Set(['onions', 'onion']);
// Changing GATE_SECRET signs everyone out. The repo is public, so set it on the server.
const SECRET = process.env.GATE_SECRET || 'dancing-dog-default-secret';
const enabled = () => process.env.DUELLE_GATE !== 'off';
const PAGE = fs.readFileSync(path.join(__dirname, 'gate.html'), 'utf8');
const DOG_GIF = fs.readFileSync(path.join(__dirname, 'gate-dog.gif'));

const isAnswer = (a) => typeof a === 'string' && ANSWERS.has(a.trim().toLowerCase());

/* ---------- signed cookie ---------- */

const sign = (s) => crypto.createHmac('sha256', SECRET).update(s).digest('base64url');

function encode(who) {
  const body = Buffer.from(JSON.stringify({ v: 1, who: PEOPLE[who] ? who : null })).toString('base64url');
  return body + '.' + sign(body);
}

function decode(value) {
  if (typeof value !== 'string') return null;
  const [body, sig] = value.split('.');
  if (!body || !sig) return null;
  const want = Buffer.from(sign(body));
  const got = Buffer.from(sig);
  if (want.length !== got.length || !crypto.timingSafeEqual(want, got)) return null;
  try {
    const data = JSON.parse(Buffer.from(body, 'base64url').toString());
    return data && data.v === 1 ? { who: PEOPLE[data.who] ? data.who : null } : null;
  } catch {
    return null;
  }
}

function readCookie(req) {
  const header = req.headers.cookie || '';
  for (const part of header.split(';')) {
    const i = part.indexOf('=');
    if (i > 0 && part.slice(0, i).trim() === COOKIE) return decode(decodeURIComponent(part.slice(i + 1).trim()));
  }
  return null;
}

function setCookie(req, res, who) {
  const secure = req.secure || req.headers['x-forwarded-proto'] === 'https';
  res.setHeader('Set-Cookie', `${COOKIE}=${encode(who)}; Max-Age=${MAX_AGE_S}; Path=/; HttpOnly; SameSite=Lax${secure ? '; Secure' : ''}`);
}

/* ---------- who is this? (IP geolocation guess) ---------- */
// Hayden is in Ealing (west London), Rachel in Romford (east, Havering).
// Free IP databases rarely know the borough: home broadband usually comes back as
// "London" at the city centre, so this only guesses when there is a clear signal
// (a postcode district, a town name, or a point clearly west or east of the centre).

const WEST = /^(w3|w4|w5|w7|w13|ub\d+|tw7|tw8)$/i; // Ealing borough and next door
const EAST = /^(rm\d+|ig\d+)$/i; // Romford, Havering, and next door
const WEST_TOWNS = /ealing|acton|hanwell|greenford|perivale|southall|northolt|brentford|chiswick|hayes|uxbridge|hillingdon|hounslow|isleworth/i;
const EAST_TOWNS = /romford|havering|hornchurch|upminster|rainham|dagenham|barking|ilford|harold wood|gidea park|collier row|brentwood|grays/i;

function classify(geo) {
  if (!geo) return { who: null, why: 'no location' };
  const zip = String(geo.zip || '').trim().split(/\s+/)[0];
  const place = [geo.district, geo.city].filter(Boolean).join(', ');
  if (zip && WEST.test(zip)) return { who: 'hayden', why: `postcode ${zip.toUpperCase()}` };
  if (zip && EAST.test(zip)) return { who: 'rachel', why: `postcode ${zip.toUpperCase()}` };
  if (WEST_TOWNS.test(place)) return { who: 'hayden', why: place };
  if (EAST_TOWNS.test(place)) return { who: 'rachel', why: place };
  const { lat, lon } = geo;
  if (typeof lat === 'number' && typeof lon === 'number' && lat > 51.2 && lat < 51.8 && lon > -0.7 && lon < 0.5) {
    // the London centre point most databases fall back to sits around -0.13..-0.09, so leave a gap
    if (lon < -0.22) return { who: 'hayden', why: 'west London' };
    if (lon > 0.02) return { who: 'rachel', why: 'east London' };
    return { who: null, why: 'central London (too close to call)' };
  }
  return { who: null, why: place || 'outside London' };
}

function clientIp(req) {
  const fwd = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim();
  return (fwd || req.socket.remoteAddress || '').replace(/^::ffff:/, '');
}

const isPrivate = (ip) => !ip || /^(127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|::1$|fc|fd|fe80)/i.test(ip);

// ip-api.com: free, no key, 45 lookups a minute (we do one per sign-in). Its free tier is http only.
async function locate(ip) {
  if (isPrivate(ip) || typeof fetch !== 'function') return null;
  try {
    const r = await fetch(`http://ip-api.com/json/${encodeURIComponent(ip)}?fields=status,city,district,zip,lat,lon,mobile`, { signal: AbortSignal.timeout(2500) });
    const geo = await r.json();
    return geo && geo.status === 'success' ? geo : null;
  } catch {
    return null;
  }
}

async function guess(req, lookup = locate) {
  const geo = await lookup(clientIp(req));
  return classify(geo);
}

/* ---------- express wiring ---------- */

// pages and assets that load without the cookie
const OPEN = new Set(['/healthz', '/api/gate']);

function install(app, { lookup } = {}) {
  // the dancing dog on the gate page has to load before the cookie exists
  app.get('/gate-dog.gif', (req, res) => {
    res.set('Cache-Control', 'public, max-age=86400');
    res.type('gif').send(DOG_GIF);
  });

  app.post('/api/gate', express_json, async (req, res) => {
    res.set('Cache-Control', 'no-store');
    if (!allowAttempt(clientIp(req))) return res.status(429).json({ ok: false, error: 'slow_down' });
    if (!isAnswer(req.body && req.body.answer)) return res.status(401).json({ ok: false });
    const existing = readCookie(req);
    const g = existing && existing.who ? { who: existing.who, why: 'remembered' } : await guess(req, lookup);
    setCookie(req, res, g.who);
    res.json({ ok: true, who: g.who, name: g.who ? PEOPLE[g.who] : null, why: g.why });
  });

  app.use((req, res, next) => {
    if (!enabled() || OPEN.has(req.path)) return next();
    const auth = readCookie(req);
    if (auth) {
      req.who = auth.who;
      return next();
    }
    res.set('Cache-Control', 'no-store');
    if (req.path.startsWith('/api/') || req.method !== 'GET') return res.status(401).json({ error: 'locked' });
    if (/\.(js|css|txt|svg|png|ico|json)$/.test(req.path)) return res.status(401).type('text').send('locked');
    res.status(401).type('html').send(PAGE);
  });

  app.get('/api/me', (req, res) => {
    res.set('Cache-Control', 'no-store');
    res.json({ who: req.who || null, name: req.who ? PEOPLE[req.who] : null, people: PEOPLE });
  });

  app.post('/api/me', express_json, (req, res) => {
    const who = req.body && req.body.who;
    if (!PEOPLE[who]) return res.status(400).json({ error: 'bad_who' });
    setCookie(req, res, who);
    res.set('Cache-Control', 'no-store');
    res.json({ who, name: PEOPLE[who] });
  });
}

// tiny JSON body reader (bodies here are a few bytes)
function express_json(req, res, next) {
  let data = '';
  req.setEncoding('utf8');
  req.on('data', (c) => {
    data += c;
    if (data.length > 1024) req.destroy();
  });
  req.on('end', () => {
    try {
      req.body = data ? JSON.parse(data) : {};
    } catch {
      req.body = {};
    }
    next();
  });
}

// a few wrong guesses are fine; hammering is not
const attempts = new Map();
function allowAttempt(ip) {
  const now = Date.now();
  const a = attempts.get(ip) || { n: 0, t: now };
  if (now - a.t > 10 * 60 * 1000) (a.n = 0), (a.t = now);
  a.n++;
  attempts.set(ip, a);
  if (attempts.size > 5000) attempts.clear();
  return a.n <= 30;
}

// For websocket upgrades: who is connecting? `null` when the gate is off (anyone, any name);
// `false` when there is no valid cookie or the person has not said who they are yet.
function identify(req) {
  if (!enabled()) return null;
  const auth = readCookie(req);
  if (!auth || !auth.who) return false;
  return { id: 'player-' + auth.who, name: PEOPLE[auth.who] };
}

module.exports = { install, identify, enabled, classify, isAnswer, encode, decode, PEOPLE, COOKIE };
