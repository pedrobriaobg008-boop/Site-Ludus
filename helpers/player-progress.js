const ResultadoJogo = require('../models/resultado-jogo');
const RANKS = [
  { nome: 'Bronze', xp: 0 },
  { nome: 'Prata', xp: 1500 },
  { nome: 'Ouro', xp: 4000 },
  { nome: 'Platina', xp: 8000 },
  { nome: 'Diamante', xp: 14000 },
  { nome: 'Mestre', xp: 22000 }
];

function montarProgresso(resultados) {
  const xpTotal = resultados.reduce((total, resultado) => total + resultado.xpGanho, 0);
  const rank = RANKS.reduce((atual, candidato) => xpTotal >= candidato.xp ? candidato : atual, RANKS[0]);
  const fases = {};
  for (const resultado of resultados) {
    fases[resultado.faseKey] = { estrelas: resultado.estrelas };
  }
  return {
    xpTotal,
    nivel: Math.floor(xpTotal / 500) + 1,
    patente: rank.nome,
    fases
  };
}

async function obterProgresso(jogadorId) {
  const resultados = await ResultadoJogo.find({ jogador: jogadorId })
    .select('faseKey estrelas xpGanho createdAt')
    .sort({ createdAt: 1, _id: 1 })
    .lean();
  return montarProgresso(resultados);
}

module.exports = { obterProgresso, montarProgresso };
