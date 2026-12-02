(() => {
    const panel = document.querySelector('[data-profile-panel]');
    const toggle = document.querySelector('[data-profile-toggle]');
    if (!panel || !toggle || panel.dataset.profileReady) return;
    panel.dataset.profileReady = 'true';

    const lastGameStorageKey = 'ludus.profile.last-game.v1';
    const loginForm = panel.querySelector('[data-profile-login-form]');
    const registerForm = panel.querySelector('[data-profile-register-form]');
    const loginView = panel.querySelector('[data-profile-login-view]');
    const registerView = panel.querySelector('[data-profile-register-view]');
    const loginInput = panel.querySelector('#profile-login');
    const errorMessage = panel.querySelector('[data-profile-error]');
    const navAvatar = toggle.querySelector('[data-profile-nav-avatar]');
    const guestAvatar = navAvatar ? Array.from(navAvatar.childNodes, node => node.cloneNode(true)) : [];
    const numberFormat = new Intl.NumberFormat('pt-BR');
    const ranks = [
        { name: 'Bronze', image: 'bronze', xp: 0, title: 'Primeiros passos' },
        { name: 'Prata', image: 'prata', xp: 1500, title: 'Explorador curioso' },
        { name: 'Ouro', image: 'ouro', xp: 4000, title: 'Mente brilhante' },
        { name: 'Platina', image: 'platina', xp: 8000, title: 'Grande descobridor' },
        { name: 'Diamante', image: 'diamante', xp: 14000, title: 'Estrela do conhecimento' },
        { name: 'Mestre', image: 'mestre', xp: 22000, title: 'Mestre do saber' }
    ];
    let account = null;
    let lastGame = readLastGame();
    let positionPending = false;

    function cleanText(value, max = 140) {
        return typeof value === 'string' ? value.replace(/\s+/g, ' ').trim().slice(0, max) : '';
    }

    function safeUrl(value, sameOrigin = false) {
        if (typeof value !== 'string' || !value.trim() || value.length > 2048) return null;
        try {
            const url = new URL(value, window.location.origin);
            if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) return null;
            if (sameOrigin && url.origin !== window.location.origin) return null;
            return sameOrigin ? `${url.pathname}${url.search}${url.hash}` : url.href;
        } catch {
            return null;
        }
    }

    function cleanLastGame(value) {
        if (!value || typeof value !== 'object') return null;
        const name = cleanText(value.name);
        const url = safeUrl(value.url, true);
        if (!name || !url || !/^\/jogo\/[^/?#]+(?:[?#]|$)/.test(url)) return null;
        return { name, url, image: safeUrl(value.image) || '/missaoverde.png' };
    }

    function readLastGame() {
        try {
            return cleanLastGame(JSON.parse(localStorage.getItem(lastGameStorageKey)));
        } catch {
            return null;
        }
    }

    function rememberLastGame(value) {
        const game = cleanLastGame(value);
        if (!game) return;
        lastGame = game;
        try {
            localStorage.setItem(lastGameStorageKey, JSON.stringify(game));
        } catch {
            // The last game is only a convenience; saved progress is kept by the server.
        }
        render();
    }

    function showFeedback(message = '') {
        if (!errorMessage) return;
        errorMessage.textContent = message;
        errorMessage.hidden = !message;
    }

    function setText(selector, value) {
        const element = panel.querySelector(selector);
        if (element) element.textContent = value;
    }

    function getRank(xp) {
        return ranks.reduce((current, candidate) => xp >= candidate.xp ? candidate : current, ranks[0]);
    }

    function render() {
        const signedIn = Boolean(account);
        panel.querySelector('[data-profile-guest]')?.toggleAttribute('hidden', signedIn);
        panel.querySelector('[data-profile-member]')?.toggleAttribute('hidden', !signedIn);
        setText('[data-profile-nav-name]', signedIn ? account.nome.split(' ')[0] : 'Meu perfil');
        setText('[data-profile-nav-detail]', signedIn ? `Nível ${numberFormat.format(account.nivel)} · ${account.patente}` : 'Entrar');
        toggle.setAttribute('aria-label', signedIn ? `Abrir perfil de ${account.nome}` : 'Abrir meu perfil');

        if (!signedIn) {
            if (navAvatar) navAvatar.replaceChildren(...guestAvatar.map(node => node.cloneNode(true)));
            return;
        }

        const names = account.nome.split(' ');
        const initials = [names[0], names.length > 1 ? names[names.length - 1] : '']
            .map(name => Array.from(name)[0] || '').join('').toLocaleUpperCase('pt-BR');
        const xp = Math.max(0, Number(account.xpTotal) || 0);
        const rank = getRank(xp);
        const nextRank = ranks[ranks.indexOf(rank) + 1];
        if (navAvatar) navAvatar.textContent = initials;
        setText('[data-profile-name]', account.nome);
        setText('[data-profile-avatar]', initials);
        setText('[data-profile-level]', numberFormat.format(account.nivel));
        setText('[data-profile-xp]', numberFormat.format(xp));
        setText('[data-profile-rank]', rank.name);
        setText('[data-profile-rank-title]', rank.title);

        const rankImage = panel.querySelector('[data-profile-rank-image]');
        if (rankImage) {
            rankImage.src = `/images/ranks/${rank.image}.svg`;
            rankImage.alt = `Emblema da patente ${rank.name}`;
        }
        const progress = panel.querySelector('[data-profile-rank-progress]');
        if (progress) {
            progress.max = 100;
            progress.value = nextRank ? Math.round((xp - rank.xp) / (nextRank.xp - rank.xp) * 100) : 100;
            progress.textContent = `${progress.value}%`;
            progress.setAttribute('aria-label', nextRank ? `Progresso para ${nextRank.name}` : 'Patente máxima alcançada');
        }
        setText('[data-profile-next-rank]', nextRank ? `Próxima patente: ${nextRank.name}` : 'Patente máxima alcançada');
        setText('[data-profile-progress-text]', nextRank
            ? `Faltam ${numberFormat.format(nextRank.xp - xp)} XP para ${nextRank.name}`
            : 'Você chegou ao topo!');

        setText('[data-profile-last-game]', lastGame?.name || 'Nenhum jogo aberto ainda');
        setText('[data-profile-last-game-note]', lastGame ? 'Seu último jogo neste navegador' : 'Escolha um jogo para começar');
        const image = panel.querySelector('[data-profile-last-game-image]');
        if (image) {
            image.src = lastGame?.image || '/missaoverde.png';
            image.alt = '';
        }
        const link = panel.querySelector('[data-profile-last-game-link]');
        if (link) {
            link.href = lastGame?.url || '/jogos';
            setText('[data-profile-last-game-action]', lastGame ? 'Jogar novamente' : 'Explorar jogos');
        }
    }

    async function requestJson(url, options = {}) {
        const response = await fetch(url, {
            credentials: 'same-origin',
            ...options,
            headers: { 'Content-Type': 'application/json', ...(options.headers || {}) }
        });
        const data = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(data.erro || 'Não foi possível concluir o pedido.');
        return data;
    }

    function setAccount(user) {
        account = user && typeof user.nome === 'string' ? user : null;
        showFeedback('');
        render();
        if (account) window.dispatchEvent(new Event('ludus:account-ready'));
    }

    function setFormMode(mode) {
        const registration = mode === 'register';
        loginView?.toggleAttribute('hidden', registration);
        registerView?.toggleAttribute('hidden', !registration);
        showFeedback('');
        (registration ? registerForm?.querySelector('input') : loginInput)?.focus();
    }

    loginForm?.addEventListener('submit', async event => {
        event.preventDefault();
        const values = new FormData(loginForm);
        const submit = loginForm.querySelector('[type="submit"]');
        submit.disabled = true;
        try {
            const data = await requestJson('/api/conta/login', {
                method: 'POST',
                body: JSON.stringify({ login: values.get('login'), senha: values.get('senha') })
            });
            setAccount(data.usuario);
            loginForm.reset();
            closePanel(false);
        } catch (error) {
            showFeedback(error.message);
        } finally {
            submit.disabled = false;
        }
    });

    registerForm?.addEventListener('submit', async event => {
        event.preventDefault();
        const values = new FormData(registerForm);
        const submit = registerForm.querySelector('[type="submit"]');
        submit.disabled = true;
        try {
            const data = await requestJson('/api/conta/cadastro', {
                method: 'POST',
                body: JSON.stringify({ nome: values.get('nome'), login: values.get('login'), senha: values.get('senha') })
            });
            setAccount(data.usuario);
            registerForm.reset();
            closePanel(false);
        } catch (error) {
            showFeedback(error.message);
        } finally {
            submit.disabled = false;
        }
    });

    panel.querySelector('[data-profile-show-register]')?.addEventListener('click', () => setFormMode('register'));
    panel.querySelector('[data-profile-show-login]')?.addEventListener('click', () => setFormMode('login'));
    panel.querySelectorAll('[data-profile-close]').forEach(button => button.addEventListener('click', () => closePanel()));
    toggle.addEventListener('click', () => panel.hidden ? openPanel() : closePanel());
    document.addEventListener('click', event => {
        if (!panel.hidden && !panel.contains(event.target) && !toggle.contains(event.target)) closePanel(panel.contains(document.activeElement));
    });
    document.addEventListener('keydown', event => {
        if (event.key === 'Escape' && !panel.hidden) {
            event.preventDefault();
            closePanel();
        }
    });
    panel.addEventListener('focusout', event => {
        if (event.relatedTarget && !panel.contains(event.relatedTarget) && !toggle.contains(event.relatedTarget)) closePanel(false);
    });

    panel.querySelector('[data-profile-logout]')?.addEventListener('click', async () => {
        try {
            await requestJson('/api/conta/logout', { method: 'POST', body: '{}' });
            setAccount(null);
            loginForm?.reset();
            registerForm?.reset();
            setFormMode('login');
            openPanel();
        } catch (error) {
            showFeedback(error.message);
        }
    });

    function closePanel(restoreFocus = true) {
        if (panel.hidden) return;
        panel.hidden = true;
        toggle.setAttribute('aria-expanded', 'false');
        if (restoreFocus) toggle.focus({ preventScroll: true });
    }

    function openPanel() {
        panel.hidden = false;
        toggle.setAttribute('aria-expanded', 'true');
        positionPanel();
        (account ? panel : loginInput || panel).focus({ preventScroll: true });
    }

    function positionPanel() {
        positionPending = false;
        if (panel.hidden) return;
        const viewportHeight = window.visualViewport?.height || window.innerHeight;
        const viewportWidth = document.documentElement.clientWidth;
        const navbar = document.querySelector('.navbar');
        const container = document.querySelector('.container-header');
        let top = Math.max(12, (navbar?.getBoundingClientRect().bottom || 0) + 12);
        if (viewportHeight - top - 12 < Math.min(280, viewportHeight - 24)) top = 12;
        const right = viewportWidth <= 640 ? 12 : Math.max(12, viewportWidth - (container?.getBoundingClientRect().right || viewportWidth));
        panel.style.setProperty('--profile-top', `${top}px`);
        panel.style.setProperty('--profile-max-height', `${Math.max(24, viewportHeight - top - 12)}px`);
        panel.style.setProperty('--profile-right', `${right}px`);
        panel.style.right = `${right}px`;
    }

    function schedulePosition() {
        if (panel.hidden || positionPending) return;
        positionPending = true;
        window.requestAnimationFrame(positionPanel);
    }

    window.addEventListener('resize', schedulePosition);
    window.addEventListener('scroll', schedulePosition, { passive: true, capture: true });
    window.visualViewport?.addEventListener('resize', schedulePosition);
    if ('ResizeObserver' in window) {
        const navbar = document.querySelector('.navbar');
        if (navbar) new ResizeObserver(schedulePosition).observe(navbar);
    }

    const gameSection = document.querySelector('[data-profile-game-name]');
    const frame = gameSection?.querySelector('iframe');
    const recordLastGame = () => gameSection && rememberLastGame({
        name: gameSection.dataset.profileGameName,
        url: gameSection.dataset.profileGameUrl,
        image: gameSection.dataset.profileGameImage
    });
    frame?.addEventListener('load', recordLastGame, { once: true });
    gameSection?.querySelector('#fullscreen-game-btn')?.addEventListener('click', recordLastGame);
    try {
        if (frame?.contentDocument?.readyState === 'complete' && frame.contentDocument.URL !== 'about:blank') recordLastGame();
    } catch {
        // The load event also records games hosted on another domain.
    }

    toggle.setAttribute('aria-expanded', 'false');
    panel.hidden = true;
    render();
    requestJson('/api/conta/me')
        .then(data => setAccount(data.usuario))
        .catch(() => setAccount(null));
})();
