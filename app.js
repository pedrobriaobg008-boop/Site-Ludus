require('dotenv').config();
const express = require('express');
const path = require('path');
const mongoose = require('mongoose');
const Jogo = require('./models/jogos');
const gameResolution = require('./helpers/game-resolution');
const Categoria = require('./models/categoria');
const equipe = require('./models/equipe');
const parceiros = require('./models/parceiros');
const ConteudoRelacionado = require('./models/conteudo-relacionado');
const EquipeFoto = require('./models/equipe-foto');
const contasJogadorApi = require('./api/contas-jogador');
const jogoApi = require('./api/jogo');
const { allowedGameOrigins } = require('./helpers/game-api-config');

const app = express();
app.set('trust proxy', 1);

const normalizarCategoria = (texto = '') => String(texto)
  .normalize('NFD')
  .replace(/[\u0300-\u036f]/g, '')
  .toLowerCase()
  .replace(/[^a-z0-9]+/g, '-')
  .replace(/^-+|-+$/g, '');

const embaralharItens = (itens = []) => {
  const copia = [...itens];

  for (let indice = copia.length - 1; indice > 0; indice -= 1) {
    const indiceAleatorio = Math.floor(Math.random() * (indice + 1));
    [copia[indice], copia[indiceAleatorio]] = [copia[indiceAleatorio], copia[indice]];
  }

  return copia;
};

const rotacaoDestaquesHome = {
  assinatura: '',
  filaIds: []
};

const selecionarDestaquesRotativos = (jogos = [], limite = 4) => {
  if (jogos.length <= limite) {
    return jogos.slice(0, limite);
  }

  const idsDisponiveis = jogos.map((jogo) => String(jogo._id));
  const assinaturaAtual = idsDisponiveis.join('|');

  if (rotacaoDestaquesHome.assinatura !== assinaturaAtual) {
    rotacaoDestaquesHome.assinatura = assinaturaAtual;
    rotacaoDestaquesHome.filaIds = embaralharItens(idsDisponiveis);
  }

  const jogosPorId = new Map(jogos.map((jogo) => [String(jogo._id), jogo]));
  const idsSelecionados = [];

  while (idsSelecionados.length < limite) {
    if (rotacaoDestaquesHome.filaIds.length === 0) {
      const idsRestantes = idsDisponiveis.filter((id) => !idsSelecionados.includes(id));
      rotacaoDestaquesHome.filaIds = embaralharItens(
        idsRestantes.length > 0 ? idsRestantes : idsDisponiveis
      );
    }

    const proximoId = rotacaoDestaquesHome.filaIds.shift();

    if (!proximoId || idsSelecionados.includes(proximoId) || !jogosPorId.has(proximoId)) {
      continue;
    }

    idsSelecionados.push(proximoId);
  }

  return idsSelecionados
    .map((id) => jogosPorId.get(id))
    .filter(Boolean);
};

const obterSecaoAtual = (caminho = '/') => {
  if (caminho.startsWith('/jogo/')) return '/jogos';
  const secoes = ['/', '/jogos', '/artigos', '/projeto', '/equipe', '/parceiros', '/contato'];
  return secoes.includes(caminho) ? caminho : '';
};

const adminArtigosUrl = process.env.ADMIN_ARTIGOS_URL || '/admin';
const inicializarEquipeNoBanco = async () => {
  if (mongoose.connection.readyState !== 1) return null;
  const colecao = mongoose.connection.db.collection('equipes');
  const existente = await colecao.findOne({});
  if (existente) return existente;
  const { _id, ...dadosIniciais } = equipe;
  await colecao.insertOne(dadosIniciais);
  return colecao.findOne({});
};

// Middleware
app.use(express.static(path.join(__dirname, 'public')));
app.use(express.json({ limit: '32kb' }));
// Builds enviados pelo painel ficam em um volume compartilhado com o admin.
// Em desenvolvimento, sem a variável, o diretório continua dentro de public.
app.use('/jogos-publicados', express.static(process.env.GAME_PUBLIC_DIR || path.join(__dirname, 'public', 'jogos-publicados')));
app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));

app.use((req, res, next) => {
  res.locals.currentSection = obterSecaoAtual(req.path);
  next();
});

// Rotas
app.get('/', async (req, res) => {
  try {
    const jogosRecentes = await Jogo.find({ ativo: { $ne: false } })
      .sort({ createdAt: -1, _id: -1 })
      .limit(12)
      .populate('categorias')
      .lean();

    const jogosDestaque = selecionarDestaquesRotativos(jogosRecentes, 4);

    res.render('index', { jogosDestaque });
  } catch (erro) {
    console.error('Erro ao buscar jogos em destaque:', erro);
    res.render('index', { jogosDestaque: [] });
  }
});

app.get('/projeto', (req, res) => {
  res.render('projeto');
});

app.get('/jogos', async (req, res) => {
  try {
    const [jogos, categoriasDoBanco] = await Promise.all([
      Jogo.find({ ativo: { $ne: false } }).populate('categorias'),
      Categoria.find({}, { nome: 1 }).sort({ nome: 1 }).lean()
    ]);

    const categoriasExtras = new Set();

    jogos.forEach((jogo) => {
      if (!Array.isArray(jogo.categorias)) {
        return;
      }

      jogo.categorias.forEach((categoria) => {
        if (categoria?.nome) {
          categoriasExtras.add(categoria.nome);
        } else if (typeof categoria === 'string' && !/^[a-f0-9]{24}$/i.test(categoria)) {
          categoriasExtras.add(categoria);
        }
      });
    });

    const nomesCategorias = [
      ...new Set([
        ...categoriasDoBanco.map((categoria) => categoria.nome).filter(Boolean),
        ...categoriasExtras
      ])
    ].sort((a, b) => a.localeCompare(b, 'pt-BR', { sensitivity: 'base' }));

    const categorias = nomesCategorias
      .map((nome) => ({
        nome,
        slug: normalizarCategoria(nome)
      }))
      .filter((categoria) => categoria.slug);

    res.render('jogos', { jogos, categorias });
  } catch (erro) {
    console.error('Erro ao buscar jogos:', erro);
    res.render('jogos', { jogos: [], categorias: [] });
  }
});

app.get('/api/categorias', async (req, res) => {
  try {
    const categorias = await Categoria.find({}, { nome: 1, descricao: 1 })
      .sort({ nome: 1 })
      .lean();

    res.json(categorias);
  } catch (erro) {
    console.error('Erro ao buscar categorias:', erro);
    res.status(500).json({ erro: 'Falha ao buscar categorias' });
  }
});

app.use('/api/conta', contasJogadorApi);
app.use('/api/jogo', jogoApi);

app.get('/artigos', async (req, res) => {
  try {
    const [conteudos, jogos] = await Promise.all([
      ConteudoRelacionado.find().sort({ data_postagem: -1, createdAt: -1, _id: -1 }).lean(),
      Jogo.find({ ativo: { $ne: false } }).populate('categorias').lean()
    ]);

    const jogosPorId = new Map(jogos.map((jogo) => [String(jogo._id), jogo]));
    const artigos = conteudos.map((conteudo) => {
      const idsJogos = Array.isArray(conteudo.jogos) ? conteudo.jogos.map((id) => String(id)) : [];
      const jogosRelacionados = idsJogos
        .map((id) => jogosPorId.get(id))
        .filter(Boolean);

      return {
        ...conteudo,
        jogosRelacionados,
        ano: (conteudo.data_postagem || conteudo.createdAt) ? new Date(conteudo.data_postagem || conteudo.createdAt).getFullYear() : null,
        temArquivo: Boolean(conteudo.pdf_url || conteudo.pdf_id || conteudo.pdf),
        temLink: Boolean(conteudo.link_externo)
      };
    });

    const anos = [...new Set(artigos.map((artigo) => artigo.ano).filter(Boolean))]
      .sort((a, b) => b - a);
    const tipos = [...new Set(artigos.map((artigo) => artigo.tipo || 'Artigo').filter(Boolean))]
      .sort((a, b) => a.localeCompare(b, 'pt-BR', { sensitivity: 'base' }));
    res.render('artigos', {
      artigos,
      jogos,
      anos,
      tipos
    });
  } catch (erro) {
    console.error('Erro ao buscar artigos:', erro);
    res.render('artigos', {
      artigos: [],
      jogos: [],
      anos: [],
      tipos: []
    });
  }
});

app.get('/equipe', async (_req, res) => {
  try {
    const equipePublica = await inicializarEquipeNoBanco();
    res.render('equipe', { equipe: equipePublica || equipe });
  } catch (erro) {
    console.error('Erro ao buscar equipe:', erro);
    res.render('equipe', { equipe });
  }
});

app.get('/equipe/foto/:id', async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) return res.sendStatus(404);
    const foto = await EquipeFoto.findById(req.params.id).lean();
    if (!foto) return res.sendStatus(404);
    res.set('Cache-Control', 'public, max-age=31536000, immutable');
    const dadosImagem = Buffer.isBuffer(foto.dados) ? foto.dados : Buffer.from(foto.dados?.buffer || foto.dados);
    res.type(foto.mimeType).send(dadosImagem);
  } catch (erro) {
    console.error('Erro ao carregar foto da equipe:', erro);
    res.sendStatus(404);
  }
});

app.get('/parceiros', (req, res) => {
  res.render('parceiros', { parceiros });
});

app.get('/jogo/:id', async (req, res) => {
  try {
    const jogo = await Jogo.findOne({ _id: req.params.id, ativo: { $ne: false } }).populate('categorias');

    if (!jogo) {
      return res.status(404).send('Jogo nao encontrado');
    }

    const jogosPossiveis = [String(jogo._id), jogo._id];
    const [jogosRelacionados, conteudosRelacionados] = await Promise.all([
      Jogo.find({
        _id: { $ne: jogo._id },
        ativo: { $ne: false }
      }).limit(3).populate('categorias'),
      ConteudoRelacionado.find({
        jogos: { $in: jogosPossiveis }
      }).sort({ data_postagem: -1, createdAt: -1 }).lean()
    ]);

    res.render('jogo-detalhes', {
      gameResolution: gameResolution(jogo),
      jogo,
      gameOrigin: (() => {
        try {
          const url = new URL(jogo.link_jogar, `${req.protocol}://${req.get('host')}`);
          return allowedGameOrigins.includes(url.origin) ? url.origin : '';
        } catch {
          return '';
        }
      })(),
      gameSessionEnabled: (() => {
        try {
          const url = new URL(jogo.link_jogar, `${req.protocol}://${req.get('host')}`);
          return allowedGameOrigins.includes(url.origin);
        } catch {
          return false;
        }
      })(),
      jogosRelacionados,
      conteudosRelacionados,
      adminArtigosUrl
    });
  } catch (erro) {
    console.error('Erro ao buscar jogo:', erro);
    res.status(404).send('Jogo nao encontrado');
  }
});

// Rota pública para servir PDF de conteúdo relacionado
app.get('/conteudo/pdf/:id', async (req, res) => {
  try {
    const { id } = req.params;

    // Tenta encontrar um documento de conteúdo pelo _id
    let conteudo = null;
    if (/^[a-fA-F0-9]{24}$/.test(id)) {
      conteudo = await ConteudoRelacionado.findById(id).lean();
    }

    // Se existir e tiver pdf_url público, redireciona para ele
    if (conteudo && conteudo.pdf_url) {
      return res.redirect(conteudo.pdf_url);
    }

    // Se o PDF estiver embutido no documento (buffer), serve diretamente
    if (conteudo && conteudo.pdf && conteudo.pdf.length) {
      const buffer = Buffer.from(conteudo.pdf.buffer || conteudo.pdf);
      res.setHeader('Content-Type', conteudo.pdf_mime || 'application/pdf');
      res.setHeader('Content-Disposition', `inline; filename="${(conteudo.titulo || 'conteudo').replace(/\"/g, '')}.pdf"`);
      return res.send(buffer);
    }

    // Caso tenha pdf_id no documento, stream via GridFS
    const pdfId = (conteudo && conteudo.pdf_id) ? conteudo.pdf_id : id;

    if (!/^[a-fA-F0-9]{24}$/.test(String(pdfId))) {
      return res.status(404).send('PDF não encontrado');
    }

    const db = mongoose.connection.db;
    if (!db) return res.status(500).send('Conexão ao banco não disponível');

    const bucket = new mongoose.mongo.GridFSBucket(db);
    const objectId = new mongoose.Types.ObjectId(String(pdfId));

    res.setHeader('Content-Type', 'application/pdf');
    const downloadStream = bucket.openDownloadStream(objectId);

    downloadStream.on('error', (err) => {
      console.error('Erro ao fazer stream do PDF:', err.message);
      res.status(404).send('Arquivo não encontrado');
    });

    downloadStream.pipe(res);
  } catch (erro) {
    console.error('Erro na rota /conteudo/pdf/:id', erro);
    res.status(500).send('Erro ao servir o PDF');
  }
});

app.get('/contato', (req, res) => {
  res.render('contato');
});

app.use((erro, req, res, next) => {
  if (res.headersSent) return next(erro);
  if (req.path.startsWith('/api/')) {
    const status = Number.isInteger(erro.status) && erro.status >= 400 ? erro.status : 500;
    const mensagem = status === 413
      ? 'Corpo da requisição muito grande.'
      : status < 500 ? 'Requisição inválida.' : 'Falha interna.';
    return res.status(status).json({ erro: mensagem });
  }
  return next(erro);
});

module.exports = app;
