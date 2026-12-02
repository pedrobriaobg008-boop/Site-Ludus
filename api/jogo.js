const express = require('express');
const ResultadoJogo = require('../models/resultado-jogo');
const { readGameSession, resumoJogador } = require('../helpers/player-auth');
const { obterProgresso } = require('../helpers/player-progress');
const { allowedGameOrigins, gameXpRules, normalizeId, jogoCorresponde } = require('../helpers/game-api-config');
const Jogo = require('../models/jogos');

const router = express.Router();

router.use((req, res, next) => {
  const origin = req.get('Origin');
  res.vary('Origin');

  if (!origin || !allowedGameOrigins.includes(origin)) {
    return res.status(403).json({ erro: 'Origem do jogo não autorizada.' });
  }

  res.set('Access-Control-Allow-Origin', origin);
  res.set('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.set('Access-Control-Allow-Headers', 'Authorization, Content-Type');
  res.set('Access-Control-Max-Age', '600');
  res.set('Cache-Control', 'no-store');

  if (req.method === 'OPTIONS') return res.sendStatus(204);
  return next();
});

async function exigirSessao(req, res, next) {
  try {
    const jogador = await readGameSession(req);
    if (!jogador) return res.status(401).json({ erro: 'Token inválido ou expirado.' });
    req.jogadorAutenticado = jogador;
    return next();
  } catch (erro) {
    console.error('Falha ao validar sessão de jogo:', erro);
    return res.status(500).json({ erro: 'Não foi possível validar a sessão.' });
  }
}

router.post('/sessao', exigirSessao, async (req, res) => {
  try {
    const progresso = await obterProgresso(req.jogadorAutenticado._id);
    return res.json({ valido: true, usuario: resumoJogador(req.jogadorAutenticado, progresso) });
  } catch (erro) {
    console.error('Falha ao consultar progresso da sessão:', erro);
    return res.status(500).json({ erro: 'Não foi possível consultar o progresso.' });
  }
});

router.get('/progresso', exigirSessao, async (req, res) => {
  try {
    return res.json(await obterProgresso(req.jogadorAutenticado._id));
  } catch (erro) {
    console.error('Falha ao recuperar progresso do jogador:', erro);
    return res.status(500).json({ erro: 'Não foi possível consultar o progresso.' });
  }
});

router.post('/xp', exigirSessao, async (req, res) => {
  const body = req.body || {};
  const resultadoId = typeof body.resultadoId === 'string' ? body.resultadoId.trim() : '';
  const jogoId = normalizeId(body.jogoId);
  const fase = typeof body.fase === 'string' ? body.fase.trim() : '';
  const faseKey = normalizeId(fase);
  const estrelas = body.estrelas;
  const tempoSegundos = body.tempoSegundos;
  const perStar = gameXpRules[jogoId]?.[faseKey];

  if (!/^[A-Za-z0-9._:-]{8,128}$/.test(resultadoId)
      || !jogoId
      || !fase || fase.length > 80 || !faseKey
      || !Number.isInteger(estrelas) || estrelas < 0 || estrelas > 3
      || !Number.isInteger(tempoSegundos) || tempoSegundos < 0 || tempoSegundos > 86400
      || (body.xpGanho !== undefined && (!Number.isFinite(Number(body.xpGanho)) || Number(body.xpGanho) < 0))
      || perStar === undefined) {
    return res.status(400).json({ erro: 'Parâmetros inválidos ou jogo/fase não configurados.' });
  }

  try {
    const jogos = await Jogo.find({ ativo: { $ne: false } })
      .select('nome identificacao_unity link_jogar')
      .lean();
    if (!jogos.some(jogo => jogoCorresponde(jogo, jogoId))) {
      return res.status(400).json({ erro: 'Jogo não cadastrado ou inativo.' });
    }

    const jogadorId = req.jogadorAutenticado._id;
    const xpPermitido = perStar * estrelas;
    await ResultadoJogo.create({
      resultadoId,
      jogador: jogadorId,
      jogoId,
      faseKey,
      fase,
      estrelas,
      xpGanho: xpPermitido
    });
    return res.json(await obterProgresso(jogadorId));
  } catch (erro) {
    if (erro?.code === 11000) {
      try {
        return res.json(await obterProgresso(req.jogadorAutenticado._id));
      } catch (erroProgresso) {
        console.error('Falha ao recuperar resultado repetido:', erroProgresso);
        return res.status(500).json({ erro: 'Não foi possível consultar o progresso.' });
      }
    }
    console.error('Falha ao registrar XP do jogo:', erro);
    return res.status(500).json({ erro: 'Não foi possível registrar o resultado.' });
  }
});

module.exports = router;
