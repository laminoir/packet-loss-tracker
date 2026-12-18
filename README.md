# Packet Loss Tracker

[![CI](https://github.com/laminoir/packet-loss-tracker/actions/workflows/ci.yml/badge.svg)](https://github.com/laminoir/packet-loss-tracker/actions/workflows/ci.yml)

A full-stack web app that treats your attention like a network link. Log deep work, doomscrolling, pings, AI chats and meetings; the server computes your **goodput** (deep work that survived interruptions) and **packet loss** (refocus time lost on each context switch).

**Stack:** Node.js · Express · SQLite (`node:sqlite`) · vanilla JS frontend · `node:test`

## Features
- REST API with per-user data and bearer-token auth
- Passwords hashed with scrypt + per-user salt; session tokens stored only as SHA-256 hashes
- Input validation on every endpoint, parameterised SQL queries
- Integration tests covering auth, validation, user isolation and stats

## Run it
```bash
npm install
npm start        # http://localhost:3000
npm test
```
Requires Node 22.5+.

## API
| Method | Path | Description |
| --- | --- | --- |
| POST | `/api/register` | create account, returns token |
| POST | `/api/login` | returns token |
| POST | `/api/logout` | invalidate token |
| GET | `/api/logs` | your logs + computed stats |
| POST | `/api/logs` | `{kind, minutes}` |
| DELETE | `/api/logs/:id` | delete one log |
| DELETE | `/api/logs` | delete all your logs |

The 5-minute refocus cost per switch is an assumption, not a measured figure.
