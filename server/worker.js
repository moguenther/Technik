// Kleiner Server (Cloudflare Worker) für Klara. Er hat zwei Aufgaben:
//
// 1. KI-Schlüssel geheim halten
//    Die App ruft  POST /gemini/<modell>  bzw.  /vertex/<modell>  auf,
//    der Worker hängt den Schlüssel an und leitet die Anfrage an Google weiter.
//
// 2. Synchronisierung zwischen Geräten
//    GET /sync/<id>  lädt,  PUT /sync/<id>  speichert einen Datenstand.
//    Die Daten kommen bereits verschlüsselt an (AES im Browser, Schlüssel = Sync-Code).
//    Der Server sieht nur Zeichensalat und eine zufällige ID – er kann nichts mitlesen.
//
// Einrichtung: siehe README.md → "Online stellen" und "Synchronisieren"
// Benötigt im Worker:
//   GEMINI_API_KEY   – der API-Schlüssel (als Secret)
//   ALLOWED_ORIGIN   – z. B. https://deinname.github.io  (optional, Standard: *)
//   SYNC             – KV-Namespace-Bindung (nur für die Synchronisierung)

const MAX_SYNC_BYTES = 2 * 1024 * 1024; // 2 MB reichen für Jahre an Vorrat und Statistik

export default {
  async fetch(request, env) {
    const cors = {
      'Access-Control-Allow-Origin': env.ALLOWED_ORIGIN || '*',
      'Access-Control-Allow-Methods': 'GET, PUT, POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type'
    };
    const reply = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

    if (request.method === 'OPTIONS') return new Response(null, { headers: cors });
    const [, kind, arg] = new URL(request.url).pathname.split('/');

    // ---------- Synchronisierung ----------
    if (kind === 'sync') {
      if (!env.SYNC) return reply({ error: { message: 'Synchronisierung ist auf dem Server nicht eingerichtet (KV-Bindung SYNC fehlt).' } }, 501);
      if (!/^[a-f0-9]{64}$/.test(arg || '')) return reply({ error: { message: 'Ungültige ID' } }, 400);
      if (request.method === 'GET') {
        const stored = await env.SYNC.get(arg);
        return stored ? new Response(stored, { headers: { ...cors, 'Content-Type': 'application/json' } }) : reply({ error: { message: 'Noch nichts gespeichert' } }, 404);
      }
      if (request.method === 'PUT') {
        const body = await request.text();
        if (body.length > MAX_SYNC_BYTES) return reply({ error: { message: 'Daten zu groß' } }, 413);
        let parsed;
        try { parsed = JSON.parse(body); } catch { return reply({ error: { message: 'Kein JSON' } }, 400); }
        if (typeof parsed.iv !== 'string' || typeof parsed.data !== 'string' || typeof parsed.updated !== 'number') {
          return reply({ error: { message: 'Falsches Format' } }, 400);
        }
        // Ältere Stände überschreiben keine neueren (z. B. ein Gerät war lange offline)
        const current = JSON.parse(await env.SYNC.get(arg) || 'null');
        if (current && current.updated > parsed.updated) return reply({ error: { message: 'Auf dem Server liegt ein neuerer Stand' }, updated: current.updated }, 409);
        await env.SYNC.put(arg, body);
        return reply({ ok: true, updated: parsed.updated });
      }
      return reply({ error: { message: 'Nur GET oder PUT' } }, 405);
    }

    // ---------- KI-Weiterleitung ----------
    if (request.method !== 'POST') return reply({ error: { message: 'Nur POST erlaubt' } }, 405);
    if (!['gemini', 'vertex'].includes(kind) || !/^[\w.-]+$/.test(arg || '')) {
      return reply({ error: { message: 'Unbekannter Pfad' } }, 404);
    }

    const base = kind === 'vertex'
      ? `https://aiplatform.googleapis.com/v1/publishers/google/models/${arg}:generateContent`
      : `https://generativelanguage.googleapis.com/v1beta/models/${arg}:generateContent`;

    const res = await fetch(`${base}?key=${encodeURIComponent(env.GEMINI_API_KEY)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: await request.text()
    });
    return new Response(res.body, { status: res.status, headers: { ...cors, 'Content-Type': 'application/json' } });
  }
};
