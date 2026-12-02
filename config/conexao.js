const mongoose = require('mongoose');
const JogadorSite = require('../models/jogador-site');
const SessaoJogadorSite = require('../models/sessao-jogador-site');
const ResultadoJogo = require('../models/resultado-jogo');
// As variáveis entregues pelo Docker têm prioridade sobre um .env empacotado.
require('dotenv').config();

const URL_MONGODB = process.env.MONGO_URI || process.env.MONGODB_URI;
let conexaoPromise = null;
let indicesPromise = null;

const garantirIndicesJogador = () => {
  if (!indicesPromise) {
    indicesPromise = Promise.all([JogadorSite.init(), SessaoJogadorSite.init(), ResultadoJogo.init()])
      .catch((erro) => {
        indicesPromise = null;
        throw erro;
      });
  }
  return indicesPromise;
};

const conectarMongoDB = async () => {
  if (mongoose.connection.readyState === 1) {
    await garantirIndicesJogador();
    return mongoose.connection;
  }

  if (conexaoPromise) {
    await conexaoPromise;
    await garantirIndicesJogador();
    return mongoose.connection;
  }

  try {
    if (!URL_MONGODB) {
      throw new Error('MONGODB_URI não está definida nas variáveis de ambiente');
    }

    conexaoPromise = mongoose.connect(URL_MONGODB, {
      dbName: 'ludus'
    });

    await conexaoPromise;
    await garantirIndicesJogador();
    console.log('✓ Conectado ao MongoDB (banco: ludus) com sucesso!');

    return mongoose.connection;
  } catch (erro) {
    conexaoPromise = null;
    console.error('✗ Erro ao conectar ao MongoDB:', erro.message);
    throw erro;
  }
};

module.exports = conectarMongoDB;
