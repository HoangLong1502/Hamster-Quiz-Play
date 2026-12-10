import { createRequire } from 'module';

const require = createRequire(import.meta.url);
const { io } = require('../../frontend/node_modules/socket.io-client');

const API = 'http://localhost:3001/api';
const SOCKET = 'http://localhost:3001';

async function api(path, options = {}, token) {
  const response = await fetch(`${API}${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(options.headers || {}),
    },
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(`${response.status} ${path} ${body.message || response.statusText}`);
  }
  return body;
}

function connect(token) {
  return io(SOCKET, { auth: { token }, transports: ['websocket'] });
}

function once(socket, event) {
  return new Promise((resolve) => socket.once(event, resolve));
}

function emit(socket, event, payload = {}) {
  return new Promise((resolve) => socket.emit(event, payload, resolve));
}

const login = await api('/auth/login', { method: 'POST', body: JSON.stringify({ email: 'admin@quizplay.local', password: 'admin123' }) });
const token = login.accessToken;
const quizzes = await api('/quizzes', {}, token);
const quiz = await api(`/quizzes/${quizzes[0].id}`, {}, token);
const correct = quiz.questions[0].answers.find((answer) => answer.isCorrect);
if (!correct) throw new Error('sample question has no correct answer');

let rejected = false;
try {
  await api('/settings/public-url', { method: 'PUT', body: JSON.stringify({ url: 'http://localhost:3000' }) }, token);
} catch (error) {
  rejected = /localhost/i.test(error.message);
}
if (!rejected) throw new Error('localhost URL was accepted');

const saved = await api('/settings/public-url', { method: 'PUT', body: JSON.stringify({ url: 'https://quiz.school.edu' }) }, token);
const session = await api('/sessions', { method: 'POST', body: JSON.stringify({ quizId: quiz.id }) }, token);
if (session.joinUrl !== `https://quiz.school.edu/join/${session.roomCode}`) {
  throw new Error(`unexpected join URL ${session.joinUrl}`);
}
if (saved.url !== 'https://quiz.school.edu') throw new Error('public URL was not stored');

try {
  await fetch(`${API}/join/${session.roomCode}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ displayName: '   ' }) });
} catch {
  /* handled below */
}
const empty = await fetch(`${API}/join/${session.roomCode}`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ displayName: '   ' }),
});
if (empty.status !== 400) throw new Error(`empty name status ${empty.status}`);

const ada = await api(`/join/${session.roomCode}`, { method: 'POST', body: JSON.stringify({ displayName: 'Ada' }) });
const duplicate = await fetch(`${API}/join/${session.roomCode}`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ displayName: 'ada' }),
});
if (duplicate.status !== 409) throw new Error(`duplicate name status ${duplicate.status}`);
const grace = await api(`/join/${session.roomCode}`, { method: 'POST', body: JSON.stringify({ displayName: 'Grace' }) });
if (ada.totalScore !== 0 || grace.totalScore !== 0) throw new Error('players did not start at zero');

const admin = connect(token);
const playerA = connect(ada.sessionToken);
const playerB = connect(grace.sessionToken);
await Promise.all([once(admin, 'connect'), once(playerA, 'connect'), once(playerB, 'connect')]);
const [adminJoin, joinA, joinB] = await Promise.all([
  emit(admin, 'join_room', { roomCode: session.roomCode, role: 'admin' }),
  emit(playerA, 'join_room', { roomCode: session.roomCode, role: 'player' }),
  emit(playerB, 'join_room', { roomCode: session.roomCode, role: 'player' }),
]);
if (!adminJoin.ok || !joinA.ok || !joinB.ok) throw new Error(`join failed ${JSON.stringify({ adminJoin, joinA, joinB })}`);

const startedA = once(playerA, 'question_changed');
const startedB = once(playerB, 'question_changed');
const startAck = await emit(admin, 'admin_start_game');
if (!startAck.ok) throw new Error(`start failed ${startAck.message}`);
const first = await startedA;
const questionB = await startedB;
const orderA = first.question.answers.map((answer) => answer.id).join(',');
if (questionB.question.answers.map((answer) => answer.id).join(',') !== orderA) {
  throw new Error('answer order differed between players');
}
if (questionB.question.answers.some((answer) => 'isCorrect' in answer)) throw new Error('correct flag leaked');
if (!questionB.powerUp?.active) throw new Error('double points banner data was not active');
const correctChoice = first.question.answers.find((answer) => answer.content === correct.content);
if (!correctChoice) throw new Error('correct choice missing from shuffled answers');

const resultA = once(playerA, 'answer_result');
const submitA = await emit(playerA, 'submit_answer', { questionId: first.question.id, answerId: correctChoice.id });
const scoredA = await resultA;
if (!submitA.ok || scoredA.appliedPowerUp !== 'double_points' || scoredA.basePoints < 1 || scoredA.basePoints > 10 || scoredA.newScore !== (scoredA.oldScore + scoredA.basePoints) * 2) {
  throw new Error(`Ada score mismatch ${JSON.stringify(scoredA)}`);
}

const toggled = await emit(admin, 'admin_activate_powerup', { type: 'double_points', active: false });
if (!toggled.ok) throw new Error(`toggle failed ${toggled.message}`);
const resultB = once(playerB, 'answer_result');
const submitB = await emit(playerB, 'submit_answer', { questionId: first.question.id, answerId: correctChoice.id });
const scoredB = await resultB;
if (!submitB.ok || scoredB.appliedPowerUp || scoredB.basePoints < 1 || scoredB.newScore !== scoredB.basePoints) {
  throw new Error(`Grace should receive speed points after deactivation ${JSON.stringify(scoredB)}`);
}
const again = await emit(playerA, 'submit_answer', { questionId: first.question.id, answerId: correctChoice.id });
if (again.ok) throw new Error('duplicate answer was accepted');

const ended = once(playerA, 'game_finished');
await emit(admin, 'admin_end_game');
const finished = await ended;
const adaRank = finished.results.rankings.find((row) => row.displayName === 'Ada');
const graceRank = finished.results.rankings.find((row) => row.displayName === 'Grace');
if (adaRank.score !== scoredA.newScore || graceRank.score !== scoredB.newScore) {
  throw new Error(`final scores ${adaRank.score} ${graceRank.score}`);
}

admin.close();
playerA.close();
playerB.close();
console.log(`smoke ok ${session.roomCode} Ada=${adaRank.score} Grace=${graceRank.score}`);
process.exit(0);
