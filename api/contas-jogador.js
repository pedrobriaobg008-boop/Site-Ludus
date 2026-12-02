const express = require('express');
const JogadorSite = require('../models/jogador-site');
const { obterProgresso } = require('../helpers/player-progress');
const {
  GAME_SESSION_SECONDS,
  issueSiteCookie,
  readSiteSession,
  createSession,
  revokeSiteSession,
  setPassword,
  verifyPassword,
  resumoJogador
} = require('../helpers/player-auth');

const router = express.Router();
const LOGIN_PATTERN = /^[a-z0-9._-]{3,24}$/;

function limparTexto(value) {
  return typeof value === 'string'
    ? value.replace(/\s+/g, ' ').trim()
    : '';
}

function erroConta(res, status, mensagem) {
  return res.status(status).json({ erro: mensagem });
}

router.post('/cadastro', async (req, res) => {
  try {
    const nome = limparTexto(req.body?.nome);
    const login = limparTexto(req.body?.login).toLowerCase();
    const senha = typeof req.body?.senha === 'string' ? req.body.senha : '';
    if (!nome || nome.length > 32 || /[\u0000-\u001f\u007f]/.test(nome)
        || login.length > 24 || !LOGIN_PATTERN.test(login) || senha.length < 8 || senha.length > 128) {
      return erroConta(res, 400, 'Confira o apelido, o login e a senha (mínimo de 8 caracteres).');
    }

    const credenciais = await setPassword(senha);
    const jogador = await JogadorSite.create({ nome, login, ...credenciais });
    await issueSiteCookie(res, jogador._id);
    res.set('Cache-Control', 'no-store');
    return res.status(201).json({ usuario: resumoJogador(jogador, await obterProgresso(jogador._id)) });
  } catch (erro) {
    if (erro?.code === 11000) return erroConta(res, 409, 'Esse login já está em uso.');
    console.error('Falha ao criar conta de jogador:', erro);
    return erroConta(res, 500, 'Não foi possível criar a conta.');
  }
});

router.post('/login', async (req, res) => {
  try {
    const login = limparTexto(req.body?.login).toLowerCase();
    const senha = typeof req.body?.senha === 'string' ? req.body.senha : '';
    if (!LOGIN_PATTERN.test(login) || !senha || senha.length > 128) {
      return erroConta(res, 401, 'Login ou senha inválidos.');
    }

    const jogador = await JogadorSite.findOne({ login }).select('+senhaSalt +senhaHash');
    const senhaValida = jogador
      ? await verifyPassword(senha, jogador.senhaSalt, jogador.senhaHash)
      : false;
    if (!jogador || !senhaValida) return erroConta(res, 401, 'Login ou senha inválidos.');

    await issueSiteCookie(res, jogador._id);
    res.set('Cache-Control', 'no-store');
    return res.json({ usuario: resumoJogador(jogador, await obterProgresso(jogador._id)) });
  } catch (erro) {
    console.error('Falha ao autenticar jogador:', erro);
    return erroConta(res, 500, 'Não foi possível entrar.');
  }
});

router.get('/me', async (req, res) => {
  try {
    const jogador = await readSiteSession(req);
    res.set('Cache-Control', 'no-store');
    if (!jogador) return erroConta(res, 401, 'Sessão não encontrada.');
    return res.json({ usuario: resumoJogador(jogador, await obterProgresso(jogador._id)) });
  } catch (erro) {
    console.error('Falha ao consultar conta do jogador:', erro);
    return erroConta(res, 500, 'Não foi possível carregar a conta.');
  }
});

router.post('/logout', async (req, res) => {
  try {
    await revokeSiteSession(req);
    res.set('Set-Cookie', 'ludus_player_session=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0' + (process.env.COOKIE_SECURE === 'true' || (process.env.COOKIE_SECURE !== 'false' && process.env.NODE_ENV === 'production') ? '; Secure' : ''));
    res.set('Cache-Control', 'no-store');
    return res.json({ ok: true });
  } catch (erro) {
    console.error('Falha ao encerrar conta do jogador:', erro);
    return erroConta(res, 500, 'Não foi possível sair da conta.');
  }
});

router.post('/token-jogo', async (req, res) => {
  try {
    const jogador = await readSiteSession(req);
    res.set('Cache-Control', 'no-store');
    if (!jogador) return erroConta(res, 401, 'Entre na sua conta antes de abrir um jogo.');
    const session = await createSession(jogador._id, 'jogo', GAME_SESSION_SECONDS);
    return res.json({
      token: session.token,
      expiraEm: session.expiresAt.toISOString(),
      usuario: { id: String(jogador._id), nome: jogador.nome }
    });
  } catch (erro) {
    console.error('Falha ao criar sessão de jogo:', erro);
    return erroConta(res, 500, 'Não foi possível iniciar uma sessão de jogo.');
  }
});

module.exports = router;
