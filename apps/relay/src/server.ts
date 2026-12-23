import { createRelay } from './relay.ts';

const origins = (process.env.WEB_ORIGIN ?? 'http://localhost:5173')
  .split(',').map((s) => s.trim().replace(/\/+$/, '')).filter(Boolean);
const port = Number(process.env.PORT ?? 8787);

const relay = createRelay({ origins, trustProxy: process.env.TRUST_PROXY === '1' });
relay.http.listen(port, () => console.log(`relay listening on ${port} for ${origins.join(', ')}`));

for (const signal of ['SIGTERM', 'SIGINT'] as const) {
  process.on(signal, () => { void relay.close().then(() => process.exit(0)); });
}
