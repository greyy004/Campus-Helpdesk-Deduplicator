import express from 'express';

const app = express();

app.get('/api/health', (_request, response) => {
  response.json({
    status: 'ok',
    service: 'secluva-api',
  });
});

export default app;
