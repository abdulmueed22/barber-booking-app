import express from 'express';

const port = Number(process.env.PORT ?? 4000);
const app = express();
app.get('/api/v1/health', (_req, res) => {
  res.json({ status: 'ok' });
});
app.listen(port, () => {
  process.stdout.write(`API listening on :${port}\n`);
});
