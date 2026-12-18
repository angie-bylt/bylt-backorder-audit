// Shared storage for Avectous shipment lines (Netlify Blobs).
// One blob per ship date: key = YYYY-MM-DD, value = array of [k, o, s, q, d, t].
// The password edge function protects this endpoint like every other page.
import { getStore } from '@netlify/blobs';

const json = (data, status = 200) => new Response(JSON.stringify(data), {status, headers: {'content-type': 'application/json', 'cache-control': 'no-store'}});
const okDay = (d) => /^(\d{4}-\d{2}-\d{2}|nodate)$/.test(d);

export default async (req) => {
  const store = getStore({name: 'shipments', consistency: 'strong'});
  const url = new URL(req.url);

  if (req.method === 'GET') {
    const day = url.searchParams.get('day');
    if (!day) {
      const {blobs} = await store.list();
      return json({days: blobs.map((b) => ({day: b.key, etag: b.etag})).sort((a, b) => a.day.localeCompare(b.day))});
    }
    if (!okDay(day)) return json({error: 'bad day'}, 400);
    const got = await store.getWithMetadata(day, {type: 'json'});
    return json({rows: got ? got.data : [], etag: got ? got.etag : ''});
  }

  if (req.method === 'POST') {
    const {day, rows} = await req.json();
    if (!okDay(day) || !Array.isArray(rows)) return json({error: 'bad request'}, 400);
    const have = (await store.get(day, {type: 'json'})) || [];
    const seen = new Set(have.map((r) => r[0]));
    let added = 0;
    for (const r of rows) {
      if (!Array.isArray(r) || r.length !== 6 || seen.has(r[0])) continue;
      seen.add(r[0]); have.push(r); added++;
    }
    if (added) await store.setJSON(day, have);
    return json({day, added, total: have.length});
  }

  return json({error: 'method not allowed'}, 405);
};

export const config = {path: '/api/ship'};
