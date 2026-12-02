# Site +LUDUS

Site da plataforma de jogos educacionais acessíveis para crianças autistas.

## 📋 Requisitos

- Node.js 20+
- npm ou yarn

## 🚀 Instalação e Uso

1. **Instale as dependências:**
```bash
npm install
```

2. **Inicie o servidor:**
```bash
npm start
```

Para desenvolvimento com auto-reload:
```bash
npm run dev
```

3. **Acesse o site:**
Abra o navegador e acesse `http://localhost:3000`

## 📁 Estrutura do Projeto

```
├── index.js              # Arquivo principal do servidor
├── package.json          # Dependências do projeto
├── public/               # Arquivos estáticos
│   ├── logo-ludus.png   # Logo do projeto
│   └── styles/          # Arquivos CSS
│       └── style.css    # Estilos principais
├── views/               # Templates EJS
│   └── index.ejs       # Página inicial
├── api/                # Rotas de API (futuro)
├── config/             # Configurações (futuro)
└── models/             # Modelos de dados (futuro)
```

## 🎨 Cores Principais

- **Rosa/Magenta:** #E91E8C
- **Azul:** #00A3E0
- **Roxo:** #7B3FF2
- **Fundo Claro:** #E8F4F8

## Contas de jogadores e API dos jogos

O backend deste site é a fonte das contas de jogadores. Cada conta usa apelido,
login e senha; a senha fica armazenada somente como derivação scrypt com salt.
O perfil da navbar mostra o XP persistido e as patentes. A sessão do site usa
cookie `HttpOnly` por até 7 dias. Não há recuperação de senha por e-mail.

O site emite um token opaco de jogo com validade de 15 minutos e o envia ao iframe
por `postMessage` com a origem exata cadastrada. O jogo usa esse token no header
`Authorization: Bearer <token>` nestes endpoints:

- `POST /api/jogo/sessao`
- `POST /api/jogo/xp`
- `GET /api/jogo/progresso`

Os endpoints de jogo exigem `Origin` presente na allowlist. Configure
`GAME_ALLOWED_ORIGINS` com as origens HTTPS exatas dos builds WebGL, separadas por
vírgula. O padrão é `https://www.maisludus.com.br`; `*` é rejeitado. Builds em
outro domínio não recebem token até sua origem ser adicionada à configuração.

As regras de XP vêm de `GAME_XP_RULES_JSON`, um mapa de jogo → fase → XP por
estrela. O padrão inclui `arrastea/frutas = 50 XP por estrela`; a API limita a
pontuação a 3 estrelas, valida jogo/fase e ignora o XP informado pelo cliente.
Cada resultado é guardado com `resultadoId` globalmente único e uma fase só pode
gerar XP uma vez por conta. Cadastre as regras reais de cada build antes de
habilitar a pontuação correspondente.

Em Docker local via HTTP, `COOKIE_SECURE=false` permite a sessão do perfil. Em
produção HTTPS, use `COOKIE_SECURE=true`.

O painel administrativo usa uma coleção separada de contas institucionais. O
campo `senha_visivel` foi removido do modelo; ao iniciar, o painel apaga esse
campo legado dos jogadores existentes. As respostas da API não incluem hash ou
senha. O último jogo aberto continua somente no navegador.

## 📝 Licença

MIT
