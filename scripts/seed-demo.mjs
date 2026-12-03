#!/usr/bin/env node
/**
 * Creates clearly labelled SAMPLE listings through the real API so the public site has something to show
 * during development. Each sample goes through the same steps as a real listing: created by a landlord,
 * photographed, submitted, reviewed and approved by an administrator.
 *
 * Development only. Refuses to run when NODE_ENV is "production".
 *
 *   API_URL=http://127.0.0.1:3000/api/v1 ADMIN_EMAIL=... ADMIN_PASSWORD=... node scripts/seed-demo.mjs
 *
 * Reads ADMIN_EMAIL / ADMIN_PASSWORD (defaults to BOOTSTRAP_ADMIN_* from .env).
 */
import { deflateSync } from 'node:zlib';
import { readFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

if (process.env.NODE_ENV === 'production') {
  console.error('seed-demo refuses to run in production.');
  process.exit(1);
}

// Load the repository .env without adding a dependency.
const here = path.dirname(fileURLToPath(import.meta.url));
const envPath = path.resolve(here, '..', '.env');
if (existsSync(envPath)) {
  for (const line of readFileSync(envPath, 'utf8').split('\n')) {
    const m = line.match(/^([A-Z_]+)=(.*)$/);
    if (m && process.env[m[1]] === undefined) process.env[m[1]] = m[2].trim();
  }
}

const API = (process.env.API_URL ?? 'http://127.0.0.1:3000/api/v1').replace(/\/$/, '');
const ADMIN_EMAIL = process.env.ADMIN_EMAIL ?? process.env.BOOTSTRAP_ADMIN_EMAIL;
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD ?? process.env.BOOTSTRAP_ADMIN_PASSWORD;
const PASSWORD = 'Sample-Landlord-2026';

function parseJsonOrRaw(text) {
  if (!text) return {};
  try {
    return JSON.parse(text);
  } catch {
    return { raw: text };
  }
}

async function api(method, route, { token, body, form } = {}) {
  const headers = {};
  if (token) headers.authorization = `Bearer ${token}`;
  let payload;
  if (form) payload = form;
  else if (body !== undefined) {
    headers['content-type'] = 'application/json';
    payload = JSON.stringify(body);
  }
  const res = await fetch(`${API}${route}`, { method, headers, body: payload });
  const text = await res.text();
  const data = parseJsonOrRaw(text);
  if (!res.ok) throw new Error(`${method} ${route} → ${res.status}: ${JSON.stringify(data.message ?? data)}`);
  return data;
}

/** A small valid PNG: a soft gradient with a simple house shape. Generated, so no image files are shipped. */
function samplePng(hue) {
  const w = 960;
  const h = 640;
  const rows = [];
  for (let y = 0; y < h; y++) {
    const row = Buffer.alloc(1 + w * 3);
    row[0] = 0; // filter: none
    for (let x = 0; x < w; x++) {
      const t = y / h;
      const sky = [236 - 40 * t, 226 - 30 * t, 204 - 20 * t];
      let c = sky;
      // roof and wall
      if (y > 300 && y < 560 && x > 260 && x < 700) c = [hue[0], hue[1], hue[2]];
      if (y > 220 && y <= 300 && x > 220 + (300 - y) * 0.8 && x < 740 - (300 - y) * 0.8) c = [120, 70, 45];
      // door
      if (y > 430 && y < 560 && x > 440 && x < 520) c = [60, 50, 40];
      // ground
      if (y >= 560) c = [96 + 20 * (1 - t), 140, 98];
      row[1 + x * 3] = Math.round(c[0]);
      row[2 + x * 3] = Math.round(c[1]);
      row[3 + x * 3] = Math.round(c[2]);
    }
    rows.push(row);
  }
  const raw = Buffer.concat(rows);
  const chunk = (type, data) => {
    const len = Buffer.alloc(4);
    len.writeUInt32BE(data.length);
    const typeBuf = Buffer.from(type, 'ascii');
    const crc = Buffer.alloc(4);
    crc.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])) >>> 0);
    return Buffer.concat([len, typeBuf, data, crc]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // RGB
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (const b of buf) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

const SAMPLES = [
  {
    title: '[Sample] Bright two-bedroom near Bole Road',
    type: 'APARTMENT',
    bedrooms: 2,
    bathrooms: 1,
    sizeSqm: 85,
    furnishing: 'PARTLY_FURNISHED',
    monthlyRent: '15000',
    advance: '30000',
    neighborhood: 'Bole',
    landmark: 'Near the bakery on Bole Road',
    lat: 8.9996,
    lng: 38.7896,
    amenityKeys: ['parking', 'generator', 'cctv'],
    utilities: { water: true, electricity: true, internet: false, parking: true },
    hue: [196, 160, 120],
  },
  {
    title: '[Sample] Family house with garden in Old Airport',
    type: 'HOUSE',
    bedrooms: 3,
    bathrooms: 2,
    sizeSqm: 140,
    furnishing: 'UNFURNISHED',
    monthlyRent: '28000',
    advance: '56000',
    neighborhood: 'Old Airport',
    landmark: 'Behind the primary school',
    lat: 9.0058,
    lng: 38.7606,
    amenityKeys: ['garden', 'gated-compound', 'water-tank'],
    utilities: { water: true, electricity: true, internet: true, parking: true },
    hue: [150, 120, 96],
  },
  {
    title: '[Sample] Furnished studio close to Kazanchis',
    type: 'STUDIO',
    bedrooms: 1,
    bathrooms: 1,
    sizeSqm: 38,
    furnishing: 'FULLY_FURNISHED',
    monthlyRent: '8500',
    advance: '8500',
    neighborhood: 'Kazanchis',
    landmark: 'Opposite the business centre',
    lat: 9.0189,
    lng: 38.7604,
    amenityKeys: ['internet-ready', 'air-conditioning', 'elevator'],
    utilities: { water: true, electricity: true, internet: true, parking: false },
    hue: [110, 140, 170],
  },
];

async function main() {
  if (!ADMIN_EMAIL || !ADMIN_PASSWORD)
    throw new Error('Set ADMIN_EMAIL and ADMIN_PASSWORD (or BOOTSTRAP_ADMIN_* in .env).');

  const admin = await api('POST', '/auth/login', { body: { email: ADMIN_EMAIL, password: ADMIN_PASSWORD } });
  const landlordEmail = 'sample-landlord@example.com';

  let landlord;
  try {
    landlord = await api('POST', '/auth/login', { body: { email: landlordEmail, password: PASSWORD } });
  } catch {
    landlord = await api('POST', '/auth/register', {
      body: {
        email: landlordEmail,
        password: PASSWORD,
        fullName: 'Sample Landlord',
        accountType: 'LANDLORD',
      },
    });
  }

  const existing = await api('GET', '/properties/mine?pageSize=100', { token: landlord.accessToken });
  const titles = new Set(existing.items.map((p) => p.title));

  let created = 0;
  for (const s of SAMPLES) {
    if (titles.has(s.title)) continue;

    const body = {
      title: s.title,
      description:
        'Sample listing created for development. Photos are generated illustrations, not real properties. ' +
        'Describe the home, its condition and the surroundings here.',
      type: s.type,
      bedrooms: s.bedrooms,
      bathrooms: s.bathrooms,
      sizeSqm: s.sizeSqm,
      furnishing: s.furnishing,
      monthlyRent: s.monthlyRent,
      advance: s.advance,
      additionalChargesNote: 'Sample: service and utility charges are shown here when they are confirmed.',
      rentalRequirements: 'Sample: identity documents and a completed application.',
      neighbourhoodNotes:
        `Sample: a quiet residential street in ${s.neighborhood}, close to shops and public transport.`,
      nearbyPlaces: [
        { kind: 'SCHOOL', name: 'Sample primary school', distanceM: 600 },
        { kind: 'HEALTH', name: 'Sample health centre', distanceM: 1200 },
        { kind: 'MARKET', name: 'Sample local market', distanceM: 400 },
        { kind: 'TRANSPORT', name: 'Sample bus stop', distanceM: 150 },
      ],
      waterAvailable: s.utilities.water,
      electricityAvailable: s.utilities.electricity,
      internetAvailable: s.utilities.internet,
      parkingAvailable: s.utilities.parking,
      location: {
        city: 'Addis Ababa',
        neighborhood: s.neighborhood,
        landmark: s.landmark,
        latitude: s.lat,
        longitude: s.lng,
      },
      amenityKeys: s.amenityKeys,
    };
    const property = await api('POST', '/properties', { token: landlord.accessToken, body });

    const form = new FormData();
    form.append('file', new Blob([samplePng(s.hue)], { type: 'image/png' }), 'sample.png');
    await api('POST', `/properties/${property.id}/media`, { token: landlord.accessToken, form });

    const submitted = await api('POST', `/properties/${property.id}/submit`, {
      token: landlord.accessToken,
      body: { version: property.version },
    });
    const started = await api('POST', `/properties/${property.id}/review/start`, {
      token: admin.accessToken,
      body: { version: submitted.version },
    });
    await api('POST', `/properties/${property.id}/review/approve`, {
      token: admin.accessToken,
      body: {
        version: started.version,
        checklist: {
          ownershipDocumentsChecked: true,
          siteVisitCompleted: true,
          photosMatchProperty: true,
          priceChecked: true,
          utilitiesConfirmed: true,
        },
        notes: 'Sample listing approved for development.',
      },
    });
    created++;
    console.log(`created ${property.reference}: ${s.title}`);
  }

  console.log(JSON.stringify({ demo: 'ok', created, skipped: SAMPLES.length - created }));
}

main().catch((err) => {
  console.error(JSON.stringify({ demo: 'failed', error: err.message }));
  process.exit(1);
});
