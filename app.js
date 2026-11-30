// Telas do app. Os dados ficam só neste aparelho (localStorage); backup em Ajustes → Exportar.
(function () {
  'use strict';
  const R = window.Rotina;
  const CHAVE = 'rotina:v1';
  const VERSAO = 'v6';
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const num = (n, casas = 1) => n.toFixed(casas).replace('.', ',');

  let db = carregar();
  let aba = ['semana', 'progresso', 'peso', 'mais'].includes(location.hash.slice(1)) ? location.hash.slice(1) : 'hoje';
  let hoje = R.chave(new Date());
  let dataSel = hoje;
  let promptInstalar = null;
  const tela = document.getElementById('tela');

  function normalizar(d) {
    d = d && typeof d === 'object' ? d : {};
    d.dias = d.dias || {};
    d.pesos = Array.isArray(d.pesos) ? d.pesos : [];
    d.ajustes = Object.assign({}, R.AJUSTES_PADRAO, d.ajustes || {});
    // Versões antigas guardavam o treino à parte; agora é o item "academia" (preguiça = mínimo).
    for (const r of Object.values(d.dias)) {
      r.feitos = r.feitos || {};
      if (r.treino) { r.feitos.academia = r.treino.modo === 'preguica' ? 'min' : true; delete r.treino; }
      delete r.extra; delete r.letra; delete r.exs;
    }
    return d;
  }
  function carregar() {
    try { return normalizar(JSON.parse(localStorage.getItem(CHAVE))); } catch (e) { return normalizar(null); }
  }
  function salvar() {
    try { localStorage.setItem(CHAVE, JSON.stringify(db)); } catch (e) { aviso('Não consegui salvar neste aparelho.'); }
  }
  function reg(k, criar) {
    if (!db.dias[k] && criar) db.dias[k] = { feitos: {} };
    return db.dias[k];
  }
  function aviso(txt) {
    const el = document.getElementById('aviso');
    el.textContent = txt;
    el.classList.add('vis');
    clearTimeout(aviso.t);
    aviso.t = setTimeout(() => el.classList.remove('vis'), 2600);
  }
  function vibrar() { if (navigator.vibrate) navigator.vibrate(12); }

  function nomeData(k) {
    if (k === hoje) return 'Hoje';
    if (k === R.somaDias(hoje, -1)) return 'Ontem';
    if (k === R.somaDias(hoje, 1)) return 'Amanhã';
    const d = R.data(k);
    return R.NOMES_DIA[d.getDay()] + ', ' + fmtData(k);
  }
  function fmtData(k) { const d = R.data(k); return String(d.getDate()).padStart(2, '0') + '/' + String(d.getMonth() + 1).padStart(2, '0'); }

  const NOME_BANDA = { nao: 'sem banda', sim: 'com banda' };

  // ---------- HOJE ----------
  function telaHoje() {
    const k = dataSel, aj = db.ajustes, r = reg(k);
    const L = R.itens(k, aj, db.dias);
    const p = R.placar(k, aj, db.dias);
    const tipo = R.tipoDia(k);
    const F = R.fase(k);
    const nutri = R.diaNutri(k, aj);
    const sab = R.sabadoDe(k);
    const banda = sab && db.dias[sab] ? db.dias[sab].banda : null;
    const sub = tipo === 'presencial' ? 'Escritório' + (r && r.noite ? ' · ' + R.nomesNoite(aj)[r.noite] : '')
      : tipo === 'remoto' ? 'Sexta · remoto' : 'Fim de semana' + (banda ? ' ' + NOME_BANDA[banda] : '');
    const agora = new Date();
    const agoraMin = agora.getHours() * 60 + agora.getMinutes();
    const destaque = k === hoje ? R.emDestaque(L, r, agoraMin) : null;
    const falhas = R.falhasAnteriores(k, aj, db.dias);
    const sem = R.resumoSemana(R.segundaDaSemana(k), k, aj, db.dias);

    let h = '';
    if (promptInstalar && k === hoje) h += '<button class="faixa" data-acao="instalar">Instalar o app na tela inicial</button>';
    h += '<section class="dia-cab">' +
      '<button class="seta" data-acao="dia-ant" aria-label="Dia anterior">‹</button>' +
      '<div class="dia-tit"><h1>' + esc(nomeData(k)) + '</h1><p>' + esc(sub) + '</p></div>' +
      '<button class="seta" data-acao="dia-prox" aria-label="Próximo dia"' + (k >= R.somaDias(hoje, 6) ? ' disabled' : '') + '>›</button></section>';
    if (k !== hoje) h += '<button class="link centro" data-acao="dia-hoje">Voltar para hoje</button>';

    h += '<div class="placar"><div class="barra"><span style="width:' + Math.round(p.pct * 100) + '%"></span></div><b>' + p.feitos + '/' + p.total + '</b></div>';

    const chipMeta = (id, nome) => {
      const s = sem[id];
      return s.meta ? '<span class="chip' + (s.feitos >= s.meta ? ' bateu' : '') + '">' + nome + ' ' + s.feitos + '/' + s.meta + '</span>' : '';
    };
    h += '<div class="chips">' +
      (k === hoje ? '<span class="chip relogio">Agora ' + R.hora(agoraMin) + '</span>' : '') +
      '<button class="chip" data-acao="aba" data-aba="progresso">Fase ' + F.n + ' · ' + esc(F.nome) + '</button>' +
      chipMeta('academia', 'Academia') + chipMeta('corrida', 'Corrida') + chipMeta('vibe', 'Vibecoding') +
      (nutri ? '<span class="chip">Nutri dia ' + nutri + '/14</span>' : '') + '</div>';

    if (R.ehFestas(k)) h += '<p class="festas">Semana de festas: só os mínimos. Fazer o mínimo já conta como feito.</p>';
    if (falhas.size) h += '<p class="alerta-geral">Nunca falhar duas vezes seguidas: ' + falhas.size + (falhas.size === 1 ? ' hábito ficou' : ' hábitos ficaram') + ' sem marcar da última vez. Hoje vale nem que seja o mínimo.</p>';

    let secao = null;
    for (const i of L) {
      if (i.secao !== secao) {
        if (secao) h += '</ol>';
        secao = i.secao;
        h += cabecalhoSecao(secao, k, tipo, r, banda) + '<ol class="linha">';
      }
      h += itemHtml(i, r, destaque, falhas);
    }
    h += '</ol>';

    h += '<h2>Anotação do dia</h2><textarea id="nota" rows="3" placeholder="Sono, joelho, o que atrapalhou…">' + esc(r && r.nota) + '</textarea>';
    return h;
  }

  function cabecalhoSecao(secao, k, tipo, r, banda) {
    let extra = '';
    if (secao === 'noite' && tipo === 'presencial' && r && r.noite) {
      extra = ' · ' + R.nomesNoite(db.ajustes)[r.noite] + ' <button class="link mini-link" data-acao="noite" data-v="">trocar</button>';
    }
    if (secao === 'fds' && banda) {
      extra = ' · ' + NOME_BANDA[banda] + ' <button class="link mini-link" data-acao="banda" data-v="">trocar</button>';
    }
    return '<h2>' + R.SECOES[secao] + extra + '</h2>';
  }

  function itemHtml(i, r, destaque, falhas) {
    if (i.tipo === 'info') {
      return '<li class="info"><span class="hora">' + esc(i.hora || '') + '</span><span class="txt"><b>' + esc(i.titulo) + '</b>' +
        (i.detalhe ? '<small>' + esc(i.detalhe) + '</small>' : '') + '</span></li>';
    }
    if (i.tipo === 'escolha') {
      const noite = i.id === 'escolha-noite';
      const ops = noite
        ? [['A', R.nomesNoite(db.ajustes).A, 'academia'], ['B', R.nomesNoite(db.ajustes).B, 'caminhada ' + 'com ' + (db.ajustes.nomePet || 'o pet')]]
        : [['nao', 'Sem banda', 'trote longo e vibecoding'], ['sim', 'Com banda', 'cochilo e noite livre']];
      return '<li class="escolha' + (destaque && destaque.id === i.id ? ' prox' : '') + '"><b>' + esc(i.titulo) + '</b><div class="botoes">' +
        ops.map(([v, t, s]) => '<button class="btn sec" data-acao="' + (noite ? 'noite' : 'banda') + '" data-v="' + v + '">' + t + '<small>' + s + '</small></button>').join('') +
        '</div></li>';
    }
    const e = R.estado(i, r);
    const ehProx = destaque && destaque.id === i.id;
    const falhou = !e && falhas.has(i.id);
    const cls = ['item', e || '', ehProx ? 'prox' : '', i.opcional ? 'opc' : '', falhou ? 'alerta' : '', i.tipo === 'regra' ? 'regra' : ''].filter(Boolean).join(' ');
    let h = '<li class="' + cls + '"><button data-acao="marcar" data-id="' + i.id + '" aria-pressed="' + !!e + '">' +
      (i.tipo === 'regra' ? '' : '<span class="hora">' + esc(i.hora || '') + '</span>') +
      '<span class="txt"><b>' + esc(i.titulo) + (i.opcional ? ' <i class="tag-opc">opcional</i>' : '') + '</b>' +
      (i.detalhe ? '<small>' + esc(i.detalhe) + '</small>' : '') +
      (e === 'min' ? '<small class="estado">Mínimo feito: ' + esc(i.minimo) + ' ✓</small>' : '') +
      (e === 'pula' ? '<small class="estado">' + esc(i.pulavel) + ' · não conta hoje</small>' : '') +
      (falhou ? '<small class="aviso-falha">Da última vez não rolou: hoje vale o mínimo</small>' : '') +
      (ehProx ? '<em>' + (destaque.agora ? 'agora' : 'próximo') + '</em>' : '') + '</span>' +
      '<span class="caixa" aria-hidden="true"></span></button>';
    if (!e && (i.minimo || i.pulavel)) {
      h += '<div class="acoes-item">' +
        (i.minimo ? '<button class="mini" data-acao="minimo" data-id="' + i.id + '">Fiz o mínimo: ' + esc(i.minimo) + '</button>' : '') +
        (i.pulavel ? '<button class="mini" data-acao="pular" data-id="' + i.id + '">' + esc(i.pulavel) + '</button>' : '') + '</div>';
    }
    return h + '</li>';
  }

  // ---------- SEMANA (tabela de horários) ----------
  function telaSemana() {
    const aj = db.ajustes;
    const seg = R.segundaDaSemana(dataSemana);
    const dias = [0, 1, 2, 3, 4, 5, 6].map((n) => R.somaDias(seg, n));
    const linhas = new Map();
    dias.forEach((k, d) => {
      for (const i of R.itens(k, aj, db.dias)) {
        if (i.tipo === 'regra' || i.opcional) continue;
        if (!linhas.has(i.min)) linhas.set(i.min, { min: i.min, rot: '', cels: [] });
        const ln = linhas.get(i.min);
        if (!ln.rot && i.hora) ln.rot = i.hora.split('–')[0];
        (ln.cels[d] = ln.cels[d] || []).push(i);
      }
    });
    const ordem = [...linhas.values()].sort((a, b) => a.min - b.min);
    const curtos = ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'];

    let h = '<div class="sem-cab"><button class="seta" data-acao="sem-ant" aria-label="Semana anterior">‹</button>' +
      '<div class="dia-tit"><h1>Semana</h1><p>' + fmtData(seg) + ' a ' + fmtData(dias[6]) + '</p></div>' +
      '<button class="seta" data-acao="sem-prox" aria-label="Próxima semana">›</button></div>';
    h += '<p class="nota-peq topo">Marque a noite de cada dia (em casa ou plantão) e o tipo de fim de semana. Arraste para o lado para ver todos os dias.</p>';
    h += '<div class="tab-wrap"><table class="tab-semana"><thead><tr><th></th>';
    dias.forEach((k, d) => {
      const tipo = R.tipoDia(k), r = db.dias[k] || {};
      let tog = '';
      if (tipo === 'presencial') tog = '<button class="tog' + (r.noite ? ' on' : '') + '" data-acao="ciclo-noite" data-k="' + k + '">' + (r.noite ? (r.noite === 'A' ? 'Em casa' : 'Plantão') : 'Noite?') + '</button>';
      if (d === 5) tog = '<button class="tog' + (r.banda ? ' on' : '') + '" data-acao="ciclo-banda" data-k="' + k + '">' + (r.banda ? (r.banda === 'sim' ? 'Com banda' : 'Sem banda') : 'Banda?') + '</button>';
      h += '<th class="' + (k === hoje ? 'hoje' : '') + '"><button class="dia-nome" data-acao="ir-dia" data-k="' + k + '">' + curtos[d] +
        '<small>' + R.data(k).getDate() + '</small></button>' + tog + '</th>';
    });
    h += '</tr></thead><tbody>';
    for (const ln of ordem) {
      h += '<tr><th>' + esc(ln.rot) + '</th>';
      dias.forEach((k, d) => {
        const cel = ln.cels[d];
        if (!cel) { h += '<td class="' + (k === hoje ? 'hoje' : '') + '"></td>'; return; }
        const r = db.dias[k];
        h += '<td class="' + (k === hoje ? 'hoje ' : '') + cel.map((i) => (i.tipo === 'info' || i.tipo === 'escolha' ? 'info' : '')).join(' ') + '">' +
          cel.map((i) => {
            const e = i.tipo === 'info' || i.tipo === 'escolha' ? null : R.estado(i, r);
            const marca = e === 'ok' ? '✓ ' : e === 'min' ? '½ ' : e === 'pula' ? '– ' : '';
            return '<span class="' + (e === 'ok' || e === 'min' ? 'ok' : '') + '">' + marca + esc(i.curto || i.titulo) + '</span>';
          }).join('') + '</td>';
      });
      h += '</tr>';
    }
    h += '</tbody></table></div>';
    h += '<p class="nota-peq">✓ feito · ½ mínimo · – não se aplicou. Seg a qui no escritório (~1h30 de trajeto). Sexta remoto. Toque no dia para abrir.</p>';
    return h;
  }
  let dataSemana = hoje;

  // ---------- PROGRESSO ----------
  function contaNoPeriodo(ini, fim, ids) {
    let n = 0;
    for (let d = ini; d <= fim; d = R.somaDias(d, 1)) {
      const f = db.dias[d] && db.dias[d].feitos;
      if (f && ids.some((id) => f[id] && f[id] !== 'pula')) n++;
    }
    return n;
  }

  function metasDaFase(F) {
    const aj = db.ajustes;
    const linhas = [];
    const semanas = (ini, fim, ids, alvo) => {
      const res = [];
      for (let s = ini; s <= fim; s = R.somaDias(s, 7)) res.push({ s, n: contaNoPeriodo(s, R.somaDias(s, 6), ids), alvo });
      return res;
    };
    if (F.n === 1) {
      const S = semanas('2026-11-30', '2026-12-21', ['academia'], 2);
      linhas.push({ rot: 'Semanas com academia 2x (meta: 3 de 4)', semanas: S, val: S.filter((x) => x.n >= 2).length + ' de 4', ok: S.filter((x) => x.n >= 2).length >= 3 });
      let feitas = 0, total = 0;
      for (let d = '2026-11-30'; d <= hoje && d <= '2026-12-31'; d = R.somaDias(d, 1)) {
        const it = R.itens(d, aj, db.dias).find((i) => i.id === 'dormir' && !i.opcional);
        if (!it) continue;
        total++;
        if (R.feito(it, db.dias[d])) feitas++;
      }
      linhas.push({ rot: 'Luz apagada até 00h (meta: maioria das noites)', val: feitas + ' de ' + total, ok: total > 0 && feitas > total / 2 });
    } else if (F.n === 2) {
      const S = semanas('2027-01-04', '2027-01-25', ['academia'], 3);
      linhas.push({ rot: 'Semanas com academia 3x', semanas: S, val: S.filter((x) => x.n >= 3).length + ' de 4', ok: S.filter((x) => x.n >= 3).length >= 3 });
      linhas.push({ rot: 'Projeto escolhido', val: aj.projeto ? esc(aj.projeto) : 'ainda não (Ajustes)', ok: !!aj.projeto });
      linhas.push({ rot: 'Versão 1 definida (3 a 5 funcionalidades)', val: aj.projetoV1 ? 'sim' : 'ainda não (Ajustes)', ok: !!aj.projetoV1 });
      const v = contaNoPeriodo('2027-01-01', '2027-01-31', ['vibe', 'vibe-fds']);
      linhas.push({ rot: 'Sessões de vibecoding (meta: 4)', val: v + ' de 4', ok: v >= 4 });
    } else {
      linhas.push({ rot: 'Revisão geral em março', val: 'veja os checkpoints', ok: false });
    }
    return linhas;
  }

  function telaProgresso() {
    const aj = db.ajustes;
    const F = R.fase(hoje);
    let h = '<h1 class="tit">Progresso</h1>';

    h += '<section class="cartao fase"><h2>Fase ' + F.n + ' · ' + esc(F.nome) + ' (' + F.periodo + ')</h2>' +
      '<p class="nota-peq sem-margem"><b>Entra:</b> ' + esc(F.entra) + '</p>' +
      '<p class="nota-peq"><b>Para fechar a fase:</b> ' + esc(F.meta) + '</p>';
    for (const m of metasDaFase(F)) {
      h += '<div class="meta-fase' + (m.ok ? ' ok' : '') + '"><span>' + m.rot + '</span><b>' + m.val + '</b></div>';
      if (m.semanas) {
        h += '<div class="semanas-fase">' + m.semanas.map((x) => '<span class="' + (x.n >= x.alvo ? 'ok' : x.s > hoje ? 'futuro' : '') + '"><small>' + fmtData(x.s) + '</small>' + x.n + '/' + x.alvo + '</span>').join('') + '</div>';
      }
    }
    h += '</section>';

    const seg = R.segundaDaSemana(hoje);
    const sem = R.resumoSemana(seg, hoje, aj, db.dias);
    h += '<section class="cartao"><h2>Esta semana</h2>';
    for (const hab of R.HABITOS) {
      const s = sem[hab.id];
      const alvo = s.meta || s.programados;
      if (!alvo && !s.feitos) continue;
      const pct = alvo ? Math.min(1, s.feitos / alvo) : 1;
      h += '<div class="metrica"><div class="metrica-tx"><span>' + hab.nome + (s.minimos ? ' <i class="tag-opc">' + s.minimos + ' no mínimo</i>' : '') + '</span><b>' + s.feitos + (alvo ? '/' + alvo : '') + '</b></div>' +
        '<div class="barra fina"><span style="width:' + Math.round(pct * 100) + '%"></span></div></div>';
    }
    h += '<p class="nota-peq">Academia, corrida e vibecoding contra a meta da semana; os outros contra os dias em que estavam no plano.</p></section>';

    h += '<section class="cartao"><h2>Últimos 14 dias</h2><div class="colunas">';
    for (let i = 13; i >= 0; i--) {
      const kk = R.somaDias(hoje, -i);
      const p = R.placar(kk, aj, db.dias).pct;
      const letra = R.NOMES_DIA[R.data(kk).getDay()][0].toUpperCase();
      const f = db.dias[kk] && db.dias[kk].feitos;
      const corpo = f && (f.academia || f.pet || f['corrida-longa']);
      h += '<button class="col' + (kk === hoje ? ' hoje' : '') + '" data-acao="ir-dia" data-k="' + kk + '" title="' + nomeData(kk) + ': ' + Math.round(p * 100) + '%">' +
        '<span class="col-barra"><span style="height:' + Math.max(3, Math.round(p * 100)) + '%"' + (p >= 0.8 ? ' class="bom"' : '') + '></span></span>' +
        '<small>' + (corpo ? '●' : '&nbsp;') + '</small><small>' + letra + '</small></button>';
    }
    h += '</div><p class="nota-peq">Toque num dia para abrir. ● = academia ou corrida. Verde = 80% ou mais.</p></section>';

    h += '<section class="cartao"><h2>Checkpoints</h2>';
    const prox = R.CHECKPOINTS.find((c) => c.data >= hoje);
    for (const c of R.CHECKPOINTS) {
      h += '<div class="checkpoint' + (c === prox ? ' proximo' : c.data < hoje ? ' passou' : '') + '"><b>' + esc(c.titulo) + ' <small>' + fmtData(c.data) + '</small></b><ul>' +
        c.itens.map((t) => '<li>' + esc(t) + '</li>').join('') + '</ul></div>';
    }
    h += '</section>';
    return h;
  }

  // ---------- PESO ----------
  function telaPeso() {
    const P = db.pesos.slice().sort((a, b) => (a.data < b.data ? -1 : 1));
    let h = '<h1 class="tit">Peso</h1>';
    h += '<section class="cartao"><h2>Registrar</h2><div class="form">' +
      '<label>Data<input type="date" id="p-data" value="' + hoje + '" max="' + hoje + '"></label>' +
      '<label>Peso (kg)<input type="number" id="p-kg" inputmode="decimal" step="0.1" min="30" max="300" placeholder="0,0"></label>' +
      '<label>Cintura (cm, opcional)<input type="number" id="p-cint" inputmode="decimal" step="0.5" min="40" max="200"></label>' +
      '<button class="btn" data-acao="peso-salvar">Salvar</button></div>' +
      '<p class="nota-peq">Uma vez por semana, mesmo dia e horário, em jejum, depois do banheiro. A cintura ajuda a ver perda de gordura quando a balança empaca.</p></section>';

    if (P.length) {
      const ult = P[P.length - 1], pri = P[0];
      const dif = ult.kg - pri.kg;
      const semanas = Math.max(1, Math.round(R.diasEntre(pri.data, ult.data) / 7));
      h += '<section class="cartao"><div class="resumo">' +
        '<div><small>Atual</small><b>' + num(ult.kg) + ' kg</b></div>' +
        '<div><small>Desde ' + fmtData(pri.data) + '</small><b class="' + (dif <= 0 ? 'desce' : 'sobe') + '">' + (dif > 0 ? '+' : '') + num(dif) + ' kg</b></div>' +
        (P.length > 1 ? '<div><small>Por semana</small><b>' + (dif > 0 ? '+' : '') + num(dif / semanas, 2) + '</b></div>' : '') +
        '</div>' + (P.length > 1 ? grafico(P) : '') + '</section>';

      h += '<section class="cartao"><h2>Registros</h2><ul class="lista">';
      for (let i = P.length - 1; i >= 0; i--) {
        const p = P[i];
        h += '<li><span>' + fmtData(p.data) + '</span><b>' + num(p.kg) + ' kg</b><span>' + (p.cintura ? num(p.cintura) + ' cm' : '') + '</span>' +
          '<button class="mini" data-acao="peso-apagar" data-data="' + p.data + '" aria-label="Apagar">✕</button></li>';
      }
      h += '</ul></section>';
    }
    return h;
  }

  function grafico(P) {
    const W = 320, H = 150, m = { l: 34, r: 10, t: 12, b: 22 };
    const xs = P.map((p) => R.diasEntre(P[0].data, p.data));
    const ks = P.map((p) => p.kg);
    const maxX = Math.max(1, xs[xs.length - 1]);
    const lo = Math.floor(Math.min(...ks) - 0.5), hi = Math.ceil(Math.max(...ks) + 0.5);
    const X = (x) => m.l + (x / maxX) * (W - m.l - m.r);
    const Y = (y) => m.t + (1 - (y - lo) / (hi - lo)) * (H - m.t - m.b);
    const pts = P.map((p, i) => X(xs[i]).toFixed(1) + ',' + Y(p.kg).toFixed(1)).join(' ');
    let s = '<svg class="graf" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Gráfico do peso">';
    for (const v of [lo, (lo + hi) / 2, hi]) {
      s += '<line x1="' + m.l + '" x2="' + (W - m.r) + '" y1="' + Y(v) + '" y2="' + Y(v) + '" class="grade"/>' +
        '<text x="' + (m.l - 6) + '" y="' + (Y(v) + 4) + '" text-anchor="end">' + num(v, v % 1 ? 1 : 0) + '</text>';
    }
    s += '<text x="' + m.l + '" y="' + (H - 4) + '">' + fmtData(P[0].data) + '</text>';
    s += '<text x="' + (W - m.r) + '" y="' + (H - 4) + '" text-anchor="end">' + fmtData(P[P.length - 1].data) + '</text>';
    s += '<polyline points="' + pts + '" class="traco"/>';
    P.forEach((p, i) => { s += '<circle cx="' + X(xs[i]).toFixed(1) + '" cy="' + Y(p.kg).toFixed(1) + '" r="3.5" class="ponto"/>'; });
    return s + '</svg>';
  }

  // ---------- AJUSTES ----------
  function telaMais() {
    const aj = db.ajustes;
    const nutri = R.diaNutri(hoje, aj);
    let h = '<h1 class="tit">Ajustes</h1>';
    if (promptInstalar) h += '<button class="faixa" data-acao="instalar">Instalar o app na tela inicial</button>';

    const temas = [['claro', 'Claro'], ['escuro', 'Escuro suave'], ['auto', 'Igual ao celular']];
    h += '<section class="cartao"><h2>Cores</h2><div class="botoes">' +
      temas.map(([v, t]) => '<button class="btn' + (aj.tema === v ? '' : ' sec') + '" data-acao="tema" data-v="' + v + '">' + t + '</button>').join('') + '</div></section>';

    h += '<section class="cartao"><h2>Vibecoding</h2>' +
      '<label>Projeto ativo (um por vez)<input type="text" data-campo="projeto" value="' + esc(aj.projeto) + '" placeholder="Nome do projeto"></label>' +
      '<label class="check"><input type="checkbox" data-campo="projetoV1"' + (aj.projetoV1 ? ' checked' : '') + '> Versão 1 escrita (3 a 5 funcionalidades)</label>' +
      '<p class="nota-peq">Escolha o que tem alguém esperando para usar e a menor versão que já seja útil. Os outros ficam na lista de espera. Só troca quando a versão 1 estiver em uso. Toda sessão termina com o próximo passo anotado no PROXIMO.md do projeto.</p></section>';

    h += '<section class="cartao"><h2>Nomes</h2><div class="form duas">' +
      '<label>Pessoa das noites<input type="text" data-campo="nomePessoa" value="' + esc(aj.nomePessoa) + '" placeholder="Ex.: Ana"></label>' +
      '<label>Pet, com artigo<input type="text" data-campo="nomePet" value="' + esc(aj.nomePet) + '" placeholder="Ex.: a Mel"></label></div>' +
      '<p class="nota-peq">Ficam só neste celular. Sem nome, o app usa "noite em casa / de plantão" e "o pet".</p></section>';

    h += '<section class="cartao"><h2>Horários</h2><div class="form duas">' +
      '<label>Acordar<input type="time" data-campo="acordar" value="' + esc(aj.acordar) + '"></label>' +
      '<label>Saída do trabalho<input type="time" data-campo="saidaTrabalho" value="' + esc(aj.saidaTrabalho) + '"></label></div>' +
      '<p class="nota-peq">Seg a qui: ~1h30 de volta, chegada por volta das 20h. Telas às 23h, journaling e livro às 23h15, luz apagada às 00h em dezembro e às 23h30 de janeiro em diante.</p></section>';

    h += '<section class="cartao"><h2>Plano da nutri</h2>' +
      '<label>Hoje é o dia… do cardápio de 14 dias<input type="number" min="1" max="14" data-campo="nutriHoje" value="' + (nutri || '') + '" placeholder="1 a 14"></label>' +
      '<p class="nota-peq">O app só conta os dias do ciclo. Os alimentos são os do plano da nutricionista; o app não sugere nada fora dele.</p></section>';

    h += '<section class="cartao"><h2>Regras</h2><ul class="regras">' +
      '<li>Os hábitos dependem do tipo de noite (em casa ou de plantão), não do dia da semana.</li>' +
      '<li>Cada hábito tem uma versão mínima. Em dia ruim, o mínimo já conta.</li>' +
      '<li>Nunca falhar duas vezes seguidas.</li>' +
      '<li>A leitura fica como está. Os outros hábitos se apoiam nela, nunca o contrário.</li>' +
      '<li>Vibecoding: um projeto por vez.</li>' +
      '<li>Semanas de Natal e Ano-Novo: só os mínimos.</li>' +
      '<li>Celular carrega fora do quarto; despertador longe da cama.</li>' +
      '<li>Sem açúcar adicionado, suco ou mel fora do plano.</li></ul></section>';

    h += '<section class="cartao"><h2>Backup</h2><p class="nota-peq sem-margem">Os dados ficam só neste celular. Exporte de vez em quando e guarde o arquivo (Drive, e-mail).</p>' +
      '<div class="botoes"><button class="btn sec" data-acao="exportar">Exportar</button><button class="btn sec" data-acao="importar">Importar</button></div>' +
      '<input type="file" id="arquivo" accept="application/json,.json" hidden></section>';
    h += '<p class="versao">Rotina · ' + VERSAO + '</p>';
    return h;
  }

  // ---------- RENDER ----------
  function render() {
    const telas = { hoje: telaHoje, semana: telaSemana, progresso: telaProgresso, peso: telaPeso, mais: telaMais };
    tela.innerHTML = telas[aba]();
    document.querySelectorAll('#abas button').forEach((b) => b.classList.toggle('on', b.dataset.aba === aba));
    if (aba === 'semana') {
      const wrap = tela.querySelector('.tab-wrap'), th = tela.querySelector('.tab-semana thead th.hoje');
      if (wrap && th) wrap.scrollLeft = Math.max(0, th.offsetLeft - 60);
    }
  }

  function marcarComo(id, valor) {
    const r = reg(dataSel, true);
    if (valor) r.feitos[id] = valor; else delete r.feitos[id];
    vibrar(); salvar(); render();
  }
  const ciclo = (atual, ops) => ops[(ops.indexOf(atual) + 1) % ops.length];

  function aplicarTema() {
    const t = db.ajustes.tema || 'claro';
    document.documentElement.dataset.tema = t;
    const escuro = t === 'escuro' || (t === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches);
    const meta = document.querySelector('meta[name=theme-color]');
    if (meta) meta.content = escuro ? '#2a2420' : '#f6efe5';
  }

  const acoes = {
    tema(b) { db.ajustes.tema = b.dataset.v; aplicarTema(); salvar(); render(); },
    aba(b) { aba = b.dataset.aba; if (aba === 'hoje') dataSel = hoje; if (aba === 'semana') dataSemana = hoje; render(); window.scrollTo(0, 0); },
    'dia-ant'() { dataSel = R.somaDias(dataSel, -1); render(); },
    'dia-prox'() { dataSel = R.somaDias(dataSel, 1); render(); },
    'dia-hoje'() { dataSel = hoje; render(); },
    'ir-dia'(b) { dataSel = b.dataset.k; aba = 'hoje'; render(); window.scrollTo(0, 0); },
    'sem-ant'() { dataSemana = R.somaDias(dataSemana, -7); render(); },
    'sem-prox'() { dataSemana = R.somaDias(dataSemana, 7); render(); },
    marcar(b) {
      const r = reg(dataSel);
      marcarComo(b.dataset.id, r && r.feitos[b.dataset.id] ? null : true);
    },
    minimo(b) { marcarComo(b.dataset.id, 'min'); aviso('Mínimo feito. Contou!'); },
    pular(b) { marcarComo(b.dataset.id, 'pula'); },
    noite(b) { const r = reg(dataSel, true); if (b.dataset.v) r.noite = b.dataset.v; else delete r.noite; salvar(); render(); },
    banda(b) {
      const sab = R.sabadoDe(dataSel), r = reg(sab, true);
      if (b.dataset.v) r.banda = b.dataset.v; else delete r.banda;
      salvar(); render();
    },
    'ciclo-noite'(b) {
      const r = reg(b.dataset.k, true), v = ciclo(r.noite, [undefined, 'A', 'B']);
      if (v) r.noite = v; else delete r.noite;
      salvar(); render();
    },
    'ciclo-banda'(b) {
      const r = reg(b.dataset.k, true), v = ciclo(r.banda, [undefined, 'nao', 'sim']);
      if (v) r.banda = v; else delete r.banda;
      salvar(); render();
    },
    'peso-salvar'() {
      const data = document.getElementById('p-data').value || hoje;
      const kg = parseFloat(String(document.getElementById('p-kg').value).replace(',', '.'));
      const cint = parseFloat(String(document.getElementById('p-cint').value).replace(',', '.'));
      if (!(kg > 30 && kg < 300)) { aviso('Digite o peso em kg.'); return; }
      db.pesos = db.pesos.filter((p) => p.data !== data);
      db.pesos.push({ data, kg: Math.round(kg * 10) / 10, cintura: cint > 0 ? cint : null });
      salvar(); render(); aviso('Peso salvo.');
    },
    'peso-apagar'(b) {
      if (!confirm('Apagar o registro de ' + fmtData(b.dataset.data) + '?')) return;
      db.pesos = db.pesos.filter((p) => p.data !== b.dataset.data); salvar(); render();
    },
    exportar() {
      const blob = new Blob([JSON.stringify(db, null, 1)], { type: 'application/json' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'rotina-backup-' + hoje + '.json';
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    },
    importar() { document.getElementById('arquivo').click(); },
    async instalar() {
      if (!promptInstalar) return;
      promptInstalar.prompt();
      await promptInstalar.userChoice;
      promptInstalar = null; render();
    },
  };

  document.addEventListener('click', (e) => {
    const b = e.target.closest('[data-acao]');
    if (!b || !acoes[b.dataset.acao]) return;
    acoes[b.dataset.acao](b);
  });

  document.addEventListener('change', (e) => {
    const el = e.target;
    if (el.id === 'arquivo' && el.files[0]) {
      el.files[0].text().then((t) => {
        const novo = JSON.parse(t);
        if (!novo || !novo.dias) throw new Error();
        if (!confirm('Substituir os dados deste aparelho pelos do backup?')) return;
        db = normalizar(novo); salvar(); render(); aviso('Backup restaurado.');
      }).catch(() => aviso('Arquivo de backup inválido.'));
      return;
    }
    const campo = el.dataset.campo;
    if (!campo) return;
    const aj = db.ajustes;
    if (campo === 'nutriHoje') {
      const n = parseInt(el.value, 10);
      aj.inicioNutri = n >= 1 && n <= 14 ? R.somaDias(hoje, -(n - 1)) : null;
    } else if (el.type === 'checkbox') {
      aj[campo] = el.checked;
    } else if (campo === 'projeto' || campo === 'nomePessoa' || campo === 'nomePet') {
      aj[campo] = el.value.trim();
    } else if (el.value) {
      aj[campo] = el.value;
    }
    salvar(); render();
  });

  let tNota;
  document.addEventListener('input', (e) => {
    if (e.target.id !== 'nota') return;
    const r = reg(dataSel, true);
    r.nota = e.target.value;
    clearTimeout(tNota);
    tNota = setTimeout(salvar, 400);
  });

  // Acompanha o relógio: atualiza o destaque a cada minuto e, se virou o dia, volta para hoje.
  function atualizar() {
    if (document.visibilityState !== 'visible') return;
    const agora = R.chave(new Date());
    if (agora !== hoje) { if (dataSel === hoje) dataSel = agora; hoje = agora; }
    if (!document.activeElement || !/INPUT|TEXTAREA/.test(document.activeElement.tagName)) render();
  }
  document.addEventListener('visibilitychange', atualizar);
  setInterval(() => { if (aba === 'hoje') atualizar(); }, 60000);

  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); promptInstalar = e; render(); });
  window.addEventListener('appinstalled', () => { promptInstalar = null; render(); aviso('App instalado.'); });

  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});

  aplicarTema();
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', aplicarTema);
  salvar();
  render();
})();
