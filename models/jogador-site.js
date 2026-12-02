const mongoose = require('mongoose');

const jogadorSiteSchema = new mongoose.Schema({
  login: { type: String, required: true, unique: true },
  nome: { type: String, required: true, maxlength: 32 },
  senhaSalt: { type: String, required: true, select: false },
  senhaHash: { type: String, required: true, select: false },
  createdAt: { type: Date, default: Date.now }
}, { collection: 'jogadores_site' });

module.exports = mongoose.models.JogadorSite || mongoose.model('JogadorSite', jogadorSiteSchema);
