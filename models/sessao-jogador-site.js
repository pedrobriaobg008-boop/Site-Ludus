const mongoose = require('mongoose');

const sessaoJogadorSiteSchema = new mongoose.Schema({
  tokenHash: { type: String, required: true, unique: true },
  jogador: { type: mongoose.Schema.Types.ObjectId, ref: 'JogadorSite', required: true, index: true },
  tipo: { type: String, enum: ['site', 'jogo'], required: true },
  expiresAt: { type: Date, required: true, index: { expires: 0 } },
  createdAt: { type: Date, default: Date.now }
}, { collection: 'sessoes_jogador_site' });

module.exports = mongoose.models.SessaoJogadorSite || mongoose.model('SessaoJogadorSite', sessaoJogadorSiteSchema);
