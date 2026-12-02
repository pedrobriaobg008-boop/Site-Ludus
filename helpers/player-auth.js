const crypto = require('crypto');
const { promisify } = require('util');
const scrypt = promisify(crypto.scrypt);
const JogadorSite = require('../models/jogador-site');
const SessaoJogadorSite = require('../models/sessao-jogador-site');

const COOKIE_NAME = 'ludus_player_session';
const SITE_SESSION_SECONDS = 7 * 24 * 60 * 60;
const GAME_SESSION_SECONDS = 15 * 60;
const RANKS = [
  { nome: 'Bronze', xp: 0 },
  { nome: 'Prata', xp: 1500 },
  { nome: 'Ouro', xp: 4000 },
  { nome: 'Platina', xp: 8000 },
  { nome: 'Diamante', xp: 14000 },
  { nome: 'Mestre', xp: 22000 }
];

function secureCookies() {
  if (process.env.COOKIE_SECURE === 'true') return true;
  if (process.env.COOKIE_SECURE === 'false') return false;
  return process.env.NODE_ENV === 'production';
}

function resumoJogador(jogador, progresso = {}) {
  const xpTotal = Math.max(0, Number(progresso.xpTotal) || 0);
  const rank = RANKS.reduce((atual, candidato) => xpTotal >= candidato.xp ? candidato : atual, RANKS[0]);
  return {
    id: String(jogador._id),
    nome: jogador.nome,
    login: jogador.login,
    xpTotal,
    nivel: Math.floor(xpTotal / 500) + 1,
    patente: rank.nome
  };
}

function hashToken(token) {
  return crypto.createHash('sha256').update(token).digest('hex');
}

function cookieValue(req) {
  const cookieHeader = req.headers.cookie || '';
  for (const fragment of cookieHeader.split(';')) {
    const separator = fragment.indexOf('=');
    if (separator < 0) continue;
    if (fragment.slice(0, separator).trim() !== COOKIE_NAME) continue;
    try {
      return decodeURIComponent(fragment.slice(separator + 1).trim());
    } catch {
      return '';
    }
  }
  return '';
}

async function createSession(jogadorId, tipo, durationSeconds) {
  const token = crypto.randomBytes(32).toString('base64url');
  const expiresAt = new Date(Date.now() + durationSeconds * 1000);
  await SessaoJogadorSite.create({ tokenHash: hashToken(token), jogador: jogadorId, tipo, expiresAt });
  return { token, expiresAt };
}

async function readSiteSession(req) {
  const token = cookieValue(req);
  if (!token || token.length > 256) return null;
  const session = await SessaoJogadorSite.findOne({
    tokenHash: hashToken(token),
    tipo: 'site',
    expiresAt: { $gt: new Date() }
  }).populate('jogador');
  return session?.jogador || null;
}

async function issueSiteCookie(res, jogadorId) {
  const session = await createSession(jogadorId, 'site', SITE_SESSION_SECONDS);
  res.set('Set-Cookie', `${COOKIE_NAME}=${encodeURIComponent(session.token)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${SITE_SESSION_SECONDS}${secureCookies() ? '; Secure' : ''}`);
  return session;
}

async function revokeSiteSession(req) {
  const token = cookieValue(req);
  if (!token || token.length > 256) return;
  const session = await SessaoJogadorSite.findOne({ tokenHash: hashToken(token), tipo: 'site' }).select('jogador').lean();
  if (!session) return;
  await SessaoJogadorSite.deleteMany({ jogador: session.jogador, tipo: 'jogo' });
  await SessaoJogadorSite.deleteOne({ tokenHash: hashToken(token), tipo: 'site' });
}

async function setPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = await scrypt(password, salt, 64);
  return { senhaSalt: salt, senhaHash: hash.toString('hex') };
}

async function verifyPassword(password, salt, expectedHex) {
  const expected = Buffer.from(expectedHex || '', 'hex');
  if (!salt || expected.length !== 64) return false;
  const actual = await scrypt(password, salt, expected.length);
  return crypto.timingSafeEqual(actual, expected);
}

function getBearerToken(req) {
  const match = /^Bearer\s+([A-Za-z0-9_-]{32,256})$/i.exec(req.get('Authorization') || '');
  return match ? match[1] : '';
}

async function readGameSession(req) {
  const token = getBearerToken(req);
  if (!token) return null;
  const session = await SessaoJogadorSite.findOne({
    tokenHash: hashToken(token),
    tipo: 'jogo',
    expiresAt: { $gt: new Date() }
  }).populate('jogador');
  return session?.jogador || null;
}

module.exports = {
  COOKIE_NAME,
  GAME_SESSION_SECONDS,
  hashToken,
  issueSiteCookie,
  readSiteSession,
  readGameSession,
  createSession,
  revokeSiteSession,
  setPassword,
  verifyPassword,
  resumoJogador
};
