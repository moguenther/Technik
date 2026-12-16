// Kleiner Server (Cloudflare Worker), der den KI-Schlüssel geheim hält.
// Die App ruft  https://<dein-worker>.workers.dev/gemini/<modell>  bzw.  /vertex/<modell>  auf,
// der Worker hängt den Schlüssel an und leitet die Anfrage an Google weiter.
//
// Einrichtung: siehe README.md → "Online stellen"
// Benötigte Secrets/Variablen im Worker:
//   GEMINI_API_KEY   – der API-Schlüssel (als Secret)
//   ALLOWED_ORIGIN   – z. B. https://deinname.github.io  (optional, Standard: *)

export default {
  async fetch(request, env) {
    const cors = {
      'Access-Control-Allow-Origin': env.ALLOWED_ORIGIN || '*',
      'Access-Control-Allow-Methods': 'POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type'
    };
    const reply = (body, status) => new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

    if (request.method === 'OPTIONS') return new Response(null, { headers: cors });
    if (request.method !== 'POST') return reply({ error: { message: 'Nur POST erlaubt' } }, 405);

    const [, kind, model] = new URL(request.url).pathname.split('/');
    if (!['gemini', 'vertex'].includes(kind) || !/^[\w.-]+$/.test(model || '')) {
      return reply({ error: { message: 'Unbekannter Pfad' } }, 404);
    }

    const base = kind === 'vertex'
      ? `https://aiplatform.googleapis.com/v1/publishers/google/models/${model}:generateContent`
      : `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;

    const res = await fetch(`${base}?key=${encodeURIComponent(env.GEMINI_API_KEY)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: await request.text()
    });
    return new Response(res.body, { status: res.status, headers: { ...cors, 'Content-Type': 'application/json' } });
  }
};
