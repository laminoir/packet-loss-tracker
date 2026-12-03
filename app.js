import express from 'express';
import crypto from 'node:crypto';
import { openDb } from './db.js';
import { KINDS, computeStats } from './stats.js';

const sha = (s) => crypto.createHash('sha256').update(s).digest('hex');
const hashPw = (pw, salt) => crypto.scryptSync(pw, salt, 64).toString('hex');

export function createApp(db = openDb()) {
  const app = express();
  app.use(express.json({ limit: '10kb' }));
  app.use(express.static(new URL('./public', import.meta.url).pathname));

  const q = {
    userByName: db.prepare('SELECT * FROM users WHERE username = ?'),
    addUser: db.prepare('INSERT INTO users (username, salt, hash) VALUES (?, ?, ?)'),
    addSession: db.prepare('INSERT INTO sessions (token_hash, user_id) VALUES (?, ?)'),
    sessionUser: db.prepare('SELECT user_id FROM sessions WHERE token_hash = ?'),
    delSession: db.prepare('DELETE FROM sessions WHERE token_hash = ?'),
    addLog: db.prepare('INSERT INTO logs (user_id, kind, minutes) VALUES (?, ?, ?)'),
    logs: db.prepare('SELECT id, kind, minutes, created_at FROM logs WHERE user_id = ? ORDER BY id'),
    delLog: db.prepare('DELETE FROM logs WHERE id = ? AND user_id = ?'),
    clearLogs: db.prepare('DELETE FROM logs WHERE user_id = ?'),
  };

  const newSession = (userId) => {
    const token = crypto.randomBytes(32).toString('hex');
    q.addSession.run(sha(token), userId);
    return token;
  };

  const auth = (req, res, next) => {
    const token = (req.get('authorization') || '').replace(/^Bearer /, '');
    const row = token && q.sessionUser.get(sha(token));
    if (!row) return res.status(401).json({ error: 'Not authenticated' });
    req.userId = row.user_id;
    req.tokenHash = sha(token);
    next();
  };

  const creds = (req, res) => {
    const { username, password } = req.body ?? {};
    if (typeof username !== 'string' || !/^[a-zA-Z0-9_]{3,20}$/.test(username)) {
      res.status(400).json({ error: 'Username must be 3-20 letters, numbers or _' });
    } else if (typeof password !== 'string' || password.length < 8 || password.length > 128) {
      res.status(400).json({ error: 'Password must be 8-128 characters' });
    } else return { username, password };
    return null;
  };

  app.post('/api/register', (req, res) => {
    const c = creds(req, res); if (!c) return;
    if (q.userByName.get(c.username)) return res.status(409).json({ error: 'Username taken' });
    const salt = crypto.randomBytes(16).toString('hex');
    const { lastInsertRowid } = q.addUser.run(c.username, salt, hashPw(c.password, salt));
    res.status(201).json({ token: newSession(Number(lastInsertRowid)), username: c.username });
  });

  app.post('/api/login', (req, res) => {
    const c = creds(req, res); if (!c) return;
    const u = q.userByName.get(c.username);
    const ok = u && crypto.timingSafeEqual(Buffer.from(hashPw(c.password, u.salt)), Buffer.from(u.hash));
    if (!ok) return res.status(401).json({ error: 'Wrong username or password' });
    res.json({ token: newSession(u.id), username: u.username });
  });

  app.post('/api/logout', auth, (req, res) => { q.delSession.run(req.tokenHash); res.status(204).end(); });

  app.get('/api/logs', auth, (req, res) => {
    const logs = q.logs.all(req.userId);
    res.json({ logs, stats: computeStats(logs) });
  });

  app.post('/api/logs', auth, (req, res) => {
    const { kind, minutes } = req.body ?? {};
    if (!Object.hasOwn(KINDS, kind)) return res.status(400).json({ error: 'Unknown kind' });
    if (!Number.isInteger(minutes) || minutes < 1 || minutes > 480) {
      return res.status(400).json({ error: 'minutes must be an integer 1-480' });
    }
    const { lastInsertRowid } = q.addLog.run(req.userId, kind, minutes);
    res.status(201).json({ id: Number(lastInsertRowid), kind, minutes });
  });

  app.delete('/api/logs/:id', auth, (req, res) => {
    const { changes } = q.delLog.run(Number(req.params.id), req.userId);
    res.status(changes ? 204 : 404).end();
  });

  app.delete('/api/logs', auth, (req, res) => { q.clearLogs.run(req.userId); res.status(204).end(); });

  return app;
}
