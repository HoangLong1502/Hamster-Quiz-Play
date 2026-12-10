import { createRequire } from 'module';

const require = createRequire(import.meta.url);
const { io } = require('../../frontend/node_modules/socket.io-client');
const API = 'http://localhost:3001/api';

async function api(path, options = {}, token) {
  const response = await fetch(`${API}${path}`, {
    ...options,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
  });
  const body = await response.json();
  if (!response.ok) throw new Error(body.message || response.statusText);
  return body;
}
const emit = (socket, event, payload = {}) => new Promise((resolve) => socket.emit(event, payload, resolve));
const once = (socket, event) => new Promise((resolve) => socket.once(event, resolve));

const login = await api('/auth/login', { method: 'POST', body: JSON.stringify({ email: 'admin@quizplay.local', password: 'admin123' }) });
const quizzes = await api('/quizzes', {}, login.accessToken);
const session = await api('/sessions', { method: 'POST', body: JSON.stringify({ quizId: quizzes[0].id }) }, login.accessToken);
const player = await api(`/join/${session.roomCode}`, { method: 'POST', body: JSON.stringify({ displayName: 'Nia' }) });
const admin = io('http://localhost:3001', { auth: { token: login.accessToken }, transports: ['websocket'] });
const client = io('http://localhost:3001', { auth: { token: player.sessionToken }, transports: ['websocket'] });
await Promise.all([once(admin, 'connect'), once(client, 'connect')]);
await emit(admin, 'join_room', { roomCode: session.roomCode, role: 'admin' });
await emit(client, 'join_room', { roomCode: session.roomCode, role: 'player' });
const started = once(client, 'question_changed');
await emit(admin, 'admin_start_game');
const first = await started;
if (first.question.index !== 0) throw new Error(`expected question 0, got ${first.question.index}`);
const revealed = once(client, 'question_changed');
await emit(admin, 'admin_skip_question');
const reveal = await revealed;
if (reveal.status !== 'reveal' || reveal.question.index !== 0) throw new Error(`expected reveal of 0, got ${reveal.status} ${reveal.question.index}`);
const next = once(client, 'question_changed');
await emit(admin, 'admin_skip_question');
const second = await next;
if (second.status !== 'question' || second.question.index !== 1) {
  throw new Error(`skip during reveal jumped to ${second.status} ${second.question?.index}`);
}
await new Promise((resolve) => setTimeout(resolve, 400));
const later = await emit(client, 'join_room', { roomCode: session.roomCode, role: 'player' });
if (later.state.status !== 'question' || later.state.question.index !== 1) {
  throw new Error(`question did not stay open: ${later.state.status} ${later.state.question?.index}`);
}
await emit(admin, 'admin_end_game');
admin.close();
client.close();
console.log('skip smoke ok');
process.exit(0);
