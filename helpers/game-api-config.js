const DEFAULT_ORIGINS = ['https://www.maisludus.com.br'];
const DEFAULT_XP_RULES = { arrastea: { frutas: 50 } };

function normalizeId(value) {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
}

function readAllowedOrigins(value = process.env.GAME_ALLOWED_ORIGINS) {
  const entries = (value ? value.split(',') : DEFAULT_ORIGINS).map(entry => entry.trim()).filter(Boolean);
  if (!entries.length) throw new Error('GAME_ALLOWED_ORIGINS precisa conter ao menos uma origem exata');
  return [...new Set(entries.map(entry => {
    if (entry === '*') throw new Error('GAME_ALLOWED_ORIGINS não aceita a origem *');
    let url;
    try {
      url = new URL(entry);
    } catch {
      throw new Error(`Origem inválida em GAME_ALLOWED_ORIGINS: ${entry}`);
    }
    if (!['https:', 'http:'].includes(url.protocol) || url.origin !== entry.replace(/\/$/, '')) {
      throw new Error(`Informe somente a origem exata em GAME_ALLOWED_ORIGINS: ${entry}`);
    }
    if (url.protocol !== 'https:' && !['localhost', '127.0.0.1'].includes(url.hostname)) {
      throw new Error(`Use HTTPS para origens WebGL em GAME_ALLOWED_ORIGINS: ${entry}`);
    }
    return url.origin;
  }))];
}

function readXpRules(value = process.env.GAME_XP_RULES_JSON) {
  let source = DEFAULT_XP_RULES;
  if (value) {
    try {
      source = JSON.parse(value);
    } catch {
      throw new Error('GAME_XP_RULES_JSON precisa ser um objeto JSON válido');
    }
  }
  if (!source || typeof source !== 'object' || Array.isArray(source)) {
    throw new Error('GAME_XP_RULES_JSON precisa mapear jogo e fase');
  }

  const rules = {};
  for (const [gameKey, phases] of Object.entries(source)) {
    const gameId = normalizeId(gameKey);
    if (!gameId || !phases || typeof phases !== 'object' || Array.isArray(phases)) continue;
    rules[gameId] = {};
    for (const [phaseName, xpPerStar] of Object.entries(phases)) {
      const phaseKey = normalizeId(phaseName);
      const amount = Number(xpPerStar);
      if (!phaseKey || !Number.isInteger(amount) || amount < 0 || amount > 1000) {
        throw new Error(`Regra de XP inválida para ${gameId}/${phaseName}`);
      }
      rules[gameId][phaseKey] = amount;
    }
  }
  return rules;
}

const allowedGameOrigins = readAllowedOrigins();
const gameXpRules = readXpRules();

function jogoCorresponde(jogo, gameId) {
  const candidatos = [jogo.identificacao_unity, jogo.nome];
  try {
    const url = new URL(jogo.link_jogar);
    candidatos.push(...url.pathname.split('/').filter(Boolean));
  } catch {
    // Builds locais podem ter um caminho relativo.
    candidatos.push(...String(jogo.link_jogar || '').split('/').filter(Boolean));
  }
  return candidatos.some(candidato => normalizeId(candidato) === gameId);
}

module.exports = { allowedGameOrigins, gameXpRules, normalizeId, jogoCorresponde };
