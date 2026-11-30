// Regras da rotina (plano de hábitos dez/2026–mar/2027): o que entra em cada dia, conforme a fase,
// o tipo de noite (em casa ou de plantão) e o tipo de fim de semana (com ou sem banda).
// Não depende da tela; roda também no Node (testes).
(function (g) {
  'use strict';

  const AJUSTES_PADRAO = {
    acordar: '07:00',
    saidaTrabalho: '18:30', // seg a qui; ~1h30 de volta, chegada por volta das 20h
    inicioNutri: null, // data do dia 1 do cardápio de 14 dias
    projeto: '', // vibecoding: o único projeto ativo
    projetoV1: false, // versão 1 escrita (3 a 5 funcionalidades)
    nomePessoa: '', // nomes digitados em Ajustes: ficam só no aparelho, nunca no código
    nomePet: '',
    tema: 'claro', // 'claro' | 'escuro' | 'auto' (segue o celular)
  };

  const FASES = [
    { n: 1, nome: 'Corpo e sono', periodo: 'dezembro', ate: '2026-12-31',
      entra: 'Academia nas noites em casa (2x). Caminhada com o pet em 1 noite de plantão. Telas desligadas às 23h. Journaling de 3 linhas antes do livro.',
      meta: 'Academia 2x por semana em 3 das 4 semanas. Luz apagada até 00h na maioria das noites.' },
    { n: 2, nome: 'Ritmo', periodo: 'janeiro', ate: '2027-01-31',
      entra: 'Academia 3x (com a sexta remota). Caminhada com trote 2x por semana. Vibecoding: 1 noite de plantão + 1 bloco no fim de semana. Meditação no trajeto.',
      meta: 'Academia 3x. Projeto escolhido, versão 1 definida e pelo menos 4 sessões feitas.' },
    { n: 3, nome: 'Inglês e consolidação', periodo: 'fevereiro e março', ate: '9999-12-31',
      entra: 'Inglês falado no carro. Duolingo diário no trajeto. A corrida avança.',
      meta: 'Revisão geral em março.' },
  ];
  const FESTAS = ['2026-12-21', '2027-01-03']; // Natal e Ano-Novo: só os mínimos

  const CHECKPOINTS = [
    { data: '2027-01-08', titulo: 'Primeira semana de janeiro', itens: ['Academia 2x em 3 das 4 semanas?', 'Luz apagada até 00h na maioria das noites?', 'O journaling aconteceu? O que a linha 3 mostrou?'] },
    { data: '2027-01-31', titulo: 'Fim de janeiro', itens: ['Academia 3x?', 'O trote começou sem dor?', 'Projeto escolhido, versão 1 definida e pelo menos 4 sessões feitas?'] },
    { data: '2027-03-31', titulo: 'Fim de março', itens: ['Revisão geral: o que ficou automático, o que cortar, o que entra em seguida.'] },
  ];

  // Hábitos do plano e os itens que contam para cada um.
  const HABITOS = [
    { id: 'academia', nome: 'Academia', itens: ['academia'], meta: [2, 3, 3] },
    { id: 'corrida', nome: 'Corrida / caminhada com o pet', itens: ['pet', 'corrida-longa'], meta: [1, 2, 2] },
    { id: 'vibe', nome: 'Vibecoding', itens: ['vibe', 'vibe-fds'], meta: [0, 2, 2] },
    { id: 'journaling', nome: 'Journaling', itens: ['journaling'] },
    { id: 'leitura', nome: 'Leitura', itens: ['livro'] },
    { id: 'sono', nome: 'Luz apagada no horário', itens: ['dormir'] },
    { id: 'meditacao', nome: 'Meditação', itens: ['meditacao'] },
    { id: 'duolingo', nome: 'Duolingo', itens: ['duolingo'] },
    { id: 'ingles', nome: 'Inglês falado no carro', itens: ['ingles-carro'] },
    { id: 'xadrez', nome: 'Xadrez', itens: ['xadrez'] },
  ];

  const NOMES_DIA = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];
  const SECOES = { manha: 'Manhã', dia: 'Trajeto e trabalho', fds: 'Dia', noite: 'Noite', fecha: 'Fechamento', regra: 'Regras do dia' };
  const ORDEM_SECAO = ['manha', 'dia', 'fds', 'noite', 'fecha', 'regra'];

  function min(hhmm) {
    const [h, m] = String(hhmm).split(':').map(Number);
    return h * 60 + (m || 0);
  }
  function hora(mins) {
    mins = ((mins % 1440) + 1440) % 1440;
    const h = Math.floor(mins / 60), m = mins % 60;
    return h + 'h' + (m ? String(m).padStart(2, '0') : '');
  }
  function chave(d) {
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }
  function data(k) {
    const [a, m, d] = k.split('-').map(Number);
    return new Date(a, m - 1, d);
  }
  function somaDias(k, n) {
    const d = data(k);
    d.setDate(d.getDate() + n);
    return chave(d);
  }
  function diasEntre(a, b) { return Math.round((data(b) - data(a)) / 86400000); }
  function segundaDaSemana(k) {
    const dow = data(k).getDay();
    return somaDias(k, dow === 0 ? -6 : 1 - dow);
  }

  function fase(k) { return FASES.find((f) => k <= f.ate); }
  function ehFestas(k) { return k >= FESTAS[0] && k <= FESTAS[1]; }

  function diaNutri(k, aj) {
    if (!aj.inicioNutri) return null;
    return (((diasEntre(aj.inicioNutri, k)) % 14) + 14) % 14 + 1;
  }

  function tipoDia(k) {
    const dow = data(k).getDay();
    if (dow >= 1 && dow <= 4) return 'presencial';
    if (dow === 5) return 'remoto';
    return 'fds';
  }

  // Sábado do fim de semana de k (o tipo "com/sem banda" fica guardado no sábado).
  function sabadoDe(k) {
    const dow = data(k).getDay();
    return dow === 6 ? k : dow === 0 ? somaDias(k, -1) : null;
  }

  // Estado de um item num dia: 'ok' (feito), 'min' (versão mínima), 'pula' (não se aplica hoje) ou null.
  function estado(item, reg) {
    const v = reg && reg.feitos ? reg.feitos[item.id] : null;
    if (v === 'min' || v === 'pula') return v;
    return v ? 'ok' : null;
  }
  function feito(item, reg) { const e = estado(item, reg); return e === 'ok' || e === 'min'; }

  // Quantos dias da semana de k, antes de k, têm algum destes itens feitos.
  function feitosAntes(dias, k, ids) {
    let n = 0;
    for (let d = segundaDaSemana(k); d < k; d = somaDias(d, 1)) {
      const f = dias[d] && dias[d].feitos;
      if (f && ids.some((id) => f[id] && f[id] !== 'pula')) n++;
    }
    return n;
  }

  function itens(k, aj, dias) {
    dias = dias || {};
    const reg = dias[k] || {};
    const dow = data(k).getDay();
    const tipo = tipoDia(k);
    const presencial = tipo === 'presencial', util = tipo !== 'fds';
    const F = fase(k).n;
    const nutri = diaNutri(k, aj);
    const plano = nutri ? 'Cardápio da nutri · dia ' + nutri + ' de 14' : 'Do plano da nutri';
    const acordar = min(aj.acordar || '07:00');
    const saida = min(aj.saidaTrabalho || '18:30');
    const chegada = saida + 90;
    const noite = presencial ? reg.noite : null; // 'A' (em casa) | 'B' (plantão)
    const comPet = 'com ' + (aj.nomePet || 'o pet');
    const sab = sabadoDe(k);
    const banda = sab ? (dias[sab] || {}).banda : null; // 'sim' | 'nao'
    const projeto = aj.projeto ? 'Projeto: ' + aj.projeto + ' · ' : '';
    const metaDe = (h) => HABITOS.find((x) => x.id === h).meta[F - 1];
    const metaBatida = (h) => feitosAntes(dias, k, HABITOS.find((x) => x.id === h).itens) >= metaDe(h);
    const L = [];
    const add = (secao, o) => L.push(Object.assign({ secao }, o));

    const ACADEMIA = { id: 'academia', habito: 'academia', titulo: 'Academia', minimo: 'Regra dos 10 min' };
    const VIBE_MIN = '15 min: ler o próximo passo, rodar 1 prompt, escrever o passo seguinte';
    const MEDITACAO = { id: 'meditacao', habito: 'meditacao', titulo: 'Meditação guiada (10 min)', minimo: '2 min de respiração' };

    // Manhã
    if (util) {
      add('manha', { id: 'acordar', hora: hora(acordar), min: acordar, titulo: 'Levantar', detalhe: 'Despertador longe da cama' });
      add('manha', { id: 'luz-manha', min: acordar + 5, titulo: '10 min de ar e luz, sem celular', detalhe: 'Depois, banho', curto: 'Ar e luz + banho' });
    }
    add('manha', { id: 'cafe', min: util ? acordar + 25 : 480, titulo: 'Café da manhã', detalhe: plano });

    // Trajeto e trabalho
    if (presencial) {
      add('manha', { id: 'sair', hora: '7h30–8h', min: 450, titulo: 'Sair de casa', detalhe: '~1h30 até o trabalho' });
      if (F >= 3) add('dia', { id: 'ingles-carro', habito: 'ingles', min: 455, hora: 'Ida', titulo: 'Inglês falado no carro', detalhe: 'Conversa por voz com IA (aberta antes de sair, sem tocar no celular) ou shadowing de podcast', pulavel: 'Não fui dirigindo', curto: 'Inglês no carro' });
      if (F >= 2) add('dia', Object.assign({ min: 460, hora: 'Ida', detalhe: 'Na ida, como passageiro. Dirigindo? Logo depois da academia.' }, MEDITACAO));
    }
    add(util ? 'dia' : 'fds', { id: 'duolingo', habito: 'duolingo', min: presencial ? 465 : 600, hora: presencial ? 'Ida' : '', titulo: 'Duolingo', detalhe: (presencial ? 'No trajeto · ' : '') + '1 a 2 lições', minimo: '1 lição', opcional: F < 3 });
    add(util ? 'dia' : 'fds', { id: 'almoco', hora: '12h', min: 720, titulo: 'Almoço', detalhe: plano });
    if (presencial) add('dia', { id: 'ingles-almoco', min: 725, titulo: 'Prática de inglês no almoço', detalhe: 'Já existe', opcional: true, curto: 'Inglês no almoço' });
    if (util) add('dia', { id: 'caminhada', min: 750, titulo: '15 min de caminhada', detalhe: 'Depois do almoço' });
    add(util ? 'dia' : 'fds', { id: 'xadrez', habito: 'xadrez', min: 760, titulo: 'Xadrez', detalhe: 'Puzzles ou 1 lance nas partidas diárias · nada depois das 23h', opcional: true });
    add(util ? 'dia' : 'fds', { id: 'lanche', hora: '15h30', min: 930, titulo: 'Lanche', detalhe: presencial ? 'Do estoque do escritório (opções da nutri)' : 'Opções da nutri' });

    const academiaHoje = (presencial && noite === 'A') || (tipo === 'remoto' && F >= 2);
    if (academiaHoje) add('dia', { id: 'pretreino', hora: '17h30', min: 1050, titulo: 'Pré-treino' });
    if (presencial) add('dia', { id: 'volta', tipo: 'info', hora: hora(saida), min: saida, titulo: 'Sair do trabalho', detalhe: '~1h30 de volta · carona: conversa · metrô: leitura', curto: 'Volta (~1h30)' });

    // Noite
    if (presencial) {
      if (!noite) {
        add('noite', { id: 'escolha-noite', tipo: 'escolha', min: chegada, hora: hora(chegada), titulo: 'Como é a noite hoje?', curto: 'Noite A ou B?' });
      } else if (noite === 'A') {
        add('noite', Object.assign({ hora: hora(chegada), min: chegada, detalhe: 'Chegou, trocou, desceu · sem sofá antes', opcional: metaBatida('academia') }, ACADEMIA));
        add('noite', { id: 'janta', hora: hora(chegada + 60), min: chegada + 60, titulo: 'Banho + janta', detalhe: 'Já pronta, só esquentar' });
        add('noite', { id: 'livre', tipo: 'info', hora: hora(chegada + 90), min: chegada + 90, titulo: 'Livre até 23h', detalhe: (aj.nomePessoa || 'Companhia') + ', jogo, série', curto: 'Livre' });
      } else {
        add('noite', { id: 'pet', habito: 'corrida', hora: hora(chegada), min: chegada,
          titulo: (F >= 2 ? 'Caminhada com trote ' : 'Caminhada ') + comPet,
          detalhe: '30–40 min' + (F >= 2 ? ' · trote 1 min / caminhada 4 min, aumentando o trote toda semana se o joelho estiver bem · dia sim, dia não' : ''),
          minimo: '15 min de caminhada ' + comPet, opcional: metaBatida('corrida'), curto: 'Caminhada/trote' });
        add('noite', { id: 'janta', hora: hora(chegada + 60), min: chegada + 60, titulo: 'Janta', detalhe: 'Já pronta, só esquentar' });
        if (F >= 2 && feitosAntes(dias, k, ['vibe']) === 0) {
          add('noite', { id: 'vibe', habito: 'vibe', hora: hora(chegada + 75) + '–' + hora(chegada + 135), min: chegada + 75, titulo: 'Vibecoding',
            detalhe: projeto + 'começa pelo próximo passo anotado e termina anotando o seguinte', minimo: VIBE_MIN });
          add('noite', { id: 'livre', tipo: 'info', hora: hora(chegada + 135), min: chegada + 135, titulo: 'Livre até 23h', curto: 'Livre' });
        } else {
          add('noite', { id: 'livre', tipo: 'info', hora: hora(chegada + 75), min: chegada + 75, titulo: 'Livre até 23h', curto: 'Livre' });
        }
      }
    } else if (tipo === 'remoto') {
      if (F >= 2) {
        add('noite', Object.assign({ hora: '18h', min: 1080, detalhe: 'Fim da tarde, sem o trajeto', opcional: metaBatida('academia') }, ACADEMIA));
        add('noite', Object.assign({ min: 1125, detalhe: 'Logo depois da academia' }, MEDITACAO));
      }
      add('noite', { id: 'janta', hora: '19h30', min: 1170, titulo: 'Janta', detalhe: plano });
      add('noite', { id: 'livre', tipo: 'info', hora: '20h', min: 1200, titulo: 'Noite livre', curto: 'Noite livre' });
    } else {
      // Fim de semana
      if (!banda) add('fds', { id: 'escolha-banda', tipo: 'escolha', min: 470, titulo: 'Fim de semana com banda?', curto: 'Banda?' });
      const vibeFds = { id: 'vibe-fds', habito: 'vibe', titulo: 'Bloco de vibecoding (2h)', minimo: VIBE_MIN, curto: 'Vibecoding (2h)' };
      if (dow === 6) {
        if (banda === 'nao') {
          add('fds', { id: 'corrida-longa', habito: 'corrida', hora: 'Manhã', min: 540, titulo: 'Caminhada ou trote mais longo', detalhe: '40–50 min, ' + comPet, minimo: '15 min de caminhada ' + comPet, curto: 'Caminhada/trote longo' });
          add('fds', Object.assign({ hora: 'Tarde', min: 840, detalhe: projeto + 'sábado ou domingo', opcional: F < 2 }, vibeFds));
        } else if (banda === 'sim') {
          add('fds', { id: 'cochilo', hora: 'Tarde', min: 840, titulo: 'Cochilo à tarde', opcional: true });
          add('fds', Object.assign({ hora: 'Tarde', min: 900, detalhe: projeto + 'opcional no sábado de banda', opcional: true }, vibeFds));
          add('noite', { id: 'banda', tipo: 'info', hora: 'Noite', min: 1200, titulo: 'Noite livre (banda)', curto: 'Banda' });
        }
      } else {
        const feitoSab = sab && dias[sab] && dias[sab].feitos && dias[sab].feitos['vibe-fds'];
        if (banda === 'nao' && !feitoSab) add('fds', Object.assign({ hora: 'Manhã', min: 600, detalhe: projeto + 'não rolou no sábado', opcional: F < 2 }, vibeFds));
        add('fds', { id: 'producao', hora: 'Tarde', min: 900, titulo: 'Produção das refeições da semana', detalhe: 'Do plano da nutri', curto: 'Produção das refeições' });
        add('fds', { id: 'revisao', habito: 'revisao', hora: 'Tarde', min: 1020, titulo: 'Revisão semanal (15 min, no papel)', detalhe: 'O que ficou da semana · pendências da cabeça para o papel · uma prioridade por frente na semana seguinte', curto: 'Revisão semanal' });
      }
      add('noite', { id: 'janta', hora: '19h30', min: 1170, titulo: 'Janta', detalhe: plano });
    }

    // Fechamento (toda noite)
    const noiteBanda = dow === 6 && banda === 'sim';
    const luz = F === 1 ? 1440 : 1410;
    add('fecha', { id: 'telas', hora: '23h', min: 1380, titulo: 'Desligar as telas', opcional: noiteBanda, detalhe: noiteBanda ? 'Noite de banda: quando chegar' : '', curto: 'Telas off' });
    add('fecha', { id: 'journaling', habito: 'journaling', hora: '23h15', min: 1395, titulo: 'Journaling (3 linhas, no papel)',
      detalhe: '1. O dia em uma frase · 2. O que fica pra amanhã · 3. Fiz os mínimos? Se não, o que atrapalhou?', minimo: '1 linha', curto: 'Journaling' });
    add('fecha', { id: 'livro', habito: 'leitura', min: 1400, titulo: 'Livro', detalhe: 'Fica como está' });
    add('fecha', { id: 'dormir', habito: 'sono', hora: hora(luz), min: luz, titulo: 'Luz apagada', opcional: noiteBanda,
      detalhe: noiteBanda ? 'Noite de banda: quando chegar' : F === 1 ? 'Dezembro: até 00h · em janeiro passa para 23h30' : 'Até 23h30', curto: 'Luz apagada' });

    add('regra', { id: 'celular', tipo: 'regra', min: 2000, titulo: 'Celular carregou fora do quarto' });
    add('regra', { id: 'acucar', tipo: 'regra', min: 2001, titulo: 'Sem açúcar adicionado, suco ou mel fora do plano' });

    L.sort((a, b) => (ORDEM_SECAO.indexOf(a.secao) - ORDEM_SECAO.indexOf(b.secao)) || a.min - b.min);
    // Semana de festas: só os mínimos, sem os opcionais.
    return ehFestas(k) ? L.filter((i) => !i.opcional) : L;
  }

  // Conta para o placar do dia: o que precisa marcar (não informativo, não opcional, não pulado).
  function conta(i, reg) { return i.tipo !== 'info' && i.tipo !== 'escolha' && !i.opcional && estado(i, reg) !== 'pula'; }

  function placar(k, aj, dias) {
    const reg = (dias || {})[k];
    const L = itens(k, aj, dias).filter((i) => conta(i, reg));
    const n = L.filter((i) => feito(i, reg)).length;
    return { feitos: n, total: L.length, pct: L.length ? n / L.length : 0 };
  }

  // Item em destaque: a partir do que está acontecendo agora, o primeiro ainda não marcado.
  function emDestaque(L, reg, agoraMin) {
    const T = L.filter((i) => i.tipo !== 'regra' && i.tipo !== 'info' && !i.opcional && estado(i, reg) !== 'pula');
    let ini = 0;
    T.forEach((i, n) => { if (i.min <= agoraMin) ini = n; });
    const i = T.slice(ini).find((x) => !feito(x, reg) || x.tipo === 'escolha');
    if (!i) return null;
    return { id: i.id, agora: i.min <= agoraMin };
  }

  // "Nunca falhar duas vezes seguidas": hábitos de k cuja última vez programada (num dia com registro) ficou sem marcar.
  function falhasAnteriores(k, aj, dias) {
    const alvo = itens(k, aj, dias).filter((i) => i.habito && !i.opcional);
    const resp = new Set();
    for (const it of alvo) {
      for (let j = 1; j <= 10; j++) {
        const kk = somaDias(k, -j);
        const reg = dias[kk];
        if (!reg) continue;
        const ant = itens(kk, aj, dias).find((i) => i.habito === it.habito && !i.opcional);
        if (!ant) continue;
        if (estado(ant, reg) === null) resp.add(it.id);
        break;
      }
    }
    return resp;
  }

  // Resumo de uma semana (segunda a "ate"): por hábito, feitos, mínimos, programados e meta.
  function resumoSemana(seg, ate, aj, dias) {
    const R = {};
    for (const h of HABITOS) R[h.id] = { feitos: 0, minimos: 0, programados: 0, meta: null };
    for (let d = seg; d <= ate && d < somaDias(seg, 7); d = somaDias(d, 1)) {
      const reg = dias[d];
      const L = itens(d, aj, dias);
      for (const h of HABITOS) {
        const it = L.filter((i) => i.habito === h.id);
        if (it.some((i) => !i.opcional && estado(i, reg) !== 'pula')) R[h.id].programados++;
        const e = it.map((i) => estado(i, reg));
        if (e.includes('ok')) R[h.id].feitos++;
        else if (e.includes('min')) { R[h.id].feitos++; R[h.id].minimos++; }
      }
    }
    const F = fase(seg < '2026-12-01' ? '2026-12-01' : seg).n;
    for (const h of HABITOS) if (h.meta) R[h.id].meta = h.meta[F - 1];
    return R;
  }

  // Nomes das noites: com o nome digitado em Ajustes, ou genéricos.
  function nomesNoite(aj) {
    const p = aj && aj.nomePessoa;
    return p ? { A: p + ' em casa', B: p + ' de plantão' } : { A: 'Noite em casa', B: 'Noite de plantão' };
  }

  const api = { nomesNoite, AJUSTES_PADRAO, FASES, FESTAS, CHECKPOINTS, HABITOS, NOMES_DIA, SECOES, min, hora, chave, data, somaDias, diasEntre, segundaDaSemana,
    fase, ehFestas, diaNutri, tipoDia, sabadoDe, estado, feito, feitosAntes, itens, conta, placar, emDestaque, falhasAnteriores, resumoSemana };
  g.Rotina = api;
  if (typeof module !== 'undefined') module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
