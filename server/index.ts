import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import { join } from 'path';
import conversationsRouter from './routes/conversations.js';

const app = express();
const PORT = process.env.PORT || 3001;

app.use(cors({ origin: true }));
app.use(express.json());

app.use('/api', conversationsRouter);

if (process.env.NODE_ENV === 'production') {
  app.use(express.static(join(process.cwd(), 'dist', 'client')));
  app.get('*', (_req, res) => {
    res.sendFile(join(process.cwd(), 'dist', 'client', 'index.html'));
  });
}

app.listen(PORT, () => {
  console.log(`Genie API server running at http://localhost:${PORT}`);
});
