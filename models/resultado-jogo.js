const mongoose = require('mongoose');

const resultadoJogoSchema = new mongoose.Schema({
  resultadoId: { type: String, required: true, unique: true },
  jogador: { type: mongoose.Schema.Types.ObjectId, ref: 'JogadorSite', required: true },
  jogoId: { type: String, required: true },
  faseKey: { type: String, required: true },
  fase: { type: String, required: true },
  estrelas: { type: Number, required: true, min: 0, max: 3 },
  xpGanho: { type: Number, required: true, min: 0 },
  createdAt: { type: Date, default: Date.now }
}, { collection: 'resultados_jogo_site' });

resultadoJogoSchema.index({ jogador: 1, jogoId: 1, faseKey: 1 }, { unique: true });

module.exports = mongoose.models.ResultadoJogo || mongoose.model('ResultadoJogo', resultadoJogoSchema);
