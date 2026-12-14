/* monitor-casa — "Mais": limpeza, itens e manuais, manutenção, finanças, Wi-Fi, automação, segurança, casas, ajustes */
'use strict';

const cabSub = (titulo, botaoNovo) => `<button class="voltar" data-vai="mais">‹ Mais</button>
  <div class="titulo-linha"><h1>${titulo}</h1>${botaoNovo ? `<button class="mais-btn" id="sub-novo" aria-label="Adicionar">+</button>` : ''}</div>`;

// ------------------------------------------------------------ MAIS (menu)
let EDITA_MAIS = false;
DESENHA.mais = function () {
  const el = $('#t-mais');
  const venc = tarefasVencidas().length;
  const abertas = daCasa('manutencao').filter((m) => m.status !== 'resolvido').length;
  const mes = hojeIso().slice(0, 7);
  const gastoMes = daCasa('gasto').filter((g) => (g.data || '').startsWith(mes)).reduce((s, g) => s + (Number(g.valor) || 0), 0);
  const nApps = daCasa('automacao').length, nCmd = daCasa('comando').length;
  const MODS = {
    limpeza: [IC.vassoura, 'Limpeza', venc ? plural(venc, 'tarefa vencida', 'tarefas vencidas') : 'Em dia'],
    itens: [IC.caixa, 'Manuais', plural(daCasa('item').length, 'aparelho', 'aparelhos')],
    manut: [IC.ferramenta, 'Manutenção', abertas ? plural(abertas, 'pendente', 'pendentes') : 'Sem pendências'],
    financas: [IC.dinheiro, 'Finanças', 'Mês atual: ' + reais(gastoMes)],
    wifi: [IC.wifi, 'Wi-Fi', plural(daCasa('wifi').length, 'rede', 'redes')],
    automacao: [IC.raio, 'Automação', [plural(nApps, 'app', 'apps'), nCmd ? plural(nCmd, 'comando', 'comandos') : ''].filter(Boolean).join(' · ')],
    seguranca: [IC.escudo, 'Segurança', plural(daCasa('seguranca').length, 'dispositivo', 'dispositivos')],
    casas: [IC.predio, 'Cômodos', plural(comodos().length, 'cômodo', 'cômodos')],
    ajustes: [IC.engrenagem, 'Ajustes', CFG?.modo === 'github' ? 'Sincronização ativa' : CFG?.modo === 'teste' ? 'Modo de teste' : 'Sem sincronização'],
  };
  const salvo = lerJSON('ordem-mais', []);
  const ordem = [...salvo.filter((k) => MODS[k]), ...Object.keys(MODS).filter((k) => !salvo.includes(k))];
  el.innerHTML = `<div class="titulo-linha"><h1>Mais</h1><button class="botao peq" id="mais-editar">${EDITA_MAIS ? 'Concluir' : 'Editar'}</button></div>
    ${EDITA_MAIS ? `<div class="cartao lista" id="mais-lista">${ordem.map((k) => `<div class="item" data-arrasta="${k}"><span class="alca-arrasta" aria-label="Arrastar">${IC_ALCA}</span><span class="ic-linha">${MODS[k][0]}</span><div class="corpo"><div class="t">${MODS[k][1]}</div></div></div>`).join('')}</div>`
      : ordem.map((k) => `<button class="cartao modulo" data-vai="${k}"><div class="icone">${MODS[k][0]}</div><div><div class="t">${MODS[k][1]}</div><div class="d">${esc(MODS[k][2])}</div></div><span class="seta">›</span></button>`).join('')}
    <p class="rodape nota" style="text-align:center">monitor-casa ${VERSAO_APP}</p>`;
  $('#mais-editar', el).addEventListener('click', () => { EDITA_MAIS = !EDITA_MAIS; DESENHA.mais(); });
  if (EDITA_MAIS) ligaArrastar($('#mais-lista', el), (ids) => { gravarPref('ordem-mais', JSON.stringify(ids)); DESENHA.mais(); });
};

// ------------------------------------------------------------ LIMPEZA (faxina)
let ABA_LIMP = 'dia';
const CADA_LIMP = [['1', 'A cada faxina'], ['7', 'Semanal'], ['14', 'Quinzenal'], ['30', 'Mensal'], ['60', 'Bimestral'], ['90', 'Trimestral'], ['180', 'Semestral'], ['365', 'Anual']];
const textoCada = (n) => (CADA_LIMP.find((x) => x[0] === String(n || 7)) || ['', `A cada ${n} dias`])[1];
function tarefaVence(t) { return !t.ultima || diasAte(somaDias(t.ultima, t.cada || 7)) <= 0; }
const tarefasVencidas = () => daCasa('limpeza').filter(tarefaVence);
// marcadas hoje pela tela "Dia da faxina": dá para desmarcar (volta como estava)
const feitaHoje = (t) => t.ultima === hojeIso() && t.antes !== undefined;
DESENHA.limpeza = function () {
  const el = $('#t-limpeza');
  const ts = daCasa('limpeza');
  const pedidos = daCasa('lista').filter((x) => x.lista === 'afazeres' && !x.feito && (!x.pessoa || ehFaxina(pega(x.pessoa)))); // tarefas avulsas da faxina
  const porComodo = (lista) => {
    const grupos = {};
    lista.forEach((t) => (grupos[t.comodo || ''] = grupos[t.comodo || ''] || []).push(t));
    const ordem = [...comodos().map((c) => c.id), ''];
    return ordem.filter((id) => grupos[id]).map((id) => [id, grupos[id]]);
  };
  const linhaT = (t, marcar) => {
    const prox = t.ultima ? somaDias(t.ultima, t.cada || 7) : null;
    const on = marcar && feitaHoje(t);
    return `<div class="item ${on ? 'feito' : ''}">${marcar ? `<button class="marcar ${on ? 'on' : ''}" data-limpo="${t.id}" aria-label="${on ? 'Desmarcar' : 'Feito'}"></button>` : ''}
      <button class="corpo toca" data-tl="${t.id}" style="text-align:left"><div class="t">${esc(t.texto)}</div><div class="meta">${textoCada(t.cada)}${t.ultima && !on ? ' · última ' + dataCurta(t.ultima) : ''}</div></button>
      ${!marcar ? (tarefaVence(t) ? '<span class="pilula a">vencida</span>' : `<span class="pilula">${dataCurta(prox)}</span>`) : ''}</div>`;
  };
  let corpo;
  if (ABA_LIMP === 'dia') {
    const venc = ts.filter(tarefaVence);
    const hoje = ts.filter(feitaHoje);
    corpo = `
      <form class="add-rapido" id="add-pedido"><input id="pedido-texto" placeholder="Nova tarefa avulsa" autocomplete="off" enterkeyhint="done"><button>+</button></form>
      ${pedidos.length ? `<h2>Tarefas avulsas</h2><div class="cartao lista">${pedidos.map(linhaLista).join('')}</div>` : ''}
      ${porComodo(venc).map(([id, l]) => `<h2>${esc(nomeComodo(id) || 'Geral')}</h2><div class="cartao lista">${l.map((t) => linhaT(t, true)).join('')}</div>`).join('') || (pedidos.length || hoje.length ? '' : '<div class="vazio">Tudo em dia</div>')}
      ${hoje.length ? `<h2>Feitas hoje (${hoje.length})</h2><div class="cartao lista">${hoje.map((t) => linhaT(t, true)).join('')}</div>` : ''}
      <div class="botoes"><button class="botao principal largo" id="envia-faxina">${IC.zap} Enviar lista da faxina</button></div>`;
  } else {
    corpo = (porComodo(ts).map(([id, l]) => `<h2>${esc(nomeComodo(id) || 'Geral')}</h2><div class="cartao lista">${l.map((t) => linhaT(t, false)).join('')}</div>`).join('') || '<div class="vazio">Nenhuma tarefa cadastrada</div>')
      + `<div class="botoes"><button class="botao largo" id="limp-padrao">Restaurar tarefas padrão</button></div>`;
  }
  el.innerHTML = `${cabSub('Limpeza', true)}
    <div class="segm"><button data-al="dia" class="${ABA_LIMP === 'dia' ? 'on' : ''}">Dia da faxina</button><button data-al="comodo" class="${ABA_LIMP === 'comodo' ? 'on' : ''}">Por cômodo</button></div>${corpo}`;
  $$('[data-al]', el).forEach((b) => b.addEventListener('click', () => { ABA_LIMP = b.dataset.al; DESENHA.limpeza(); }));
  $('#sub-novo', el).addEventListener('click', () => formLimpeza(null));
  $$('[data-tl]', el).forEach((b) => b.addEventListener('click', () => formLimpeza(pega(b.dataset.tl))));
  $$('[data-limpo]', el).forEach((b) => b.addEventListener('click', () => {
    const t = pega(b.dataset.limpo);
    if (feitaHoje(t)) { t.ultima = t.antes || ''; delete t.antes; b.classList.remove('on'); }
    else { t.antes = t.ultima || ''; t.ultima = hojeIso(); b.classList.add('on'); }
    setTimeout(() => salva(t), 250);
  }));
  $('#add-pedido', el)?.addEventListener('submit', (e) => { e.preventDefault(); const v = $('#pedido-texto').value.trim(); if (!v) return; const fx = equipe().filter(ehFaxina); novo('lista', { lista: 'afazeres', texto: v, feito: false, ...(fx.length === 1 ? { pessoa: fx[0].id } : {}) }); $('#pedido-texto').value = ''; DESENHA.limpeza(); });
  $('#limp-padrao', el)?.addEventListener('click', () => { if (confirm('Restaurar as tarefas de limpeza padrão? As tarefas criadas por vocês são mantidas.')) { const n = restauraLimpeza(); toast(`${plural(n, 'tarefa restaurada', 'tarefas restauradas')}`); } });
  $('#envia-faxina', el)?.addEventListener('click', () => {
    const venc = ts.filter(tarefaVence);
    const txt = [`Lista da faxina (${dataCurta(hojeIso())}):`, '',
      ...(pedidos.length ? ['*Tarefas avulsas*', ...pedidos.map((p) => '• ' + p.texto), ''] : []),
      ...porComodo(venc).flatMap(([id, l]) => [`*${nomeComodo(id) || 'Geral'}*`, ...l.map((t) => '• ' + t.texto), '']),
      'Obrigado!'].join('\n');
    // se houver um funcionário com a função "faxina/faxineira" e telefone, abre o WhatsApp dele; senão, o menu de compartilhar
    const fax = daCasa('pessoa').filter((p) => p.papel === 'funcionario' && /faxin|diarista|limpeza/i.test(p.funcao || '') && p.telefone);
    if (fax.length === 1) abrirLink(zapLink(fax[0].telefone, txt)); else compartilhaTexto(txt, 'Faxina');
  });
  ligaLinhasLista(el);
};
function restauraLimpeza() {
  const c = casaAtual(); let n = 0;
  const idComodo = Object.fromEntries(comodos().map((x) => [x.nome, x.id]));
  const daCasaTodas = Object.values(DB.regs).filter((r) => r.tipo === 'limpeza' && r.casa === c.id); // inclui apagadas
  LIMPEZA_PADRAO.forEach(([com, texto, cada]) => {
    const cid = idComodo[com] || '';
    const t = daCasaTodas.find((r) => r.texto === texto && (r.comodo || '') === cid);
    if (t) { t.apagado = false; t.cada = cada; t.ultima = ''; delete t.antes; salva(t, true); }
    else novo('limpeza', { casa: c.id, comodo: cid, texto, cada });
    n++;
  });
  mudou(); return n;
}
function formLimpeza(t, pre = {}) {
  const nova = !t;
  formulario(nova ? 'Nova tarefa de limpeza' : 'Tarefa de limpeza', [
    { k: 'texto', r: 'Tarefa', t: 'texto', obrig: true, inteiro: true },
    { k: 'comodo', r: 'Cômodo', t: 'select', op: opComodos },
    { k: 'cada', r: 'Periodicidade', t: 'select', op: () => CADA_LIMP.some((x) => x[0] === String(t?.cada || 7)) ? CADA_LIMP : [...CADA_LIMP, [String(t.cada), textoCada(t.cada)]] },
    { k: 'ultima', r: 'Última vez', t: 'data' },
  ], t ? { ...t, cada: String(t.cada || 7) } : { cada: '7', ...pre }, (v) => { v.cada = Math.max(1, Number(v.cada) || 7); if (nova) novo('limpeza', v); else { Object.assign(t, v); salva(t, true); } mudou(); }, nova ? {} : { aoApagar: () => apaga(t) });
}

// ------------------------------------------------------------ ITENS E MANUAIS (inventário)
let BUSCA_ITEM = '';
DESENHA.itens = function () {
  const el = $('#t-itens');
  const q = semAcento(BUSCA_ITEM);
  const lista = daCasa('item').filter((i) => !q || semAcento([i.nome, i.marca, i.modelo, i.serie, nomeComodo(i.comodo)].join(' ')).includes(q))
    .sort((a, b) => a.nome.localeCompare(b.nome));
  el.innerHTML = `${cabSub('Manuais', true)}
    <input class="busca" id="busca-item" type="search" placeholder="Buscar nome, marca, modelo, série" value="${esc(BUSCA_ITEM)}" autocomplete="off">
    <div class="cartao lista">${lista.map((i) => `<button class="item toca" data-item="${i.id}">
      ${(i.fotos || [])[0] ? `<img class="mini" data-mini="${esc(i.fotos[0].c)}" alt="">` : `<span class="mini">${IC.caixa}</span>`}
      <div class="corpo"><div class="t">${esc(i.nome)}</div><div class="meta">${esc([i.marca, i.modelo, nomeComodo(i.comodo)].filter(Boolean).join(' · '))}</div></div>
      ${(i.manuais || []).length ? '<span class="pilula z">manual</span>' : ''}</button>`).join('') || '<div class="vazio">Nenhum aparelho cadastrado</div>'}</div>`;
  $('#sub-novo', el).addEventListener('click', () => formItem(null));
  $('#busca-item').addEventListener('input', (e) => { BUSCA_ITEM = e.target.value; const pos = e.target.selectionStart; DESENHA.itens(); const b = $('#busca-item'); b.focus(); b.setSelectionRange(pos, pos); });
  $$('[data-mini]', el).forEach((img) => miniatura(img.dataset.mini).then((u) => { if (u) img.src = u; }));
};
document.addEventListener('click', (e) => { const b = e.target.closest('[data-item]'); if (b) abreItem(pega(b.dataset.item)); });
function abreItem(i) {
  if (!i) return;
  const rots = daCasa('rotina').filter((r) => r.item === i.id);
  const abertos = daCasa('manutencao').filter((m) => m.item === i.id && m.status !== 'resolvido');
  const hist = [...daCasa('historico').filter((h) => h.item === i.id), ...daCasa('manutencao').filter((m) => m.item === i.id && m.status === 'resolvido').map((m) => ({ ...m, manut: true }))]
    .sort((a, b) => (b.data || '').localeCompare(a.data || ''));
  const apps = daCasa('automacao').filter((a) => a.item === i.id), cmds = daCasa('comando').filter((c) => c.item === i.id);
  const segs = daCasa('seguranca').filter((d) => d.item === i.id);
  const corpo = abreFolha(i.nome, esc([i.marca, i.modelo].filter(Boolean).join(' · ')), `
    ${htmlAnexosVer(i.fotos)}
    <div class="campos">
      ${i.comodo && pega(i.comodo) ? campo('Cômodo', lk('data-comodo', i.comodo, nomeComodo(i.comodo))) : ''}
      ${campo('Marca', esc(i.marca))}${campo('Modelo', esc(i.modelo))}${campo('Nº de série', i.serie ? `<span class="segredo">${esc(i.serie)}</span>` : '', true)}
      ${campo('Comprado em', dataBR(i.compra))}${campo('Instalado em', dataBR(i.instalacao))}${campo('Instalado por', esc(i.instaladoPor))}
      ${campo('Garantia até', i.garantia ? dataBR(i.garantia) + (diasAte(i.garantia) < 0 ? ' (vencida)' : '') : '')}${campo('Valor', i.valor ? reais(i.valor) : '')}
      ${campo('Observações', esc(i.nota), true)}
    </div>
    ${(i.manuais || []).length ? `<h2>Manuais e notas</h2>${htmlAnexosVer(i.manuais, 'm')}` : ''}
    <div class="botoes">
      <button class="botao" id="i-editar">Editar</button>
      ${i.serie ? `<button class="botao" id="i-copiar">${IC.copiar} Copiar série</button>` : ''}
      <button class="botao" id="i-manut">${IC.ferramenta} Manutenção</button>
      <button class="botao" id="i-rotina">${IC.agenda} Criar rotina</button>
    </div>
    ${apps.length || cmds.length ? `<h2>Controlar</h2><div class="cmds">${apps.map((a) => `<button class="cmd" data-app-abre="${a.id}">${IC.externo}<span>${esc(a.nome)}</span></button>`).join('')}${cmds.map((c) => `<button class="cmd" data-cmd-roda="${c.id}">${IC.raio}<span>${esc(c.nome)}</span></button>`).join('')}</div>` : ''}
    ${abertos.length ? `<h2>Manutenção pendente</h2><div class="cartao lista">${abertos.map((m) => m.status === 'agendado' && m.data ? linhaConserto(m) : linhaManut(m)).join('')}</div>` : ''}
    ${segs.length ? `<h2>Segurança</h2><div class="cartao lista">${segs.map((d) => `<button class="item toca" data-seg-abre="${d.id}"><div class="corpo"><div class="t">${esc(d.nome)}</div></div><span class="seta">›</span></button>`).join('')}</div>` : ''}
    ${rots.length ? `<h2>Rotinas deste aparelho</h2><div class="cartao lista">${rots.map((r) => linhaRotina({ r, prox: proxima(r) })).join('')}</div>` : ''}
    <h2>Histórico</h2><div class="cartao lista">${hist.map((h) => h.manut ? linhaManut(h) : linhaHistorico(h)).join('') || '<div class="vazio">Sem registros</div>'}</div>`);
  ligaAnexosVer(corpo, i.fotos || [], 'f');
  ligaAnexosVer(corpo, i.manuais || [], 'm');
  $('#i-editar', corpo).addEventListener('click', () => formItem(i));
  $('#i-copiar', corpo)?.addEventListener('click', () => copiar(i.serie, 'Número de série copiado'));
  $('#i-manut', corpo).addEventListener('click', () => formManut(null, { item: i.id, comodo: i.comodo, titulo: i.nome + ': ' }));
  $('#i-rotina', corpo).addEventListener('click', () => { fechaFolha(); setTimeout(() => { formRotina(null); const s = $('#folha [data-k="item"]'); if (s) s.value = i.id; const c = $('#folha [data-k="comodo"]'); if (c) c.value = i.comodo || ''; }, 50); });
  ligaHistorico(corpo);
  $$('[data-seg-abre]', corpo).forEach((b) => b.addEventListener('click', () => formSeg(pega(b.dataset.segAbre))));
}
function formItem(i, pre = {}) {
  const novoI = !i;
  formulario(novoI ? 'Novo aparelho' : 'Editar aparelho', [
    { k: 'fotos', r: 'Fotos', t: 'fotos' },
    { k: 'nome', r: 'Nome', t: 'texto', obrig: true, inteiro: true, ph: 'Ex.: Ar-condicionado da suíte' },
    { k: 'marca', r: 'Marca', t: 'texto' }, { k: 'modelo', r: 'Modelo', t: 'texto' },
    { k: 'serie', r: 'Número de série', t: 'texto', inteiro: true },
    { k: 'comodo', r: 'Cômodo', t: 'select', op: opComodos },
    { k: 'valor', r: 'Valor', t: 'dinheiro' },
    { k: 'compra', r: 'Comprado em', t: 'data' }, { k: 'instalacao', r: 'Instalado em', t: 'data' },
    { k: 'instaladoPor', r: 'Instalado por', t: 'texto' }, { k: 'garantia', r: 'Garantia até', t: 'data' },
    { k: 'manuais', r: 'Manuais e notas fiscais', t: 'arquivos' },
    { k: 'nota', r: 'Observações', t: 'area' },
  ], i || { ...pre }, (v) => { if (novoI) novo('item', v); else { Object.assign(i, v); salva(i, true); } mudou(); }, novoI ? {} : { aoApagar: () => apaga(i) });
}

// ------------------------------------------------------------ MANUTENÇÃO E HISTÓRICO
let ABA_MANUT = 'abertas', BUSCA_HIST = '';
const STATUS = [['aberto', 'Pendente'], ['agendado', 'Agendada'], ['resolvido', 'Concluída']];
function linhaManut(m) {
  const st = { aberto: '<span class="pilula v">pendente</span>', agendado: '<span class="pilula a">agendada</span>', resolvido: '<span class="pilula g">concluída</span>' }[m.status || 'aberto'];
  return `<button class="item toca" data-manut="${m.id}"><div class="corpo"><div class="t">${esc(m.titulo)}</div><div class="meta">${esc([m.status === 'agendado' ? '' : dataBR(m.data), pega(m.item)?.nome, nomeComodo(m.comodo), pega(m.prestador)?.nome, m.custo ? reais(m.custo) : ''].filter(Boolean).join(' · '))}</div></div>${m.status === 'agendado' && m.data ? pilulaQuando(m.data, {}) : st}</button>`;
}
function ligaManut() {} // os toques em [data-manut] são tratados lá embaixo, para valer em qualquer tela
const consertosAgendados = () => daCasa('manutencao').filter((m) => m.status === 'agendado' && m.data);
function linhaConserto(m) {
  const n = diasAte(m.data);
  const meta = [m.rec && m.rec.tipo && m.rec.tipo !== 'unica' ? textoRecorrencia(m.rec) : 'Manutenção', pega(m.item)?.nome, nomeComodo(m.comodo), pega(m.prestador)?.nome].filter(Boolean).join(' · ');
  const dir = n <= 0 ? `<button class="feito-btn" data-resolver="${m.id}">Concluir</button>` : pilulaQuando(m.data, {});
  return `<div class="item"><button class="corpo toca" data-manut="${m.id}" style="text-align:left"><div class="t"><span class="ic-mini">${IC.ferramenta}</span>${esc(m.titulo)}</div><div class="meta">${esc(meta)}${n < 0 ? ' · <b style="color:var(--vermelho)">' + quando(m.data).toLowerCase() + '</b>' : ''}</div></button>${dir}</div>`;
}
const lk = (attr, id, nome) => `<button class="lk" ${attr}="${id}">${esc(nome)} ›</button>`;
function abreManut(m) {
  if (!m) return;
  const it = pega(m.item), pr = pega(m.prestador);
  const st = { aberto: 'Pendente', agendado: 'Agendada', resolvido: 'Concluída' }[m.status || 'aberto'];
  const corpo = abreFolha(m.titulo, esc(st + (m.status === 'agendado' && m.data ? ' · ' + quando(m.data).toLowerCase() : '')), `
    ${htmlAnexosVer(m.fotos)}
    <div class="campos">
      ${campo(m.status === 'agendado' ? 'Data agendada' : m.status === 'resolvido' ? 'Concluída em' : 'Registrada em', m.data ? dataBR(m.data) : '')}
      ${m.rec && m.rec.tipo && m.rec.tipo !== 'unica' ? campo('Periodicidade', esc(textoRecorrencia(m.rec))) : ''}
      ${m.aviso > 0 ? campo('Aviso antecipado', esc(textoAntecedencia(m.aviso))) : ''}
      ${campo('Custo', m.custo ? reais(m.custo) : '')}
      ${it ? campo('Aparelho', lk('data-item', it.id, it.nome), true) : ''}
      ${m.comodo && pega(m.comodo) ? campo('Cômodo', lk('data-comodo', m.comodo, nomeComodo(m.comodo))) : ''}
      ${pr ? campo('Responsável', lk('data-pessoa', pr.id, pr.nome)) : ''}
      ${campo('Detalhes', esc(m.nota), true)}
    </div>
    <div class="botoes">
      ${m.status !== 'resolvido' ? `<button class="botao principal" id="m-resolver">Concluir</button><button class="botao" id="m-agendar">${IC.agenda} ${m.status === 'agendado' ? 'Reagendar' : 'Agendar'}</button>` : ''}
      ${m.status === 'agendado' && m.data ? `<button class="botao" id="m-cal">${IC.calendario} Calendário</button>` : ''}
      <button class="botao" id="m-editar">Editar</button>
    </div>`);
  ligaAnexosVer(corpo, m.fotos || [], 'f');
  $('#m-resolver', corpo)?.addEventListener('click', () => resolveManut(m));
  $('#m-agendar', corpo)?.addEventListener('click', () => agendaManut(m));
  $('#m-cal', corpo)?.addEventListener('click', () => exportaCalendario([m]));
  $('#m-editar', corpo).addEventListener('click', () => formManut(m));
}
const opPessoas = () => [['', '—'], ...daCasa('pessoa').map((p) => [p.id, p.nome])];
function agendaManut(m) {
  formulario('Agendar manutenção', [{ k: 'data', r: 'Data', t: 'data', obrig: true }, { k: 'prestador', r: 'Responsável', t: 'select', op: opPessoas }],
    { data: m.status === 'agendado' ? m.data : '', prestador: m.prestador || '' },
    (v) => { if (!v.data) { toast('Informe a data'); return false; } Object.assign(m, v, { status: 'agendado' }); salva(m); toast('Manutenção agendada'); }, { meta: esc(m.titulo), rotuloSalvar: 'Agendar' });
}
function resolveManut(m) {
  formulario('Concluir manutenção', [
    { k: 'data', r: 'Data', t: 'data' }, { k: 'prestador', r: 'Responsável', t: 'select', op: opPessoas },
    { k: 'custo', r: 'Custo', t: 'dinheiro', dica: 'Lançado em Finanças' }, { k: 'nota', r: 'Observações', t: 'area' },
  ], { data: hojeIso(), prestador: m.prestador || '', custo: m.custo || '', nota: m.nota || '' },
  (v) => { Object.assign(m, v, { status: 'resolvido' }); gravaManut(m); toast(m.status === 'agendado' ? 'Concluída. Próxima: ' + dataBR(m.data) : 'Manutenção concluída'); }, { meta: esc(m.titulo), rotuloSalvar: 'Concluir' });
}
function gravaManut(m) {
  // periódica: a conclusão vai para o histórico e a próxima data é agendada
  if (m.status === 'resolvido' && m.rec && m.rec.tipo && m.rec.tipo !== 'unica') {
    const data = m.data || hojeIso();
    const h = novo('historico', { titulo: m.titulo, categoria: 'Manutenção', comodo: m.comodo || '', item: m.item || '', manut: m.id, data, quem: pega(m.prestador)?.nome || '', custo: m.custo || 0, nota: m.nota || '', fotos: m.fotos || [] });
    if (m.custo > 0) novo('gasto', { data, descricao: m.titulo, categoria: 'Manutenção', valor: m.custo, pagoPor: CFG.nome, origem: h.id });
    m.data = proxima({ rec: m.rec, inicio: data, ultima: data, ativa: true }) || ''; m.status = m.data ? 'agendado' : 'resolvido'; m.custo = 0; m.nota = ''; m.fotos = [];
    salva(m); return;
  }
  if (m.status === 'resolvido' && m.custo > 0) {
    const g = daCasa('gasto').find((x) => x.origem === m.id);
    if (g) { g.valor = m.custo; g.data = m.data; g.descricao = m.titulo; salva(g, true); }
    else novo('gasto', { data: m.data || hojeIso(), descricao: m.titulo, categoria: 'Manutenção', valor: m.custo, pagoPor: CFG.nome, origem: m.id });
  }
  salva(m);
}
document.addEventListener('click', (e) => {
  const r = e.target.closest('[data-resolver]'); if (r) { resolveManut(pega(r.dataset.resolver)); return; }
  const b = e.target.closest('[data-manut]'); if (b) { abreManut(pega(b.dataset.manut)); return; }
  const a = e.target.closest('[data-app-abre]'); if (a) { abrirApp(pega(a.dataset.appAbre)); return; }
  const c = e.target.closest('[data-cmd-roda]'); if (c) { const x = pega(c.dataset.cmdRoda); location.href = 'shortcuts://run-shortcut?name=' + encodeURIComponent(x.atalho || x.nome); }
});
DESENHA.manut = function () {
  const el = $('#t-manut');
  const ms = daCasa('manutencao');
  let corpo;
  if (ABA_MANUT === 'abertas') {
    const ab = ms.filter((m) => m.status !== 'resolvido').sort((a, b) => (a.data || '').localeCompare(b.data || ''));
    corpo = `<div class="cartao lista">${ab.map(linhaManut).join('') || '<div class="vazio">Nenhuma manutenção pendente</div>'}</div>`;
  } else {
    const q = semAcento(BUSCA_HIST);
    const tudo = [...daCasa('historico').map((h) => ({ h, d: h.data, txt: [h.titulo, h.nota, h.quem, nomeComodo(h.comodo)].join(' ') })),
      ...ms.filter((m) => m.status === 'resolvido').map((m) => ({ m, d: m.data, txt: [m.titulo, m.nota, nomeComodo(m.comodo)].join(' ') }))]
      .filter((x) => !q || semAcento(x.txt).includes(q)).sort((a, b) => (b.d || '').localeCompare(a.d || ''));
    corpo = `<input class="busca" id="busca-hist" type="search" placeholder="Buscar no histórico" value="${esc(BUSCA_HIST)}">
      <div class="cartao lista">${tudo.slice(0, 200).map((x) => x.h ? linhaHistorico(x.h) : linhaManut(x.m)).join('') || '<div class="vazio">Sem registros</div>'}</div>`;
  }
  el.innerHTML = `${cabSub('Manutenção', true)}
    <div class="segm"><button data-am="abertas" class="${ABA_MANUT === 'abertas' ? 'on' : ''}">Pendentes</button><button data-am="hist" class="${ABA_MANUT === 'hist' ? 'on' : ''}">Histórico</button></div>${corpo}`;
  $$('[data-am]', el).forEach((b) => b.addEventListener('click', () => { ABA_MANUT = b.dataset.am; DESENHA.manut(); }));
  $('#sub-novo', el).addEventListener('click', () => formManut(null));
  $('#busca-hist', el)?.addEventListener('input', (e) => { BUSCA_HIST = e.target.value; const p = e.target.selectionStart; DESENHA.manut(); const b = $('#busca-hist'); b.focus(); b.setSelectionRange(p, p); });
  ligaManut(el); ligaHistorico(el);
};
function formManut(m, pre = {}) {
  const nova = !m;
  formulario(nova ? 'Nova manutenção' : 'Manutenção', [
    { k: 'titulo', r: 'Descrição', t: 'texto', obrig: true, inteiro: true },
    { k: 'status', r: 'Situação', t: 'select', op: STATUS },
    { k: 'data', r: 'Data', t: 'data' },
    { k: 'rec', r: 'Periodicidade', t: 'recorrencia' },
    { k: 'aviso', r: 'Aviso antecipado', t: 'select', op: ANTECEDENCIA },
    { k: 'item', r: 'Aparelho', t: 'select', op: () => [['', '—'], ...daCasa('item').map((i) => [i.id, i.nome])] },
    { k: 'comodo', r: 'Cômodo', t: 'select', op: opComodos },
    { k: 'prestador', r: 'Responsável', t: 'select', op: opPessoas },
    { k: 'custo', r: 'Custo', t: 'dinheiro', dica: 'Lançado em Finanças ao concluir' },
    { k: 'nota', r: 'Observações', t: 'area' },
    { k: 'fotos', r: 'Fotos', t: 'fotos' },
  ], m ? { ...m, rec: m.rec || { tipo: 'unica' }, aviso: String(m.aviso || 0) } : { status: 'aberto', data: hojeIso(), rec: { tipo: 'unica' }, aviso: '0', ...pre }, (v) => {
    v.aviso = Number(v.aviso) || 0; v.rec = recSemDias(v.rec);
    if (v.rec.tipo !== 'unica' && v.status === 'aberto' && v.data) v.status = 'agendado';
    if (nova) m = novo('manutencao', v); else Object.assign(m, v);
    gravaManut(m);
  }, nova ? {} : { aoApagar: () => apaga(m) });
}

// ------------------------------------------------------------ FINANÇAS
let MES_FIN = hojeIso().slice(0, 7);
DESENHA.financas = function () {
  const el = $('#t-financas');
  const gs = daCasa('gasto');
  const doMes = gs.filter((g) => (g.data || '').startsWith(MES_FIN)).sort((a, b) => b.data.localeCompare(a.data));
  const total = doMes.reduce((s, g) => s + (Number(g.valor) || 0), 0);
  const ant = somaMeses(MES_FIN + '-01', -1).slice(0, 7);
  const totalAnt = gs.filter((g) => (g.data || '').startsWith(ant)).reduce((s, g) => s + (Number(g.valor) || 0), 0);
  const porCat = {}; doMes.forEach((g) => { porCat[g.categoria || 'Outros'] = (porCat[g.categoria || 'Outros'] || 0) + (Number(g.valor) || 0); });
  const cats = Object.entries(porCat).sort((a, b) => b[1] - a[1]);
  const [a, m] = MES_FIN.split('-').map(Number);
  const ano = gs.filter((g) => (g.data || '').startsWith(String(a))).reduce((s, g) => s + (Number(g.valor) || 0), 0);
  const fixas = daCasa('fixa');
  el.innerHTML = `${cabSub('Finanças', true)}
    <div class="cartao"><div class="cal-cab"><button id="f-ant">‹</button><b>${MESES[m - 1]} ${a}</b><button id="f-prox">›</button></div>
      <div class="total">${reais(total)}</div>
      <div class="nota" style="margin-top:2px">Mês anterior: ${reais(totalAnt)}${totalAnt ? ` (${total >= totalAnt ? '+' : ''}${Math.round(((total - totalAnt) / totalAnt) * 100)}%)` : ''} · No ano: ${reais(ano)}</div>
      ${cats.map(([c, v]) => `<div class="barra-cat"><div class="l"><span>${esc(c)}</span><b>${reais(v)}</b></div><div class="barra"><b style="width:${Math.max(2, (v / cats[0][1]) * 100)}%"></b></div></div>`).join('')}
    </div>
    <h2>Lançamentos</h2>
    <div class="cartao lista">${doMes.map((g) => `<button class="item toca" data-gasto="${g.id}"><div class="corpo"><div class="t">${esc(g.descricao || g.categoria)}</div><div class="meta">${bolinha(g.pagoPor)}${dataCurta(g.data)} · ${esc(g.categoria || '')}</div></div><span class="valor">${reais(g.valor)}</span></button>`).join('') || '<div class="vazio">Nenhum gasto neste mês</div>'}</div>
    <h2>Despesas fixas do mês <a class="mais" id="nova-fixa">+ Nova</a></h2>
    <div class="cartao lista">${fixas.map((f) => { const lanc = doMes.find((g) => g.fixa === f.id); return `<div class="item"><button class="corpo toca" data-fixa="${f.id}" style="text-align:left"><div class="t">${esc(f.descricao)}</div><div class="meta">${esc(f.categoria)}${f.dia ? ' · dia ' + f.dia : ''} · ${reais(f.valor)}</div></button>${lanc ? '<span class="pilula g">lançada</span>' : `<button class="feito-btn" data-lanca="${f.id}">Lançar</button>`}</div>`; }).join('') || '<div class="vazio">Nenhuma conta fixa cadastrada</div>'}</div>
    <div class="botoes"><button class="botao largo" id="f-csv">${IC.enviar} Exportar planilha (CSV)</button></div>`;
  $('#f-ant').addEventListener('click', () => { MES_FIN = ant; DESENHA.financas(); });
  $('#f-prox').addEventListener('click', () => { MES_FIN = somaMeses(MES_FIN + '-01', 1).slice(0, 7); DESENHA.financas(); });
  $('#sub-novo', el).addEventListener('click', () => formGasto(null));
  $$('[data-gasto]', el).forEach((b) => b.addEventListener('click', () => formGasto(pega(b.dataset.gasto))));
  $('#nova-fixa').addEventListener('click', () => formFixa(null));
  $$('[data-fixa]', el).forEach((b) => b.addEventListener('click', () => formFixa(pega(b.dataset.fixa))));
  $$('[data-lanca]', el).forEach((b) => b.addEventListener('click', () => { const f = pega(b.dataset.lanca); formGasto(null, { descricao: f.descricao, categoria: f.categoria, valor: f.valor, data: `${MES_FIN}-${String(Math.min(f.dia || 1, 28)).padStart(2, '0')}`, fixa: f.id }); }));
  $('#f-csv').addEventListener('click', () => {
    const linhas = [['Data', 'Descrição', 'Categoria', 'Valor', 'Pago por', 'Casa'].join(';'),
      ...gs.sort((x, y) => (x.data || '').localeCompare(y.data || '')).map((g) => [dataBR(g.data), g.descricao, g.categoria, String(Number(g.valor) || 0).replace('.', ','), g.pagoPor, casaAtual().nome].map((c) => `"${String(c ?? '').replace(/"/g, '""')}"`).join(';'))];
    compartilhaArquivo('gastos-casa.csv', 'text/csv', '﻿' + linhas.join('\r\n'));
  });
};
function formGasto(g, pre = {}) {
  const novoG = !g;
  formulario(novoG ? 'Novo gasto' : 'Gasto', [
    { k: 'descricao', r: 'Descrição', t: 'texto', obrig: true, inteiro: true },
    { k: 'valor', r: 'Valor', t: 'dinheiro', obrig: true }, { k: 'data', r: 'Data', t: 'data' },
    { k: 'categoria', r: 'Categoria', t: 'select', op: CAT_GASTO }, { k: 'pagoPor', r: 'Pago por', t: 'select', op: membros },
    { k: 'forma', r: 'Forma de pagamento', t: 'select', op: ['', 'Pix', 'Cartão de crédito', 'Débito', 'Boleto', 'Dinheiro'] },
    { k: 'comprovante', r: 'Comprovante / nota', t: 'arquivos' },
  ], g || { data: hojeIso(), categoria: 'Outros', pagoPor: CFG.nome, ...pre }, (v) => {
    if (novoG) novo('gasto', { ...v, fixa: pre.fixa || '' }); else { Object.assign(g, v); salva(g, true); } mudou();
  }, novoG ? {} : { aoApagar: () => apaga(g) });
}
function formFixa(f) {
  formulario(f ? 'Despesa fixa' : 'Nova despesa fixa', [
    { k: 'descricao', r: 'Descrição', t: 'texto', obrig: true, inteiro: true, ph: 'Ex.: Conta de luz' },
    { k: 'valor', r: 'Valor médio', t: 'dinheiro' }, { k: 'dia', r: 'Dia do vencimento', t: 'numero' },
    { k: 'categoria', r: 'Categoria', t: 'select', op: CAT_GASTO },
  ], f || { categoria: 'Contas (luz, água, internet)' }, (v) => { if (f) { Object.assign(f, v); salva(f, true); } else novo('fixa', v); mudou(); }, f ? { aoApagar: () => apaga(f) } : {});
}

// ------------------------------------------------------------ WI-FI
DESENHA.wifi = function () {
  const el = $('#t-wifi');
  const ws = daCasa('wifi');
  el.innerHTML = `${cabSub('Wi-Fi', true)}
    ${ws.map((w) => `<div class="cartao"><div class="titulo-linha"><div style="flex:1;min-width:0"><div class="t" style="font-weight:700;font-size:17px">${esc(w.rede)}</div>
      <div class="meta nota" style="margin-top:2px">${esc([w.faixa, w.visitantes ? 'visitantes' : '', w.local].filter(Boolean).join(' · '))}</div></div><button class="botao peq" data-wf="${w.id}">Editar</button></div>
      <div class="campos" style="margin-top:10px">${campo('Senha', `<span class="segredo" data-senha="${w.id}">••••••••</span>`, true)}</div>
      <div class="botoes"><button class="botao peq" data-ver="${w.id}">Mostrar</button><button class="botao peq" data-copia="${w.id}">${IC.copiar} Copiar senha</button><button class="botao peq" data-copianome="${w.id}">Copiar nome</button></div></div>`).join('')
    || '<div class="vazio">Nenhuma rede cadastrada</div>'}`;
  $('#sub-novo', el).addEventListener('click', () => formWifi(null));
  $$('[data-wf]', el).forEach((b) => b.addEventListener('click', () => formWifi(pega(b.dataset.wf))));
  $$('[data-ver]', el).forEach((b) => b.addEventListener('click', () => { const s = $(`[data-senha="${b.dataset.ver}"]`, el); const w = pega(b.dataset.ver); const vis = s.textContent !== '••••••••'; s.textContent = vis ? '••••••••' : (w.senha || '(sem senha)'); b.textContent = vis ? 'Mostrar' : 'Esconder'; }));
  $$('[data-copia]', el).forEach((b) => b.addEventListener('click', () => copiar(pega(b.dataset.copia).senha || '', 'Senha copiada')));
  $$('[data-copianome]', el).forEach((b) => b.addEventListener('click', () => copiar(pega(b.dataset.copianome).rede || '', 'Nome da rede copiado')));
};
function formWifi(w) {
  formulario(w ? 'Editar rede' : 'Nova rede', [
    { k: 'rede', r: 'Nome da rede', t: 'texto', obrig: true, inteiro: true }, { k: 'senha', r: 'Senha', t: 'texto', inteiro: true },
    { k: 'faixa', r: 'Faixa', t: 'select', op: ['', '2,4 GHz', '5 GHz', '2,4 e 5 GHz', '6 GHz'] }, { k: 'visitantes', r: 'Rede de visitantes', t: 'simnao' },
    { k: 'local', r: 'Onde fica o roteador / repetidor', t: 'texto', inteiro: true }, { k: 'nota', r: 'Notas', t: 'area' },
  ], w || {}, (v) => { if (w) { Object.assign(w, v); salva(w, true); } else novo('wifi', v); mudou(); }, w ? { aoApagar: () => apaga(w) } : {});
}

// ------------------------------------------------------------ AUTOMAÇÃO
// Catálogo: [id na App Store, nome, grupo, link que abre o app direto (só os que temos certeza)]
const CATALOGO_APPS = [
  ['1110145103', 'Casa (Apple)', 'Casa inteligente', 'com.apple.home://'], ['1462947752', 'Atalhos', 'Casa inteligente', 'shortcuts://'],
  ['680819774', 'Google Home', 'Casa inteligente', 'googlehome://'], ['944011620', 'Alexa', 'Casa inteligente', 'alexa://'],
  ['1222822904', 'SmartThings', 'Casa inteligente'], ['1115101477', 'Smart Life', 'Casa inteligente'], ['1034649547', 'Tuya', 'Casa inteligente'],
  ['1035163158', 'eWeLink (Sonoff)', 'Casa inteligente'], ['1458915356', 'Positivo Casa Inteligente', 'Casa inteligente'], ['957323480', 'Xiaomi Home', 'Casa inteligente'],
  ['1055281310', 'Philips Hue', 'Casa inteligente'], ['1472718009', 'TP-Link Tapo', 'Casa inteligente'], ['1482385419', 'Izy Smart (Intelbras)', 'Casa inteligente'],
  ['993504342', 'LG ThinQ', 'Ar e eletrodomésticos'], ['1557849398', 'Daikin Smart AC', 'Ar e eletrodomésticos'], ['1254346490', 'Midea (MSmartHome)', 'Ar e eletrodomésticos'],
  ['1167857672', 'GREE+', 'Ar e eletrodomésticos'], ['6741481933', 'Electrolux Home', 'Ar e eletrodomésticos'],
  ['1478264723', 'Mibo Smart (Intelbras)', 'Câmeras e alarme'], ['1027639090', 'AMT Mobile V3 (alarme)', 'Câmeras e alarme'], ['1087803190', 'Hik-Connect', 'Câmeras e alarme'],
  ['886947564', 'EZVIZ', 'Câmeras e alarme'], ['981863450', 'Yoosee', 'Câmeras e alarme'], ['926252661', 'Ring', 'Câmeras e alarme'],
  ['1121080703', 'Winker', 'Condomínio'], ['945419466', 'TownSq', 'Condomínio'],
  ['6504274697', 'Roomba Home', 'Robôs e som'], ['1462875428', 'Roborock', 'Robôs e som'], ['1488977981', 'Sonos', 'Robôs e som'],
];
const ICONES_APP = {"993504342":"Purple221/v4/9d/56/49/9d564941-6c8a-5264-1fb7-36f1cdda8048/AppIcon-0-0-1x_U007emarketing-0-8-0-0-85-220.png","1222822904":"Purple221/v4/e4/47/77/e4477749-d5ff-cc4c-84c5-00aef7030bd9/AppIcon-0-0-1x_U007epad-0-1-0-85-220.png","1121080703":"Purple211/v4/b4/dc/d6/b4dcd697-618e-ba06-6d1b-100f6ac8d9fe/AppIcon-0-0-1x_U007emarketing-0-11-0-85-220.png","1557849398":"Purple211/v4/dd/29/1d/dd291ddd-012c-87fc-f488-4599c53ef143/AppIcon-0-0-1x_U007emarketing-0-8-0-85-220.png","680819774":"Purple211/v4/ba/be/97/babe97ce-d6b9-ebfb-313f-5a5a35d65ed6/logo_home_app_color-0-0-1x_U007epad-0-0-0-1-0-0-0-85-220.png","944011620":"Purple221/v4/a1/b8/ed/a1b8ed18-a0ca-954f-5be7-2d9cf1311dec/AppIconRelease-0-1x_U007epad-0-0-0-10-0-0-0-85-220-0.png","1034649547":"Purple211/v4/d5/08/45/d50845a9-1407-41b0-05ec-546e29d2f83b/AppIcon-0-0-1x_U007emarketing-0-8-0-0-85-220.png","1115101477":"Purple221/v4/2b/d8/e8/2bd8e8c5-e99c-d862-6243-c4f60da00367/AppIcon-0-0-1x_U007emarketing-0-8-0-0-85-220.png","1035163158":"Purple211/v4/71/f4/9c/71f49c7b-1bf6-71c5-249b-d091c4c2f5ed/AppIcon-0-0-1x_U007emarketing-0-6-0-85-220.png","1458915356":"Purple211/v4/a3/1d/b0/a31db013-7c59-5e01-3801-09564b0dc09a/AppIcon-0-0-1x_U007emarketing-0-8-0-85-220.png","957323480":"Purple221/v4/fb/86/a6/fb86a64b-a375-b630-b067-6b145e14b0fb/AppIcon-0-0-1x_U007emarketing-0-8-0-sRGB-0-85-220.png","1055281310":"Purple211/v4/71/e2/74/71e2741e-110d-db23-56e2-f2d3a45c8877/AppIcon-0-0-1x_U007epad-0-1-0-85-220.png","1472718009":"Purple221/v4/1a/45/ea/1a45ea79-3e4a-3e31-1d3f-dd42a1da0ecc/AppIcon-0-0-1x_U007epad-0-11-0-sRGB-85-220.png","1482385419":"Purple211/v4/b7/f4/8e/b7f48ea6-067e-3455-7080-0dafa0006f00/AppIcon-0-0-1x_U007emarketing-0-7-0-0-85-220.png","1478264723":"Purple221/v4/69/36/6c/69366c7a-6e2c-336f-62fe-f622c96b966e/AppIcon-0-0-1x_U007emarketing-0-6-0-85-220.png","1027639090":"Purple211/v4/0c/5b/08/0c5b08a7-c9ca-de56-7626-d9192e7030ef/AppIcon-0-0-1x_U007emarketing-0-0-0-6-0-0-85-220.png","1087803190":"Purple211/v4/17/ae/9b/17ae9b96-e540-9389-940a-eac837c40c62/AppIcon-0-0-1x_U007emarketing-0-8-0-85-220.png","886947564":"Purple221/v4/21/b7/93/21b793d3-482d-9fff-14f9-2239ce4635f7/AppIcon-0-0-1x_U007emarketing-0-11-0-sRGB-85-220.png","981863450":"Purple221/v4/c9/3d/ac/c93dac81-7247-0738-15f7-4bd79cfbe8b1/AppIcon-0-0-1x_U007epad-0-1-0-sRGB-85-220.png","926252661":"Purple221/v4/6f/6d/2d/6f6d2de1-b013-6421-afbd-f0ad88894b46/AppIcon-NH-0-0-1x_U007epad-0-1-0-85-220.png","945419466":"Purple211/v4/8f/6e/64/8f6e6493-873b-ec07-33e9-a8a3124dce28/AppIcon-0-1x_U007emarketing-0-8-0-85-220-0.png","1254346490":"Purple221/v4/fd/12/56/fd125631-349e-7e6c-bc1a-df3f5f65fb77/AppIcon-0-0-1x_U007emarketing-0-8-0-85-220.png","1167857672":"Purple221/v4/3a/38/a8/3a38a83f-e9f8-5e8a-d039-d492fe65629f/AppIcon-0-0-1x_U007emarketing-0-6-0-sRGB-85-220.png","6741481933":"Purple211/v4/98/df/58/98df585b-ed7e-f638-934a-68b489c2e16a/AppIcon-0-0-1x_U007emarketing-0-8-0-85-220.png","6504274697":"Purple211/v4/79/68/e9/7968e95d-ed7f-6bed-988f-b6c34ecb1b9e/AppIconStore-0-0-1x_U007epad-0-1-85-220.png","1462875428":"Purple221/v4/7a/f5/d7/7af5d7da-c13f-5ba2-9e73-9c419a33179e/AppIcon-0-0-1x_U007emarketing-0-8-0-85-220.png","1488977981":"Purple221/v4/08/60/67/086067f9-6380-afd2-02fb-44d0c27677d7/AppIcon-0-0-1x_U007epad-0-1-0-85-220.png","1110145103":"Purple211/v4/95/9a/a1/959aa187-4f53-49d8-b416-2c09f4500ec1/homeCalistoga-0-0-1x_U007epad-0-1-0-85-220.png","1462947752":"Purple211/v4/f6/5b/c6/f65bc62e-7203-4812-a481-3d6204e10896/shortcutsCalistoga-0-0-1x_U007epad-0-1-0-85-220.png"};
// nomes antigos (antes do catálogo) → id
const NOMES_ANTIGOS = { 'lg thinq': '993504342', smartthings: '1222822904', winker: '1121080703', 'daikin onecta': '1557849398' };
const doCatalogo = (id) => CATALOGO_APPS.find((c) => c[0] === id);
function iconeApp(a) {
  const ext = lerJSON('ic-apps-extra', {});
  const p = ext[a.loja] || ICONES_APP[a.loja];
  const u = a.icone || (p ? (p.startsWith('http') ? p : `https://is1-ssl.mzstatic.com/image/thumb/${p}/100x100bb.jpg`) : '');
  const ini = esc((a.nome || '?').trim().slice(0, 1).toUpperCase());
  return `<span class="app-ic" style="--c:${corDe(a.nome || '')}">${ini}${u ? `<img src="${esc(u)}" alt="" loading="lazy" onerror="this.remove()">` : ''}</span>`;
}
// abre o app: direto quando sabemos o link; senão a página dele na App Store (que mostra "Abrir")
function abrirApp(a) {
  const loja = a.loja ? `https://apps.apple.com/br/app/id${a.loja}` : '';
  const direto = (a.url && !/apps\.apple\.com\/.*search/.test(a.url)) ? a.url : (doCatalogo(a.loja) || [])[3];
  if (!direto) { abrirLink(loja || a.url); return; }
  if (/^https?:/.test(direto)) { abrirLink(direto); return; }
  location.href = direto;
  if (loja) setTimeout(() => { if (document.visibilityState === 'visible') abrirLink(loja); }, 1600);
}
// liga registros antigos ao catálogo (ícone e App Store certa)
function migraAutom(as) {
  as.forEach((a) => {
    if (a.loja) return;
    const id = NOMES_ANTIGOS[(a.nome || '').toLowerCase()] || (CATALOGO_APPS.find((c) => c[1].toLowerCase() === (a.nome || '').toLowerCase()) || [])[0];
    if (!id) return;
    a.loja = id; if (/apps\.apple\.com\/.*search/.test(a.url || '')) a.url = '';
    if (a.nome === 'Daikin Onecta') a.nome = 'Daikin Smart AC';
    salva(a, true);
  });
}
let EDITA_AUTOM = false;
DESENHA.automacao = function () {
  const el = $('#t-automacao');
  const as = daCasa('automacao').sort((a, b) => (a.ordem ?? 0) - (b.ordem ?? 0));
  const cs = daCasa('comando').sort((a, b) => (a.ordem ?? 0) - (b.ordem ?? 0));
  migraAutom(as);
  const titulo = `<button class="voltar" data-vai="mais">‹ Mais</button>
    <div class="titulo-linha"><h1>Automação</h1><button class="botao peq" id="au-editar">${EDITA_AUTOM ? 'Pronto' : 'Editar'}</button></div>`;
  if (EDITA_AUTOM) {
    el.innerHTML = `${titulo}
      <h2>Apps</h2>
      <div class="cartao lista" id="au-lista-apps">${as.map((a) => `<div class="item" data-arrasta="${a.id}"><span class="alca-arrasta">${IC_ALCA}</span>${iconeApp(a)}
        <button class="corpo toca" data-ea="${a.id}" style="text-align:left"><div class="t">${esc(a.nome)}</div>${a.desc ? `<div class="meta">${esc(a.desc)}</div>` : ''}</button><span class="seta">›</span></div>`).join('') || '<div class="vazio">Nenhum app</div>'}</div>
      <h2>Home Assistant</h2>
      <div class="cartao lista"><button class="item toca" id="ha-config" style="text-align:left"><div class="corpo"><div class="t">${haConf() ? 'Conectado' : 'Conectar'}</div>${haConf() ? `<div class="meta">${plural((haConf().entidades || []).length, 'aparelho', 'aparelhos')}</div>` : ''}</div><span class="seta">›</span></button>
        ${haConf() ? '<button class="item toca" id="ha-escolher" style="text-align:left"><div class="corpo"><div class="t">Escolher aparelhos</div></div><span class="seta">›</span></button>' : ''}</div>
      <h2>Comandos</h2>
      <div class="cartao lista" id="au-lista-cmd">${cs.map((c) => `<div class="item" data-arrasta="${c.id}"><span class="alca-arrasta">${IC_ALCA}</span>
        <button class="corpo toca" data-ec="${c.id}" style="text-align:left"><div class="t">${esc(c.nome)}</div></button><span class="seta">›</span></div>`).join('') || '<div class="vazio">Nenhum comando</div>'}</div>`;
    const reordena = (ids) => { ids.forEach((id, j) => { const x = pega(id); if (x && x.ordem !== j) { x.ordem = j; salva(x, true); } }); mudou(); };
    ligaArrastar($('#au-lista-apps', el), reordena); ligaArrastar($('#au-lista-cmd', el), reordena);
  } else {
    const comHA = (haConf()?.entidades || []).length > 0;
    el.innerHTML = `${titulo}
      <div id="ha-box"></div>
      ${comHA ? '<h2>Apps</h2>' : ''}
      <div class="grade-apps">${as.map((a) => `<button class="app" data-abre-app="${a.id}">${iconeApp(a)}<span>${esc(a.nome)}</span></button>`).join('')}
        <button class="app" id="au-add">${'<span class="app-ic novo">+</span>'}<span>Adicionar</span></button></div>
      <h2>Comandos <a class="mais" id="au-novo-cmd">+ Novo</a></h2>
      ${cs.length ? `<div class="cmds">${cs.map((c) => `<button class="cmd" data-cmd="${c.id}">${IC.raio}<span>${esc(c.nome)}</span></button>`).join('')}</div>`
        : '<div class="vazio">Nenhum comando</div>'}`;
    $('#au-add', el).addEventListener('click', catalogoApps);
    $('#au-novo-cmd', el).addEventListener('click', () => formComando(null));
    $$('[data-abre-app]', el).forEach((b) => b.addEventListener('click', () => abrirApp(pega(b.dataset.abreApp))));
    $$('[data-cmd]', el).forEach((b) => b.addEventListener('click', () => {
      const c = pega(b.dataset.cmd); location.href = 'shortcuts://run-shortcut?name=' + encodeURIComponent(c.atalho || c.nome);
    }));
  }
  $('#au-editar', el)?.addEventListener('click', () => { EDITA_AUTOM = !EDITA_AUTOM; desenhaTela(); });
  $('#ha-config', el)?.addEventListener('click', formHA);
  $('#ha-escolher', el)?.addEventListener('click', escolheAparelhosHA);
  if (!EDITA_AUTOM) ligaHA();
  $$('[data-ea]', el).forEach((b) => b.addEventListener('click', () => formAutom(pega(b.dataset.ea))));
  $$('[data-ec]', el).forEach((b) => b.addEventListener('click', () => formComando(pega(b.dataset.ec))));
  atualizaIconesApps(as);
};
// os ícones da App Store mudam de endereço quando o app troca de ícone: renova 1x por mês
async function atualizaIconesApps(as) {
  const ult = Number(lerPref('ic-apps-quando', 0));
  if (!navigator.onLine || Date.now() - ult < 30 * 864e5) return;
  const ids = [...new Set([...as.map((a) => a.loja).filter(Boolean), ...CATALOGO_APPS.map((c) => c[0])])];
  try {
    const r = await fetch(`https://itunes.apple.com/lookup?country=br&id=${ids.join(',')}`); if (!r.ok) return;
    const ext = {}; (await r.json()).results.forEach((x) => { if (x.artworkUrl100) ext[x.trackId] = x.artworkUrl100; });
    gravarPref('ic-apps-extra', JSON.stringify(ext)); gravarPref('ic-apps-quando', Date.now());
  } catch { /* sem internet: fica com os ícones que já tem */ }
}
function addApp(id, nome, icone) {
  if (daCasa('automacao').some((a) => a.loja === id)) return false;
  novo('automacao', { nome, loja: id, icone: doCatalogo(id) ? '' : (icone || ''), desc: '', url: '', ordem: daCasa('automacao').length });
  return true;
}
function catalogoApps() {
  const tem = () => new Set(daCasa('automacao').map((a) => a.loja));
  const linha = (id, nome, sub, icone) => `<div class="item">${iconeApp({ nome, loja: id, icone })}<div class="corpo"><div class="t">${esc(nome)}</div>${sub ? `<div class="meta">${esc(sub)}</div>` : ''}</div>
    ${tem().has(id) ? '<span class="pilula c">✓</span>' : `<button class="botao peq" data-add="${id}" data-nome="${esc(nome)}" data-ic="${esc(icone || '')}">Adicionar</button>`}</div>`;
  const corpo = abreFolha('Adicionar app', '', `<div class="form" style="margin-bottom:10px"><div class="f inteiro"><input type="search" id="au-busca" placeholder="Procurar app…" enterkeyhint="search"></div></div>
    <div id="au-res"></div>`, { aoFechar: () => desenhaTela() });
  const res = $('#au-res', corpo); let tempo, ultimaBusca = '';
  function lista(q) {
    const nq = q.trim().toLowerCase();
    const achados = CATALOGO_APPS.filter((c) => !nq || c[1].toLowerCase().includes(nq) || c[2].toLowerCase().includes(nq));
    const grupos = [...new Set(achados.map((c) => c[2]))];
    res.innerHTML = grupos.map((g) => `<h2 style="margin-top:6px">${g}</h2><div class="cartao lista">${achados.filter((c) => c[2] === g).map((c) => linha(c[0], c[1])).join('')}</div>`).join('')
      + (nq.length >= 2 ? '<h2>Na App Store</h2><div class="cartao lista" id="au-loja"><div class="vazio">Procurando…</div></div>' : '');
    liga();
    clearTimeout(tempo);
    if (nq.length >= 2) tempo = setTimeout(() => buscaLoja(q), 450);
  }
  async function buscaLoja(q) {
    ultimaBusca = q;
    try {
      const r = await fetch(`https://itunes.apple.com/search?country=br&entity=software&limit=8&term=${encodeURIComponent(q)}`);
      const d = await r.json(); if (q !== ultimaBusca) return;
      const box = $('#au-loja', corpo); if (!box) return;
      const fora = d.results.filter((x) => !doCatalogo(String(x.trackId)));
      box.innerHTML = fora.map((x) => linha(String(x.trackId), x.trackName, x.sellerName, x.artworkUrl100)).join('') || '<div class="vazio">Nada encontrado</div>';
      liga();
    } catch { const box = $('#au-loja', corpo); if (box) box.innerHTML = '<div class="vazio">Sem internet</div>'; }
  }
  function liga() {
    $$('[data-add]', res).forEach((b) => b.addEventListener('click', () => {
      addApp(b.dataset.add, b.dataset.nome, b.dataset.ic); mudou();
      b.outerHTML = '<span class="pilula c">✓</span>'; toast(b.dataset.nome + ' adicionado');
    }));
  }
  $('#au-busca', corpo).addEventListener('input', (e) => lista(e.target.value));
  lista('');
}
function formAutom(a) {
  formulario(a.nome, [
    { k: 'nome', r: 'Nome', t: 'texto', obrig: true }, { k: 'desc', r: 'O que controla', t: 'texto', ph: 'Ex.: ar da sala, geladeira' },
    { k: 'comodo', r: 'Cômodo', t: 'select', op: opComodos }, { k: 'item', r: 'Aparelho', t: 'select', op: () => [['', '—'], ...daCasa('item').map((i) => [i.id, i.nome])] },
    { k: 'url', r: 'Link para abrir (opcional)', t: 'texto', inteiro: true },
  ], a, (v) => { Object.assign(a, v); salva(a, true); mudou(); }, { aoApagar: () => apaga(a) });
}
function formComando(c) {
  formulario(c ? 'Comando' : 'Novo comando', [
    { k: 'nome', r: 'Nome do botão', t: 'texto', obrig: true, ph: 'Ex.: Ligar ar da sala' },
    { k: 'atalho', r: 'Nome do Atalho no iPhone', t: 'texto', ph: 'Igual ao nome do botão', dica: 'Nome exato do atalho no app Atalhos' },
    { k: 'comodo', r: 'Cômodo', t: 'select', op: opComodos }, { k: 'item', r: 'Aparelho', t: 'select', op: () => [['', '—'], ...daCasa('item').map((i) => [i.id, i.nome])] },
  ], c || {}, (v) => { if (c) { Object.assign(c, v); salva(c, true); } else novo('comando', { ...v, ordem: daCasa('comando').length }); mudou(); }, c ? { aoApagar: () => apaga(c) } : {});
}

// ------------------------------------------------------------ SEGURANÇA (alarme, câmeras, sensores)
const TIPOS_SEG = [['alarme', 'Alarme'], ['camera', 'Câmera'], ['sensor', 'Sensor de janela/porta'], ['outro', 'Outro']];
DESENHA.seguranca = function () {
  const el = $('#t-seguranca');
  const ds = daCasa('seguranca');
  const grupo = (tipo, titulo) => { const l = ds.filter((d) => d.tipoDisp === tipo); return l.length ? `<h2>${titulo}</h2><div class="cartao lista">${l.map((d) => `<div class="item"><button class="corpo toca" data-seg="${d.id}" style="text-align:left"><div class="t">${esc(d.nome)}</div><div class="meta">${esc([d.local, d.marca, d.app].filter(Boolean).join(' · '))}</div></button>${d.url ? `<button class="botao peq" data-abre-seg="${d.id}">Abrir app</button>` : ''}</div>`).join('')}</div>` : ''; };
  el.innerHTML = `${cabSub('Segurança', true)}
    ${ds.length ? TIPOS_SEG.map(([k, t]) => grupo(k, t)).join('') : '<div class="cartao lista"><div class="vazio">Nenhum dispositivo cadastrado</div></div>'}`;
  $('#sub-novo', el).addEventListener('click', () => formSeg(null));
  $$('[data-seg]', el).forEach((b) => b.addEventListener('click', () => formSeg(pega(b.dataset.seg))));
  $$('[data-abre-seg]', el).forEach((b) => b.addEventListener('click', () => abrirLink(pega(b.dataset.abreSeg).url)));
};
function formSeg(d) {
  formulario(d ? 'Dispositivo' : 'Novo dispositivo', [
    { k: 'tipoDisp', r: 'Tipo', t: 'select', op: TIPOS_SEG }, { k: 'nome', r: 'Nome', t: 'texto', obrig: true },
    { k: 'comodo', r: 'Cômodo', t: 'select', op: opComodos }, { k: 'local', r: 'Onde fica (detalhe)', t: 'texto' },
    { k: 'marca', r: 'Marca / modelo', t: 'texto' },
    { k: 'app', r: 'App que usa', t: 'texto' }, { k: 'url', r: 'Link do app', t: 'texto' },
    { k: 'empresa', r: 'Empresa de monitoramento / contato', t: 'texto', inteiro: true },
    { k: 'item', r: 'Aparelho', t: 'select', op: () => [['', '—'], ...daCasa('item').map((i) => [i.id, i.nome])] },
    { k: 'nota', r: 'Observações (senhas, zonas, códigos)', t: 'area' },
  ], d || { tipoDisp: 'camera' }, (v) => { if (d) { Object.assign(d, v); salva(d, true); } else novo('seguranca', v); mudou(); }, d ? { aoApagar: () => apaga(d) } : {});
}

// ------------------------------------------------------------ CÔMODOS (da casa atual; as casas ficam no seletor do topo)
const reordenaIds = (ids) => { ids.forEach((id, j) => { const x = pega(id); if (x && x.ordem !== j) { x.ordem = j; salva(x, true); } }); mudou(); };
DESENHA.casas = function () {
  const el = $('#t-casas');
  el.innerHTML = `${cabSub('Cômodos', true)}
    <div class="cartao lista" id="lista-comodos">${comodos().map((x) => { const R = resumoComodo(x.id); const n = R.itens.length + R.rs.length + R.limp.length;
      return `<div class="item" data-arrasta="${x.id}"><span class="alca-arrasta" aria-label="Arrastar">${IC_ALCA}</span>
      <button class="corpo toca" data-comodo="${x.id}" style="text-align:left"><div class="t">${esc(x.nome)}</div><div class="meta">${esc([R.itens.length ? plural(R.itens.length, 'aparelho', 'aparelhos') : '', R.rs.length ? plural(R.rs.length, 'rotina', 'rotinas') : '', R.limp.length ? plural(R.limp.length, 'limpeza', 'limpezas') : ''].filter(Boolean).join(' · ') || 'vazio')}</div></button>
      ${n ? `<span class="pilula ${R.nivel}">${esc(R.status)}</span>` : ''}<span class="seta">›</span></div>`; }).join('') || '<div class="vazio">Nenhum cômodo</div>'}</div>
    `;
  $('#sub-novo', el).addEventListener('click', () => formulario('Novo cômodo', [{ k: 'nome', r: 'Nome', t: 'texto', obrig: true }], {}, (v) => { novo('comodo', { ...v, ordem: comodos().length }); mudou(); }));
  $$('[data-eco]', el).forEach((b) => b.addEventListener('click', () => { const x = pega(b.dataset.eco); formulario('Cômodo', [{ k: 'nome', r: 'Nome', t: 'texto', obrig: true }], x, (v) => { Object.assign(x, v); salva(x); }, { aoApagar: () => apaga(x) }); }));
  ligaArrastar($('#lista-comodos', el), reordenaIds);
};
function formNovaCasa() {
  formulario('Nova casa', [
    { k: 'nome', r: 'Nome', t: 'texto', obrig: true, ph: 'Ex.: Casa de praia' }, { k: 'modelos', r: 'Já criar cômodos, rotinas e limpeza padrão', t: 'simnao' },
  ], { modelos: true }, (v) => { criaCasa(v.nome, v.modelos); toast('Casa criada'); });
}
function formCasa(x) {
  formulario('Casa', [{ k: 'nome', r: 'Nome', t: 'texto', obrig: true }, { k: 'endereco', r: 'Endereço', t: 'texto', inteiro: true }, { k: 'nota', r: 'Notas', t: 'area' }], x,
    (v) => { Object.assign(x, v); salva(x); }, { aoApagar: () => { todos().filter((r) => r.casa === x.id).forEach((r) => { r.apagado = true; salva(r, true); }); apaga(x); CASA = ''; }, confirmaApagar: `Apagar "${x.nome}" e TUDO dela (rotinas, listas, itens, gastos) nos dois celulares?` });
}
// ------------------------------------------------------------ arrastar para reordenar (dedo ou mouse, pela alça ≡)
const IC_ALCA = '<svg viewBox="0 0 24 24"><path d="M5 8h14M5 12h14M5 16h14"/></svg>';
let ARRASTANDO = false;
function ligaArrastar(lista, aoSoltar) {
  if (!lista) return;
  lista.addEventListener('pointerdown', (e) => {
    const alca = e.target.closest('.alca-arrasta'); if (!alca) return;
    e.preventDefault();
    const linha = alca.closest('[data-arrasta]');
    const ordemAntes = $$('[data-arrasta]', lista).map((x) => x.dataset.arrasta).join();
    ARRASTANDO = true; linha.classList.add('arrastando');
    navigator.vibrate?.(10);
    let rolar = 0, ultimoY = e.clientY; const y0 = e.clientY;
    const rola = setInterval(() => { if (rolar) { window.scrollBy(0, rolar); posiciona(ultimoY); } }, 16);
    function posiciona(y) {
      const outras = $$('[data-arrasta]', lista).filter((x) => x !== linha);
      const antes = outras.find((x) => { const r = x.getBoundingClientRect(); return y < r.top + r.height / 2; });
      if (antes) { if (linha.nextElementSibling !== antes) lista.insertBefore(linha, antes); }
      else if (lista.lastElementChild !== linha) lista.appendChild(linha);
    }
    const move = (ev) => {
      ultimoY = ev.clientY; posiciona(ev.clientY);
      // rola a tela sozinho perto das bordas (só depois de começar a arrastar)
      rolar = Math.abs(ev.clientY - y0) < 12 ? 0 : ev.clientY < 110 ? -8 : ev.clientY > innerHeight - 140 ? 8 : 0;
    };
    const solta = () => {
      clearInterval(rola);
      removeEventListener('pointermove', move); removeEventListener('pointerup', solta); removeEventListener('pointercancel', solta);
      linha.classList.remove('arrastando'); ARRASTANDO = false;
      const ids = $$('[data-arrasta]', lista).map((x) => x.dataset.arrasta);
      if (ids.join() !== ordemAntes) aoSoltar(ids); else if (redesenhoPendente) desenhaTela();
    };
    // escuta na janela: a linha muda de lugar na lista enquanto arrasta
    addEventListener('pointermove', move); addEventListener('pointerup', solta); addEventListener('pointercancel', solta);
  });
}

// ------------------------------------------------------------ AJUSTES E SINCRONIZAÇÃO
DESENHA.ajustes = function () {
  const el = $('#t-ajustes');
  const modo = CFG?.modo === 'github' ? `GitHub: ${esc(CFG.repo)}` : CFG?.modo === 'teste' ? 'Modo de teste (PC)' : 'Só neste celular';
  el.innerHTML = `${cabSub('Ajustes')}
    <div class="cartao"><div class="campos">${campo('Seu nome', esc(CFG?.nome || '—'))}${campo('Sincronização', modo)}${campo('Última sincronização', META.ultima ? horaDe(META.ultima) : '—', true)}</div>
      <div class="botoes"><button class="botao principal" id="aj-editar">Alterar</button>${CFG?.modo === 'github' ? '<button class="botao" id="aj-codigo">Código para o outro celular</button>' : ''}</div></div>
    <h2>Notificações</h2>
    <div class="cartao" id="aj-notif"></div>
    <h2>Cópia de segurança</h2>
    <div class="cartao"><p class="nota" style="margin-top:0">Cópia de todos os dados, sem as fotos.</p>
      <div class="botoes"><button class="botao" id="aj-backup">${IC.enviar} Baixar cópia (JSON)</button></div></div>
    <h2>Este celular</h2>
    <div class="cartao"><p class="nota" style="margin-top:0">Recarrega os dados deste celular a partir do GitHub.</p>
      <div class="botoes"><button class="botao perigo" id="aj-limpar">Baixar tudo de novo</button></div></div>`;
  $('#aj-editar').addEventListener('click', () => formAjustes(false));
  desenhaNotif($('#aj-notif', el));
  $('#aj-codigo', el)?.addEventListener('click', () => {
    const cod = 'MC1:' + btoa(JSON.stringify({ repo: CFG.repo, chave: CFG.chave }));
    const corpo = abreFolha('Código para o outro celular', '', `<p class="nota" style="margin-top:0">Código de acesso aos dados. Envie apenas a quem deve ter acesso.</p>
      <div class="campo" style="margin-top:10px"><div class="v segredo" style="font-size:12px">${esc(cod)}</div></div>
      <div class="botoes"><button class="botao principal largo" id="cod-copiar">${IC.copiar} Copiar código</button></div>`);
    $('#cod-copiar', corpo).addEventListener('click', () => copiar(cod, 'Código copiado'));
  });
  $('#aj-backup').addEventListener('click', () => compartilhaArquivo(`monitor-casa-${hojeIso()}.json`, 'application/json', JSON.stringify({ versao: 1, gravado: Date.now(), regs: DB.regs }, null, 1)));
  $('#aj-limpar').addEventListener('click', async () => {
    if (Object.keys(PEND).length && !confirm('Há mudanças que ainda não foram enviadas. Elas serão perdidas. Continuar?')) return;
    if (!confirm('Apagar os dados deste celular e baixar tudo de novo?')) return;
    DB = { regs: {} }; PEND = {}; META = {}; salvaLocal(); desenhaTela(); await sincroniza(true); toast('Dados baixados de novo');
  });
};
// ------------------------------------------------------------ NOTIFICAÇÕES (push)
/* O celular se inscreve e a inscrição vai junto com os dados (registro "push"). Todo dia às 8h um robô do
   GitHub (no repositório de dados) lê a agenda e manda os avisos para cada inscrição. */
const VAPID_PUBLICA = 'BMHOOGYbnNyDB-4n6uQbZ1WPrwJ0YLRqfD21yCw6Zg5PoOtmbsCUvZtQuwRf1Vfi3IHFHxoK-MnvBYmHixSDGWQ';
const TIPOS_AVISO = [['hoje', 'Vence hoje'], ['atrasadas', 'Atrasadas'], ['antecipado', 'Aviso antecipado'], ['comprar', 'Comprar antes'], ['lixo', 'Lixo (véspera)'], ['funcionarios', 'Equipe do dia'], ['garantias', 'Garantias']];
const minhaInscricao = () => pega(lerPref('push-id'));
function b64urlParaBytes(s) { const b = atob(s.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (s.length % 4)) % 4)); return Uint8Array.from(b, (c) => c.charCodeAt(0)); }
function estadoPush() {
  if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) {
    const iphone = /iPhone|iPad/.test(navigator.userAgent);
    const instalado = navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;
    return iphone && !instalado ? 'instalar' : 'sem-suporte';
  }
  if (Notification.permission === 'denied') return 'negado';
  return minhaInscricao() ? 'ativo' : 'inativo';
}
function desenhaNotif(box) {
  if (!box) return;
  const st = estadoPush(); const ins = minhaInscricao();
  const txt = {
    instalar: 'Instale o app na Tela de Início e abra pelo ícone.',
    'sem-suporte': 'Precisa do iOS 16.4 ou mais novo.',
    negado: 'Bloqueadas. Libere em Ajustes do iPhone › Notificações › Casa.',
    inativo: 'Resumo diário às 8h.',
    ativo: '',
  }[st];
  box.innerHTML = `${txt ? `<p class="nota" style="margin:0 0 4px">${txt}</p>` : ''}
    ${st === 'ativo' ? `<div class="linhas-sw">${TIPOS_AVISO.map(([k, t]) => `<label class="sim-nao"><span>${t}</span><input type="checkbox" class="sw" data-aviso="${k}"${(ins.prefs || {})[k] !== false ? ' checked' : ''}></label>`).join('')}</div>
      <p class="nota">Enviadas diariamente às 8h.</p>` : ''}
    <div class="botoes">
      ${st === 'inativo' ? '<button class="botao principal largo" id="push-ativar">Ativar notificações</button>' : ''}
      ${st === 'ativo' ? '<button class="botao peq" id="push-teste">Testar</button><button class="botao peq perigo" id="push-desativar">Desativar</button>' : ''}
    </div>`;
  $('#push-ativar', box)?.addEventListener('click', async () => {
    if (!sincroniza_ligada()) { toast('Ligue a sincronização com o GitHub primeiro'); return; }
    try {
      const perm = await Notification.requestPermission();
      if (perm !== 'granted') { toast('Permissão não dada'); desenhaNotif(box); return; }
      const reg = await navigator.serviceWorker.ready;
      let sub = await reg.pushManager.getSubscription();
      if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64urlParaBytes(VAPID_PUBLICA) });
      const j = sub.toJSON();
      // se este celular já tinha uma inscrição antiga com o mesmo endereço, reaproveita
      const velha = todos().find((r) => r.tipo === 'push' && r.endpoint === j.endpoint);
      const r = velha || novo('push', { casa: '' });
      Object.assign(r, { nome: CFG.nome, endpoint: j.endpoint, chaves: j.keys, aparelho: /iPhone/.test(navigator.userAgent) ? 'iPhone' : 'outro', prefs: r.prefs || {}, ativo: true });
      salva(r, true);
      gravarPref('push-id', r.id);
      toast('Notificações ativadas'); desenhaNotif(box);
    } catch (e) { toast('Falha ao ativar: ' + (e.message || e)); }
  });
  $('#push-teste', box)?.addEventListener('click', async () => {
    const reg = await navigator.serviceWorker.ready;
    reg.showNotification('monitor casa', { body: 'Teste: as notificações deste celular estão funcionando.', icon: 'icones/icone-192.png', tag: 'teste' });
  });
  $('#push-desativar', box)?.addEventListener('click', async () => {
    try { const reg = await navigator.serviceWorker.ready; const sub = await reg.pushManager.getSubscription(); if (sub) await sub.unsubscribe(); } catch {}
    if (ins) apaga(ins); gravarPref('push-id', ''); toast('Notificações desativadas'); desenhaNotif(box);
  });
  $$('[data-aviso]', box).forEach((c) => c.addEventListener('change', () => { ins.prefs = { ...(ins.prefs || {}), [c.dataset.aviso]: c.checked }; salva(ins, true); }));
}
function formAjustes(primeiraVez) {
  const v = { nome: CFG?.nome || '', modo: CFG?.modo === 'local' ? 'local' : 'github', repo: CFG?.repo || '', chave: CFG?.chave || '', codigo: '' };
  formulario(primeiraVez ? 'Configurar' : 'Ajustes', [
    { k: 'nome', r: 'Seu nome', t: 'texto', obrig: true, inteiro: true, ph: 'Aparece no que você adicionar' },
    { k: 'modo', r: 'Sincronizar', t: 'select', op: [['github', 'Sim, com o GitHub (os dois celulares)'], ['local', 'Não, só neste celular']], inteiro: true },
    { k: 'codigo', r: 'Colar código (vindo do outro celular)', t: 'texto', inteiro: true, ph: 'MC1:…', dica: 'Preenche o repositório e a chave sozinho' },
    { k: 'repo', r: 'Repositório de dados', t: 'texto', inteiro: true, ph: 'dono/monitor-casa-dados' },
    { k: 'chave', r: 'Chave do GitHub', t: 'texto', inteiro: true, ph: 'github_pat_…' },
  ], v, async (o) => {
    if (o.codigo) { try { const j = JSON.parse(atob(o.codigo.replace(/^MC1:/, '').trim())); o.repo = j.repo; o.chave = j.chave; } catch { toast('Código inválido'); return false; } }
    if (o.modo === 'github' && (!o.repo || !o.chave)) { toast('Preencha o repositório e a chave (ou cole o código)'); return false; }
    const trocouRepo = CFG && CFG.modo === 'github' && CFG.repo !== o.repo;
    CFG = TESTE ? { ...CFG, nome: o.nome } : { nome: o.nome, modo: o.modo, repo: o.repo.replace(/^https:\/\/github\.com\//, '').replace(/\/$/, ''), chave: o.chave };
    gravarJSON('config', CFG);
    if (trocouRepo) { META = {}; }
    if (o.modo === 'github' || TESTE) {
      // tudo o que já existe aqui sobe junto na primeira vez
      Object.keys(DB.regs).forEach((id) => (PEND[id] = 1)); salvaLocal();
      toast('Conectando…'); await sincroniza(true);
      toast(SYNC.estado === 'ok' ? 'Sincronizado' : SYNC.erro || 'Falha na conexão');
    }
    desenhaTela(); mostraSync();
  }, { rotuloSalvar: 'Salvar' });
}

// ------------------------------------------------------------ HOME ASSISTANT (aparelhos em tempo real)
// Um registro 'ha' por casa: { url, token, entidades: [entity_id] }. Lê /api/states a cada 5 s com a tela aberta.
const HA_DOMINIOS = { climate: 'Ar-condicionado', media_player: 'TV e som', light: 'Luzes', switch: 'Tomadas e interruptores', fan: 'Ventiladores', cover: 'Portões e cortinas',
  lock: 'Fechaduras', alarm_control_panel: 'Alarme', camera: 'Câmeras', binary_sensor: 'Sensores (porta, janela, movimento)', sensor: 'Medidores', input_boolean: 'Botões' };
const HA_LIGA = ['light', 'switch', 'fan', 'input_boolean', 'media_player', 'climate'];
const HA_MODO = { off: 'Desligado', cool: 'Frio', heat: 'Quente', heat_cool: 'Automático', auto: 'Automático', dry: 'Seco', fan_only: 'Ventilar' };
const HA_EST = { on: 'Ligado', off: 'Desligado', playing: 'Tocando', paused: 'Pausado', idle: 'Ligado', standby: 'Em espera', unavailable: 'Sem sinal', unknown: '—',
  open: 'Aberto', closed: 'Fechado', opening: 'Abrindo', closing: 'Fechando', locked: 'Trancada', unlocked: 'Destrancada',
  disarmed: 'Desarmado', armed_away: 'Armado (fora)', armed_home: 'Armado (em casa)', armed_night: 'Armado (noite)', triggered: 'DISPARADO', arming: 'Armando', pending: 'Aguardando' };
const haConf = () => daCasa('ha')[0] || null;
let HA_ESTADOS = {}; let HA_ERRO = ''; let HA_TIMER = 0; let HA_FOTOS = {};
async function haPede(cfg, caminho, corpo) {
  const url = (cfg.url || '').replace(/\/+$/, '') + caminho;
  if (location.protocol === 'https:' && url.startsWith('http:')) throw new Error('Use o endereço https do Home Assistant (o iPhone bloqueia http).');
  let r;
  try {
    r = await fetch(url, { method: corpo ? 'POST' : 'GET', headers: { Authorization: 'Bearer ' + cfg.token, 'Content-Type': 'application/json' }, body: corpo ? JSON.stringify(corpo) : undefined });
  } catch { throw new Error('Não conectou. Confira o endereço, a internet e se o app está liberado no Home Assistant (veja o guia).'); }
  if (r.status === 401) throw new Error('Chave de acesso inválida.');
  if (!r.ok) throw new Error('Home Assistant respondeu erro ' + r.status + '.');
  return r;
}
async function haLeEstados(cfg) {
  const lista = await (await haPede(cfg, '/api/states')).json();
  const m = {}; lista.forEach((e) => { m[e.entity_id] = e; }); return m;
}
function haTexto(e) {
  const d = e.entity_id.split('.')[0]; const a = e.attributes || {};
  if (d === 'climate') {
    const partes = [HA_MODO[e.state] || HA_EST[e.state] || e.state];
    if (e.state !== 'off' && a.temperature != null) partes.push(`${a.temperature}°`);
    if (a.current_temperature != null) partes.push(`ambiente ${a.current_temperature}°`);
    return partes.join(' · ');
  }
  if (d === 'media_player') return [HA_EST[e.state] || e.state, a.source, a.media_title].filter(Boolean).join(' · ');
  if (d === 'sensor') return `${e.state}${a.unit_of_measurement ? ' ' + a.unit_of_measurement : ''}`;
  if (d === 'binary_sensor') {
    const dc = a.device_class || '';
    if (['door', 'window', 'garage_door', 'opening'].includes(dc)) return e.state === 'on' ? 'Aberta' : 'Fechada';
    if (['motion', 'occupancy', 'presence'].includes(dc)) return e.state === 'on' ? 'Movimento' : 'Parado';
    return e.state === 'on' ? 'Ativo' : 'Normal';
  }
  if (d === 'camera') return '';
  return HA_EST[e.state] || e.state;
}
const haNome = (e) => (e.attributes || {}).friendly_name || e.entity_id;
const haLigado = (e) => !['off', 'unavailable', 'unknown', 'standby'].includes(e.state);
function desenhaHA(box) {
  if (!box) return;
  const cfg = haConf();
  if (!cfg || !(cfg.entidades || []).length) { box.innerHTML = ''; return; }
  const ents = cfg.entidades.map((id) => HA_ESTADOS[id] || { entity_id: id, state: 'unknown', attributes: { friendly_name: '…' } });
  box.innerHTML = `<h2>Aparelhos ${HA_ERRO ? '<span class="pilula a">sem conexão</span>' : ''}</h2>
    ${HA_ERRO ? `<p class="nota" style="margin-top:0">${esc(HA_ERRO)}</p>` : ''}
    <div class="ha-grade">${ents.map((e) => {
      const d = e.entity_id.split('.')[0]; const lig = haLigado(e);
      const sem = e.state === 'unavailable';
      return `<div class="ha-card${lig && HA_LIGA.includes(d) ? ' on' : ''}${d === 'camera' ? ' cam' : ''}${sem ? ' sem' : ''}">
        ${d === 'camera' ? `<img data-ha-foto="${esc(e.entity_id)}" alt=""${HA_FOTOS[e.entity_id] ? ` src="${HA_FOTOS[e.entity_id]}"` : ''}>` : ''}
        <div class="ha-t">${esc(haNome(e))}</div><div class="ha-d">${esc(haTexto(e))}</div>
        ${d === 'climate' && lig ? `<div class="ha-temp"><button data-ha-temp="${esc(e.entity_id)}" data-d="-1">−</button><b>${e.attributes.temperature ?? '–'}°</b><button data-ha-temp="${esc(e.entity_id)}" data-d="1">+</button></div>` : ''}
        ${HA_LIGA.includes(d) && !sem ? `<input type="checkbox" class="sw" data-ha-liga="${esc(e.entity_id)}"${lig ? ' checked' : ''} aria-label="Ligar ou desligar">` : ''}
      </div>`;
    }).join('')}</div>`;
  $$('[data-ha-liga]', box).forEach((c) => c.addEventListener('change', async () => {
    const id = c.dataset.haLiga; const d = id.split('.')[0];
    try {
      await haPede(cfg, `/api/services/${d}/${c.checked ? 'turn_on' : 'turn_off'}`, { entity_id: id });
      if (HA_ESTADOS[id]) HA_ESTADOS[id].state = c.checked ? 'on' : 'off';
      setTimeout(haAtualiza, 800);
    } catch (e) { c.checked = !c.checked; toast(e.message); }
  }));
  $$('[data-ha-temp]', box).forEach((b) => b.addEventListener('click', async () => {
    const id = b.dataset.haTemp; const e = HA_ESTADOS[id]; if (!e) return;
    const passo = e.attributes.target_temp_step || 1; const nova = Math.round(((e.attributes.temperature || 23) + Number(b.dataset.d) * passo) * 10) / 10;
    e.attributes.temperature = nova; desenhaHA(box);
    try { await haPede(cfg, '/api/services/climate/set_temperature', { entity_id: id, temperature: nova }); } catch (er) { toast(er.message); }
  }));
}
async function haAtualiza() {
  const cfg = haConf(); const box = $('#ha-box');
  if (!cfg || !(cfg.entidades || []).length || !box || !box.isConnected || telaAtual !== 'automacao' || document.hidden) { clearInterval(HA_TIMER); HA_TIMER = 0; return; }
  try {
    HA_ESTADOS = await haLeEstados(cfg); HA_ERRO = '';
    for (const id of cfg.entidades.filter((x) => x.startsWith('camera.'))) {
      try { const r = await haPede(cfg, `/api/camera_proxy/${id}`); const u = URL.createObjectURL(await r.blob()); if (HA_FOTOS[id]) URL.revokeObjectURL(HA_FOTOS[id]); HA_FOTOS[id] = u; } catch { /* sem foto agora */ }
    }
  } catch (e) { HA_ERRO = e.message; }
  if (!(ARRASTANDO || document.activeElement?.closest?.('#ha-box'))) desenhaHA(box);
}
function ligaHA() {
  desenhaHA($('#ha-box'));
  if (!haConf()) return;
  if (!HA_TIMER) { haAtualiza(); HA_TIMER = setInterval(haAtualiza, 5000); }
}
document.addEventListener('visibilitychange', () => { if (!document.hidden && telaAtual === 'automacao') ligaHA(); });
function formHA() {
  const cfg = haConf();
  formulario('Home Assistant', [
    { k: 'url', r: 'Endereço', t: 'texto', inteiro: true, obrig: true, ph: 'https://xxxx.ui.nabu.casa' },
    { k: 'token', r: 'Chave de acesso', t: 'texto', inteiro: true, obrig: true, dica: 'No Home Assistant: seu perfil › Segurança › Tokens de acesso de longa duração.' },
  ], cfg || {}, async (v) => {
    v.url = v.url.trim().replace(/\/+$/, ''); v.token = v.token.trim();
    try { HA_ESTADOS = await haLeEstados(v); HA_ERRO = ''; } catch (e) { toast(e.message); return false; }
    let c = cfg; if (c) { Object.assign(c, v); salva(c, true); } else c = novo('ha', { ...v, entidades: [] });
    mudou(); setTimeout(() => escolheAparelhosHA(), 350);
  }, cfg ? { aoApagar: () => { apaga(cfg); HA_ESTADOS = {}; }, rotuloSalvar: 'Conectar' } : { rotuloSalvar: 'Conectar' });
}
async function escolheAparelhosHA() {
  const cfg = haConf(); if (!cfg) return;
  try { HA_ESTADOS = await haLeEstados(cfg); } catch (e) { toast(e.message); return; }
  const escolhidos = new Set(cfg.entidades || []);
  const todosE = Object.values(HA_ESTADOS).filter((e) => HA_DOMINIOS[e.entity_id.split('.')[0]]);
  const grupos = Object.keys(HA_DOMINIOS).filter((d) => todosE.some((e) => e.entity_id.startsWith(d + '.')));
  const corpo = abreFolha('Escolher aparelhos', '', `${grupos.map((d) => `<h2 style="margin-top:6px">${HA_DOMINIOS[d]}</h2><div class="linhas-sw">${todosE.filter((e) => e.entity_id.startsWith(d + '.')).sort((a, b) => haNome(a).localeCompare(haNome(b)))
    .map((e) => `<label class="sim-nao"><span>${esc(haNome(e))}<small>${esc(haTexto(e))}</small></span><input type="checkbox" class="sw" data-ent="${esc(e.entity_id)}"${escolhidos.has(e.entity_id) ? ' checked' : ''}></label>`).join('')}</div>`).join('') || '<div class="vazio">Nenhum aparelho encontrado</div>'}
    <div class="botoes"><button class="botao principal largo" id="ha-salvar">Salvar</button></div>`);
  $('#ha-salvar', corpo).addEventListener('click', () => {
    const ids = $$('[data-ent]', corpo).filter((c) => c.checked).map((c) => c.dataset.ent);
    const manter = (cfg.entidades || []).filter((id) => ids.includes(id)); // mantém a ordem antiga
    cfg.entidades = [...manter, ...ids.filter((id) => !manter.includes(id))]; salva(cfg, true); mudou(); fechaFolha(); ligaHA();
  });
}

// ------------------------------------------------------------ CÔMODO (tudo de um cômodo numa tela só)
let COMODO = ''; let VOLTA_COMODO = 'casas';
function abreComodo(id, de) {
  fechaFolha();
  COMODO = id; VOLTA_COMODO = de || telaAtual || 'casas';
  RAIZ.comodo = RAIZ[VOLTA_COMODO] || VOLTA_COMODO;
  vai('comodo');
}
// o que tem e o que está pendente em cada cômodo
function resumoComodo(id) {
  const rs = rotinas().filter((x) => x.r.comodo === id);
  const atras = rs.filter((x) => x.prox && diasAte(x.prox) < 0);
  const hoje = rs.filter((x) => x.prox && diasAte(x.prox) === 0);
  const limp = daCasa('limpeza').filter((t) => t.comodo === id);
  const limpVenc = limp.filter(tarefaVence);
  const itens = daCasa('item').filter((i) => i.comodo === id);
  const manut = daCasa('manutencao').filter((m) => m.comodo === id);
  const manutAb = manut.filter((m) => m.status !== 'resolvido');
  const lista = daCasa('lista').filter((x) => x.comodo === id && !x.feito);
  const apps = daCasa('automacao').filter((a) => a.comodo === id);
  const cmds = daCasa('comando').filter((c) => c.comodo === id);
  const seg = daCasa('seguranca').filter((d) => d.comodo === id);
  const hist = daCasa('historico').filter((h) => h.comodo === id);
  const pend = atras.length + manutAb.length;
  const status = atras.length ? plural(atras.length, 'atrasada', 'atrasadas') : manutAb.length ? plural(manutAb.length, 'manutenção pendente', 'manutenções pendentes')
    : hoje.length ? 'Pendente hoje' : limpVenc.length ? plural(limpVenc.length, 'limpeza vencida', 'limpezas vencidas') : 'Em dia';
  return { rs, atras, hoje, limp, limpVenc, itens, manut, manutAb, lista, apps, cmds, seg, hist, pend, status, nivel: pend ? 'v' : hoje.length || limpVenc.length ? 'a' : 'c' };
}
DESENHA.comodo = function () {
  const el = $('#t-comodo');
  const c = pega(COMODO);
  if (!c || c.apagado) { vai(VOLTA_COMODO === 'comodo' ? 'casas' : VOLTA_COMODO); return; }
  const R = resumoComodo(c.id);
  const sec = (titulo, html, mais = '') => html ? `<h2>${titulo}${mais}</h2>${html}` : '';
  const itemLinha = (i) => {
    const nArq = (i.manuais || []).length;
    const meta = [i.marca, i.modelo, nArq ? plural(nArq, 'manual', 'manuais') : '', i.garantia && diasAte(i.garantia) >= 0 ? 'garantia até ' + dataBR(i.garantia) : ''].filter(Boolean).join(' · ');
    return `<button class="item toca" data-item="${i.id}">${(i.fotos || [])[0] ? `<img class="mini" data-mini="${esc(i.fotos[0].c)}" alt="">` : ''}<div class="corpo"><div class="t">${esc(i.nome)}</div>${meta ? `<div class="meta">${esc(meta)}</div>` : ''}</div><span class="seta">›</span></button>`;
  };
  const rsOrd = R.rs.slice().sort((a, b) => (a.prox || '9999').localeCompare(b.prox || '9999'));
  el.innerHTML = `<button class="voltar" id="cm-voltar">‹ Voltar</button>
    <div class="titulo-linha"><h1>${esc(c.nome)}</h1><button class="mais-btn" id="cm-novo" aria-label="Adicionar">+</button></div>
    <p class="sub">${esc(maiuscula(R.status))}</p>
    ${sec('Rotinas', rsOrd.length ? `<div class="cartao lista">${rsOrd.map((x) => linhaRotina(x, { feito: x.prox && diasAte(x.prox) <= 0 })).join('')}</div>` : '')}
    ${sec('Manutenção pendente', R.manutAb.length ? `<div class="cartao lista">${R.manutAb.map((m) => m.status === 'agendado' && m.data ? linhaConserto(m) : linhaManut(m)).join('')}</div>` : '')}
    ${sec('Aparelhos e manuais', R.itens.length ? `<div class="cartao lista">${R.itens.map(itemLinha).join('')}</div>` : '')}
    ${sec('Automação', R.apps.length || R.cmds.length ? `<div class="cartao">${R.apps.length ? `<div class="grade-apps">${R.apps.map((a) => `<button class="app" data-app-abre="${a.id}">${iconeApp(a)}<span>${esc(a.nome)}</span></button>`).join('')}</div>` : ''}
      ${R.cmds.length ? `<div class="cmds">${R.cmds.map((x) => `<button class="cmd" data-cmd-roda="${x.id}">${IC.raio}<span>${esc(x.nome)}</span></button>`).join('')}</div>` : ''}</div>` : '')}
    ${sec('Segurança', R.seg.length ? `<div class="cartao lista">${R.seg.map((d) => `<button class="item toca" data-seg="${d.id}"><div class="corpo"><div class="t">${esc(d.nome)}</div><div class="meta">${esc([d.marca, d.app].filter(Boolean).join(' · '))}</div></div><span class="seta">›</span></button>`).join('')}</div>` : '')}
    ${sec('Limpeza', R.limp.length ? `<div class="cartao lista">${R.limp.map((t) => `<div class="item"><button class="marcar ${tarefaVence(t) ? '' : 'on'}" data-limp-feita="${t.id}" aria-label="Feito"></button><button class="corpo toca" data-limp="${t.id}" style="text-align:left"><div class="t">${esc(t.texto)}</div><div class="meta">${textoCada(t.cada)}${t.ultima ? ' · última ' + dataCurta(t.ultima) : ''}</div></button></div>`).join('')}</div>` : '')}
    ${sec('Pendências', R.lista.length ? `<div class="cartao lista">${R.lista.map(linhaLista).join('')}</div>` : '')}
    ${sec('Histórico', R.hist.length || R.manut.length > R.manutAb.length ? `<div class="cartao lista">${[...R.hist.map((h) => ({ d: h.data, t: h.titulo, m: [h.quem, h.custo ? reais(h.custo) : ''].filter(Boolean).join(' · ') })), ...R.manut.filter((m) => m.status === 'resolvido').map((m) => ({ d: m.data, t: m.titulo, m: 'manutenção' }))]
      .sort((a, b) => (b.d || '').localeCompare(a.d || '')).slice(0, 8).map((h) => `<div class="item"><div class="corpo"><div class="t">${esc(h.t)}</div><div class="meta">${esc([dataBR(h.d), h.m].filter(Boolean).join(' · '))}</div></div></div>`).join('')}</div>` : '')}
    ${!R.rs.length && !R.itens.length && !R.limp.length && !R.manut.length && !R.apps.length && !R.seg.length ? '<div class="vazio">Nenhum registro neste cômodo</div>' : ''}
    <div class="botoes"><button class="botao largo" id="cm-editar">Editar cômodo</button></div>`;
  ligaMinis(el); ligaLinhasLista(el); ligaManut(el);
  $('#cm-voltar', el).addEventListener('click', () => vai(VOLTA_COMODO));
  $('#cm-editar', el).addEventListener('click', () => formulario('Cômodo', [{ k: 'nome', r: 'Nome', t: 'texto', obrig: true }], c, (v) => { Object.assign(c, v); salva(c); }, { aoApagar: () => apaga(c) }));
  $('#cm-novo', el).addEventListener('click', () => {
    const ops = [['item', IC.caixa, 'Aparelho ou manual', () => formItem(null, { comodo: c.id })],
      ['manut', IC.ferramenta, 'Manutenção', () => formManut(null, { comodo: c.id })],
      ['rot', IC.agenda, 'Rotina', () => { formRotina(null); const s = $('#folha [data-k="comodo"]'); if (s) (s.matches('select') ? s : s.querySelector('select')).value = c.id; }],
      ['limp', IC.vassoura, 'Limpeza', () => formLimpeza(null, { comodo: c.id })],
      ['lista', IC.arquivo, 'Item de lista ou tarefa', () => formulario('Novo item', [{ k: 'texto', r: 'Descrição', t: 'texto', obrig: true, inteiro: true }, { k: 'lista', r: 'Lista', t: 'select', op: LISTAS }, { k: 'pessoa', r: 'Para quem (tarefas)', t: 'select', op: () => [['', '—'], ...equipe().map((p) => [p.id, p.nome])] }], { lista: 'casa' }, (v) => { novo('lista', { ...v, comodo: c.id, feito: false }); mudou(); })]];
    const f = abreFolha('Adicionar', esc(c.nome), `<div class="cartao lista">${ops.map(([k, ic, tx]) => `<button class="item toca" data-add="${k}"><span class="ic-linha">${ic}</span><div class="corpo"><div class="t">${tx}</div></div><span class="seta">›</span></button>`).join('')}</div>`);
    $$('[data-add]', f).forEach((b) => b.addEventListener('click', () => { const op = ops.find((o) => o[0] === b.dataset.add); fechaFolha(); setTimeout(op[3], 60); }));
  });
  $$('[data-seg]', el).forEach((b) => b.addEventListener('click', () => formSeg(pega(b.dataset.seg))));
  $$('[data-limp]', el).forEach((b) => b.addEventListener('click', () => formLimpeza(pega(b.dataset.limp))));
  $$('[data-limp-feita]', el).forEach((b) => b.addEventListener('click', () => { const t = pega(b.dataset.limpFeita); if (tarefaVence(t)) { t.antes = t.ultima || ''; t.ultima = hojeIso(); } else if (feitaHoje(t)) { t.ultima = t.antes || ''; delete t.antes; } salva(t); }));
};
// cartões dos cômodos (Início e tela Cômodos)
function cartoesComodos() {
  return `<div class="comodos-grade">${comodos().map((c) => { const R = resumoComodo(c.id); return `<button class="comodo-card ${R.nivel}" data-comodo="${c.id}"><span class="t">${esc(c.nome)}</span><span class="st">${esc(R.status)}</span></button>`; }).join('')}</div>`;
}
document.addEventListener('click', (e) => { const b = e.target.closest('[data-comodo]'); if (b) abreComodo(b.dataset.comodo); });

// ------------------------------------------------------------ começar
ajustaTela();
mostraTema();
{
  const h = location.hash.slice(1);
  vai(h && $('#t-' + h) ? h : 'inicio');
}
mostraSync();
sincroniza();
if ('serviceWorker' in navigator && !TESTE) navigator.serviceWorker.register('sw.js').catch(() => {});
