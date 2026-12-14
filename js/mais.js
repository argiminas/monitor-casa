/* monitor-casa — "Mais": limpeza, itens e manuais, manutenção, finanças, Wi-Fi, automação, segurança, casas, ajustes */
'use strict';

const cabSub = (titulo, botaoNovo) => `<button class="voltar" data-vai="mais">‹ Mais</button>
  <div class="titulo-linha"><h1>${titulo}</h1>${botaoNovo ? `<button class="mais-btn" id="sub-novo" aria-label="Adicionar">+</button>` : ''}</div>`;

// ------------------------------------------------------------ MAIS (menu)
DESENHA.mais = function () {
  const el = $('#t-mais');
  const venc = tarefasVencidas().length;
  const abertas = daCasa('manutencao').filter((m) => m.status !== 'resolvido').length;
  const mod = (vai, ic, t, d) => `<button class="cartao modulo" data-vai="${vai}"><div class="icone">${ic}</div><div><div class="t">${t}</div><div class="d">${d}</div></div><span class="seta">›</span></button>`;
  el.innerHTML = `<h1>Mais</h1><p class="sub">${esc(casaAtual()?.nome || '')}</p>
    ${mod('limpeza', IC.vassoura, 'Limpeza', venc ? `${plural(venc, 'tarefa vencida', 'tarefas vencidas')} para a próxima faxina` : 'Tarefas por cômodo e o dia da faxina')}
    ${mod('itens', IC.caixa, 'Itens e manuais', `${plural(daCasa('item').length, 'item', 'itens')}: foto, modelo, série, instalação, garantia`)}
    ${mod('manut', IC.ferramenta, 'Manutenção e histórico', abertas ? plural(abertas, 'em aberto', 'em aberto') : 'Consertos e tudo o que já foi feito')}
    ${mod('financas', IC.dinheiro, 'Finanças', 'Gastos da casa por mês e categoria')}
    ${mod('wifi', IC.wifi, 'Wi-Fi', 'Nomes e senhas das redes')}
    ${mod('automacao', IC.raio, 'Automação', 'LG ThinQ, SmartThings, Winker, Daikin')}
    ${mod('seguranca', IC.escudo, 'Alarme, câmeras e sensores', daCasa('seguranca').length ? plural(daCasa('seguranca').length, 'dispositivo', 'dispositivos') : 'Pronto para quando instalar')}
    ${mod('casas', IC.predio, 'Casas e cômodos', plural(casas().length, 'casa', 'casas'))}
    ${mod('ajustes', IC.engrenagem, 'Ajustes, notificações e sincronização', CFG?.modo === 'github' ? 'Sincronizando com o GitHub' : CFG?.modo === 'teste' ? 'Modo de teste' : 'Só neste celular')}
    <p class="rodape nota" style="text-align:center">monitor-casa ${VERSAO_APP}</p>`;
};

// ------------------------------------------------------------ LIMPEZA (faxina)
let ABA_LIMP = 'dia';
function tarefaVence(t) { return !t.ultima || diasAte(somaDias(t.ultima, t.cada || 7)) <= 0; }
const tarefasVencidas = () => daCasa('limpeza').filter(tarefaVence);
// marcadas hoje pela tela "Dia da faxina": dá para desmarcar (volta como estava)
const feitaHoje = (t) => t.ultima === hojeIso() && t.antes !== undefined;
DESENHA.limpeza = function () {
  const el = $('#t-limpeza');
  const ts = daCasa('limpeza');
  const pedidos = daCasa('lista').filter((x) => x.lista === 'faxina' && !x.feito); // pedidos avulsos para a faxina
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
      <button class="corpo toca" data-tl="${t.id}" style="text-align:left"><div class="t">${esc(t.texto)}</div><div class="meta">${t.cada === 1 ? 'Toda faxina' : `A cada ${t.cada || 7} dias`}${t.ultima && !on ? ' · última ' + dataCurta(t.ultima) : ''}</div></button>
      ${!marcar ? (tarefaVence(t) ? '<span class="pilula a">vencida</span>' : `<span class="pilula">${dataCurta(prox)}</span>`) : ''}</div>`;
  };
  let corpo;
  if (ABA_LIMP === 'dia') {
    const venc = ts.filter(tarefaVence);
    const hoje = ts.filter(feitaHoje);
    corpo = `<p class="nota" style="margin-top:0">Lista da próxima faxina: o que venceu em cada cômodo + os pedidos de vocês. Marque o que foi feito; o resto fica para a próxima. Marcou errado? Toque de novo para desmarcar.</p>
      <form class="add-rapido" id="add-pedido"><input id="pedido-texto" placeholder="Pedido para a faxina" autocomplete="off" enterkeyhint="done"><button>+</button></form>
      ${pedidos.length ? `<h2>Pedidos</h2><div class="cartao lista">${pedidos.map(linhaLista).join('')}</div>` : ''}
      ${porComodo(venc).map(([id, l]) => `<h2>${esc(nomeComodo(id) || 'Geral')}</h2><div class="cartao lista">${l.map((t) => linhaT(t, true)).join('')}</div>`).join('') || (pedidos.length || hoje.length ? '' : '<div class="vazio">Tudo em dia</div>')}
      ${hoje.length ? `<h2>Feitas hoje (${hoje.length})</h2><div class="cartao lista">${hoje.map((t) => linhaT(t, true)).join('')}</div>` : ''}
      <div class="botoes"><button class="botao principal largo" id="envia-faxina">${IC.zap} Mandar a lista da faxina</button></div>`;
  } else {
    corpo = (porComodo(ts).map(([id, l]) => `<h2>${esc(nomeComodo(id) || 'Geral')}</h2><div class="cartao lista">${l.map((t) => linhaT(t, false)).join('')}</div>`).join('') || '<div class="vazio">Nenhuma tarefa. Toque em + para criar.</div>')
      + `<div class="botoes"><button class="botao largo" id="limp-padrao">Voltar as tarefas ao padrão</button></div>
      <p class="nota">Volta as tarefas que vieram com o app como no começo (nomes, frequência e sem "última vez"). As tarefas que vocês criaram continuam.</p>`;
  }
  el.innerHTML = `${cabSub('Limpeza', true)}
    <div class="segm"><button data-al="dia" class="${ABA_LIMP === 'dia' ? 'on' : ''}">Dia da faxina</button><button data-al="comodo" class="${ABA_LIMP === 'comodo' ? 'on' : ''}">Por cômodo</button></div>${corpo}`;
  $$('[data-al]', el).forEach((b) => b.addEventListener('click', () => { ABA_LIMP = b.dataset.al; DESENHA.limpeza(); }));
  $('#sub-novo').addEventListener('click', () => formLimpeza(null));
  $$('[data-tl]', el).forEach((b) => b.addEventListener('click', () => formLimpeza(pega(b.dataset.tl))));
  $$('[data-limpo]', el).forEach((b) => b.addEventListener('click', () => {
    const t = pega(b.dataset.limpo);
    if (feitaHoje(t)) { t.ultima = t.antes || ''; delete t.antes; b.classList.remove('on'); }
    else { t.antes = t.ultima || ''; t.ultima = hojeIso(); b.classList.add('on'); }
    setTimeout(() => salva(t), 250);
  }));
  $('#add-pedido', el)?.addEventListener('submit', (e) => { e.preventDefault(); const v = $('#pedido-texto').value.trim(); if (!v) return; novo('lista', { lista: 'faxina', texto: v, feito: false }); $('#pedido-texto').value = ''; DESENHA.limpeza(); });
  $('#limp-padrao', el)?.addEventListener('click', () => { if (confirm('Voltar as tarefas de limpeza ao padrão?')) { const n = restauraLimpeza(); toast(`${plural(n, 'tarefa restaurada', 'tarefas restauradas')}`); } });
  $('#envia-faxina', el)?.addEventListener('click', () => {
    const venc = ts.filter(tarefaVence);
    const txt = [`Lista da faxina (${dataCurta(hojeIso())}):`, '',
      ...(pedidos.length ? ['*Pedidos*', ...pedidos.map((p) => '• ' + p.texto), ''] : []),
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
function formLimpeza(t) {
  const nova = !t;
  formulario(nova ? 'Nova tarefa de limpeza' : 'Tarefa de limpeza', [
    { k: 'texto', r: 'Tarefa', t: 'texto', obrig: true, inteiro: true },
    { k: 'comodo', r: 'Cômodo', t: 'select', op: opComodos },
    { k: 'cada', r: 'A cada quantos dias', t: 'numero', dica: '1 = toda faxina' },
    { k: 'ultima', r: 'Última vez', t: 'data' },
  ], t || { cada: 7 }, (v) => { v.cada = Math.max(1, Number(v.cada) || 7); if (nova) novo('limpeza', v); else { Object.assign(t, v); salva(t, true); } mudou(); }, nova ? {} : { aoApagar: () => apaga(t) });
}

// ------------------------------------------------------------ ITENS E MANUAIS (inventário)
let BUSCA_ITEM = '';
DESENHA.itens = function () {
  const el = $('#t-itens');
  const q = semAcento(BUSCA_ITEM);
  const lista = daCasa('item').filter((i) => !q || semAcento([i.nome, i.marca, i.modelo, i.serie, nomeComodo(i.comodo)].join(' ')).includes(q))
    .sort((a, b) => a.nome.localeCompare(b.nome));
  el.innerHTML = `${cabSub('Itens e manuais', true)}
    <input class="busca" id="busca-item" type="search" placeholder="Buscar nome, marca, modelo, série" value="${esc(BUSCA_ITEM)}" autocomplete="off">
    <div class="cartao lista">${lista.map((i) => `<button class="item toca" data-item="${i.id}">
      ${(i.fotos || [])[0] ? `<img class="mini" data-mini="${esc(i.fotos[0].c)}" alt="">` : `<span class="mini">${IC.caixa}</span>`}
      <div class="corpo"><div class="t">${esc(i.nome)}</div><div class="meta">${esc([i.marca, i.modelo, nomeComodo(i.comodo)].filter(Boolean).join(' · '))}</div></div>
      ${(i.manuais || []).length ? '<span class="pilula z">manual</span>' : ''}</button>`).join('') || '<div class="vazio">Cadastre geladeira, ar-condicionados, bomba da piscina, portão, aquecedor…</div>'}</div>`;
  $('#sub-novo').addEventListener('click', () => formItem(null));
  $('#busca-item').addEventListener('input', (e) => { BUSCA_ITEM = e.target.value; const pos = e.target.selectionStart; DESENHA.itens(); const b = $('#busca-item'); b.focus(); b.setSelectionRange(pos, pos); });
  $$('[data-mini]', el).forEach((img) => miniatura(img.dataset.mini).then((u) => { if (u) img.src = u; }));
};
document.addEventListener('click', (e) => { const b = e.target.closest('[data-item]'); if (b) abreItem(pega(b.dataset.item)); });
function abreItem(i) {
  if (!i) return;
  const rots = daCasa('rotina').filter((r) => r.item === i.id);
  const hist = [...daCasa('historico').filter((h) => h.item === i.id), ...daCasa('manutencao').filter((m) => m.item === i.id).map((m) => ({ ...m, titulo: m.titulo, data: m.data, manut: true }))]
    .sort((a, b) => (b.data || '').localeCompare(a.data || ''));
  const corpo = abreFolha(i.nome, esc([i.marca, nomeComodo(i.comodo)].filter(Boolean).join(' · ')), `
    ${htmlAnexosVer(i.fotos)}
    <div class="campos">
      ${campo('Marca', esc(i.marca))}${campo('Modelo', esc(i.modelo))}${campo('Nº de série', i.serie ? `<span class="segredo">${esc(i.serie)}</span>` : '', true)}
      ${campo('Comprado em', dataBR(i.compra))}${campo('Instalado em', dataBR(i.instalacao))}${campo('Instalado por', esc(i.instaladoPor))}
      ${campo('Garantia até', i.garantia ? dataBR(i.garantia) + (diasAte(i.garantia) < 0 ? ' (vencida)' : '') : '')}${campo('Valor', i.valor ? reais(i.valor) : '')}
      ${campo('Observações', esc(i.nota), true)}
    </div>
    ${(i.manuais || []).length ? `<h2>Manuais e notas</h2>${htmlAnexosVer(i.manuais, 'm')}` : ''}
    <div class="botoes">
      <button class="botao" id="i-editar">Editar</button>
      ${i.serie ? `<button class="botao" id="i-copiar">${IC.copiar} Copiar série</button>` : ''}
      <button class="botao" id="i-manut">${IC.ferramenta} Registrar manutenção</button>
      <button class="botao" id="i-rotina">${IC.agenda} Criar rotina</button>
    </div>
    ${rots.length ? `<h2>Rotinas deste item</h2><div class="cartao lista">${rots.map((r) => linhaRotina({ r, prox: proxima(r) })).join('')}</div>` : ''}
    <h2>Histórico</h2><div class="cartao lista">${hist.map((h) => h.manut ? linhaManut(h) : linhaHistorico(h)).join('') || '<div class="vazio">Nada registrado ainda</div>'}</div>`);
  ligaAnexosVer(corpo, i.fotos || [], 'f');
  ligaAnexosVer(corpo, i.manuais || [], 'm');
  $('#i-editar', corpo).addEventListener('click', () => formItem(i));
  $('#i-copiar', corpo)?.addEventListener('click', () => copiar(i.serie, 'Número de série copiado'));
  $('#i-manut', corpo).addEventListener('click', () => formManut(null, { item: i.id, comodo: i.comodo, titulo: i.nome + ': ' }));
  $('#i-rotina', corpo).addEventListener('click', () => { fechaFolha(); setTimeout(() => { formRotina(null); const s = $('#folha [data-k="item"]'); if (s) s.value = i.id; const c = $('#folha [data-k="comodo"]'); if (c) c.value = i.comodo || ''; }, 50); });
  ligaHistorico(corpo); ligaManut(corpo);
}
function formItem(i) {
  const novoI = !i;
  formulario(novoI ? 'Novo item' : 'Editar item', [
    { k: 'fotos', r: 'Fotos (do aparelho e da etiqueta)', t: 'fotos' },
    { k: 'nome', r: 'Nome', t: 'texto', obrig: true, inteiro: true, ph: 'Ex.: Ar-condicionado da suíte' },
    { k: 'marca', r: 'Marca', t: 'texto' }, { k: 'modelo', r: 'Modelo', t: 'texto' },
    { k: 'serie', r: 'Número de série', t: 'texto', inteiro: true, dica: 'Dica: tire foto da etiqueta; o iPhone deixa copiar o texto da foto' },
    { k: 'comodo', r: 'Cômodo', t: 'select', op: opComodos },
    { k: 'valor', r: 'Valor', t: 'dinheiro' },
    { k: 'compra', r: 'Comprado em', t: 'data' }, { k: 'instalacao', r: 'Instalado em', t: 'data' },
    { k: 'instaladoPor', r: 'Instalado por', t: 'texto' }, { k: 'garantia', r: 'Garantia até', t: 'data' },
    { k: 'manuais', r: 'Manuais, notas fiscais (PDF ou foto)', t: 'arquivos', dica: 'Para digitalizar no iPhone: app Arquivos › ⋯ › Digitalizar Documentos, salve e escolha aqui' },
    { k: 'nota', r: 'Observações', t: 'area' },
  ], i || {}, (v) => { if (novoI) novo('item', v); else { Object.assign(i, v); salva(i, true); } mudou(); }, novoI ? {} : { aoApagar: () => apaga(i) });
}

// ------------------------------------------------------------ MANUTENÇÃO E HISTÓRICO
let ABA_MANUT = 'abertas', BUSCA_HIST = '';
const STATUS = [['aberto', 'Aberto'], ['agendado', 'Agendado'], ['resolvido', 'Resolvido']];
function linhaManut(m) {
  const st = { aberto: '<span class="pilula v">aberto</span>', agendado: '<span class="pilula a">agendado</span>', resolvido: '<span class="pilula g">resolvido</span>' }[m.status || 'aberto'];
  return `<button class="item toca" data-manut="${m.id}"><div class="corpo"><div class="t">${esc(m.titulo)}</div><div class="meta">${esc([dataBR(m.data), nomeComodo(m.comodo), pega(m.prestador)?.nome, m.custo ? reais(m.custo) : ''].filter(Boolean).join(' · '))}</div></div>${st}</button>`;
}
function ligaManut(el) { $$('[data-manut]', el).forEach((b) => b.addEventListener('click', () => formManut(pega(b.dataset.manut)))); }
DESENHA.manut = function () {
  const el = $('#t-manut');
  const ms = daCasa('manutencao');
  let corpo;
  if (ABA_MANUT === 'abertas') {
    const ab = ms.filter((m) => m.status !== 'resolvido').sort((a, b) => (a.data || '').localeCompare(b.data || ''));
    corpo = `<div class="cartao lista">${ab.map(linhaManut).join('') || '<div class="vazio">Nada quebrado. Quando algo der problema, toque em +</div>'}</div>`;
  } else {
    const q = semAcento(BUSCA_HIST);
    const tudo = [...daCasa('historico').map((h) => ({ h, d: h.data, txt: [h.titulo, h.nota, h.quem, nomeComodo(h.comodo)].join(' ') })),
      ...ms.filter((m) => m.status === 'resolvido').map((m) => ({ m, d: m.data, txt: [m.titulo, m.nota, nomeComodo(m.comodo)].join(' ') }))]
      .filter((x) => !q || semAcento(x.txt).includes(q)).sort((a, b) => (b.d || '').localeCompare(a.d || ''));
    corpo = `<input class="busca" id="busca-hist" type="search" placeholder="Buscar no histórico" value="${esc(BUSCA_HIST)}">
      <div class="cartao lista">${tudo.slice(0, 200).map((x) => x.h ? linhaHistorico(x.h) : linhaManut(x.m)).join('') || '<div class="vazio">Nada ainda. Tudo o que for marcado como feito aparece aqui.</div>'}</div>`;
  }
  el.innerHTML = `${cabSub('Manutenção', true)}
    <div class="segm"><button data-am="abertas" class="${ABA_MANUT === 'abertas' ? 'on' : ''}">Em aberto</button><button data-am="hist" class="${ABA_MANUT === 'hist' ? 'on' : ''}">Histórico</button></div>${corpo}`;
  $$('[data-am]', el).forEach((b) => b.addEventListener('click', () => { ABA_MANUT = b.dataset.am; DESENHA.manut(); }));
  $('#sub-novo').addEventListener('click', () => formManut(null));
  $('#busca-hist', el)?.addEventListener('input', (e) => { BUSCA_HIST = e.target.value; const p = e.target.selectionStart; DESENHA.manut(); const b = $('#busca-hist'); b.focus(); b.setSelectionRange(p, p); });
  ligaManut(el); ligaHistorico(el);
};
function formManut(m, pre = {}) {
  const nova = !m;
  formulario(nova ? 'Nova manutenção' : 'Manutenção', [
    { k: 'titulo', r: 'O que aconteceu / o que fazer', t: 'texto', obrig: true, inteiro: true },
    { k: 'status', r: 'Situação', t: 'select', op: STATUS },
    { k: 'data', r: 'Data', t: 'data' },
    { k: 'item', r: 'Item', t: 'select', op: () => [['', '—'], ...daCasa('item').map((i) => [i.id, i.nome])] },
    { k: 'comodo', r: 'Cômodo', t: 'select', op: opComodos },
    { k: 'prestador', r: 'Quem vai fazer / fez', t: 'select', op: () => [['', '—'], ...daCasa('pessoa').map((p) => [p.id, p.nome])] },
    { k: 'custo', r: 'Custo', t: 'dinheiro', dica: 'Ao marcar como resolvido, o custo vai para Finanças' },
    { k: 'nota', r: 'Detalhes', t: 'area' },
    { k: 'fotos', r: 'Fotos (antes e depois)', t: 'fotos' },
  ], m || { status: 'aberto', data: hojeIso(), ...pre }, (v) => {
    if (nova) m = novo('manutencao', v); else Object.assign(m, v);
    if (m.status === 'resolvido' && m.custo > 0) {
      const g = daCasa('gasto').find((x) => x.origem === m.id);
      if (g) { g.valor = m.custo; g.data = m.data; g.descricao = m.titulo; salva(g, true); }
      else novo('gasto', { data: m.data || hojeIso(), descricao: m.titulo, categoria: 'Manutenção', valor: m.custo, pagoPor: CFG.nome, origem: m.id });
    }
    salva(m);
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
    <div class="cartao lista">${fixas.map((f) => { const lanc = doMes.find((g) => g.fixa === f.id); return `<div class="item"><button class="corpo toca" data-fixa="${f.id}" style="text-align:left"><div class="t">${esc(f.descricao)}</div><div class="meta">${esc(f.categoria)}${f.dia ? ' · dia ' + f.dia : ''} · ${reais(f.valor)}</div></button>${lanc ? '<span class="pilula g">lançada</span>' : `<button class="feito-btn" data-lanca="${f.id}">Lançar</button>`}</div>`; }).join('') || '<div class="vazio">Luz, água, internet, condomínio, IPTU… cadastre para lançar com um toque</div>'}</div>
    <div class="botoes"><button class="botao largo" id="f-csv">${IC.enviar} Exportar planilha (CSV)</button></div>`;
  $('#f-ant').addEventListener('click', () => { MES_FIN = ant; DESENHA.financas(); });
  $('#f-prox').addEventListener('click', () => { MES_FIN = somaMeses(MES_FIN + '-01', 1).slice(0, 7); DESENHA.financas(); });
  $('#sub-novo').addEventListener('click', () => formGasto(null));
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
    || '<div class="vazio">Cadastre as redes da casa (principal, visitantes, repetidores)</div>'}
    <p class="nota">As senhas ficam no repositório privado de vocês. Para passar a senha a uma visita, use "Copiar senha".</p>`;
  $('#sub-novo').addEventListener('click', () => formWifi(null));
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
DESENHA.automacao = function () {
  const el = $('#t-automacao');
  const as = daCasa('automacao').sort((a, b) => (a.ordem ?? 0) - (b.ordem ?? 0));
  el.innerHTML = `${cabSub('Automação', true)}
    <p class="nota" style="margin-top:0">Atalhos para os apps que vocês já usam. O monitor-casa só abre esses apps: não muda nada nas automações, cenas ou configurações deles.</p>
    ${as.map((a) => `<div class="cartao modulo" style="margin-top:10px"><div class="icone">${IC.raio}</div><button style="flex:1;text-align:left" data-abre-app="${a.id}"><div class="t">${esc(a.nome)}</div><div class="d">${esc(a.desc || '')}</div></button><button class="botao peq" data-ea="${a.id}">Editar</button></div>`).join('') || '<div class="vazio">Nenhum app cadastrado</div>'}
    <p class="nota">Toque no nome para abrir. Se abrir a App Store, toque em "Abrir" lá. Para abrir direto, cole em "Editar" o link do app (no app, procure "Compartilhar" ou o link de convite).</p>`;
  $('#sub-novo').addEventListener('click', () => formAutom(null));
  $$('[data-abre-app]', el).forEach((b) => b.addEventListener('click', () => abrirLink(pega(b.dataset.abreApp).url)));
  $$('[data-ea]', el).forEach((b) => b.addEventListener('click', () => formAutom(pega(b.dataset.ea))));
};
function formAutom(a) {
  formulario(a ? 'Editar atalho' : 'Novo atalho', [
    { k: 'nome', r: 'Nome', t: 'texto', obrig: true }, { k: 'desc', r: 'Para quê', t: 'texto' },
    { k: 'url', r: 'Link para abrir', t: 'texto', inteiro: true, dica: 'Link do app, da App Store ou de um Atalho da Siri (shortcuts://run-shortcut?name=…)' },
  ], a || {}, (v) => { if (a) { Object.assign(a, v); salva(a, true); } else novo('automacao', { ...v, ordem: daCasa('automacao').length }); mudou(); }, a ? { aoApagar: () => apaga(a) } : {});
}

// ------------------------------------------------------------ SEGURANÇA (alarme, câmeras, sensores)
const TIPOS_SEG = [['alarme', 'Alarme'], ['camera', 'Câmera'], ['sensor', 'Sensor de janela/porta'], ['outro', 'Outro']];
DESENHA.seguranca = function () {
  const el = $('#t-seguranca');
  const ds = daCasa('seguranca');
  const grupo = (tipo, titulo) => { const l = ds.filter((d) => d.tipoDisp === tipo); return l.length ? `<h2>${titulo}</h2><div class="cartao lista">${l.map((d) => `<div class="item"><button class="corpo toca" data-seg="${d.id}" style="text-align:left"><div class="t">${esc(d.nome)}</div><div class="meta">${esc([d.local, d.marca, d.app].filter(Boolean).join(' · '))}</div></button>${d.url ? `<button class="botao peq" data-abre-seg="${d.id}">Abrir app</button>` : ''}</div>`).join('')}</div>` : ''; };
  el.innerHTML = `${cabSub('Segurança', true)}
    ${ds.length ? TIPOS_SEG.map(([k, t]) => grupo(k, t)).join('') : `<div class="cartao"><div class="t" style="font-weight:600">Pronto para quando instalar</div>
      <p class="nota">Cadastre aqui o alarme, as câmeras e os sensores de janela quando tiver: local, marca, app, empresa de monitoramento e senha de pânico (fica no repositório privado). Cada um ganha um botão para abrir o app dele.</p></div>`}
    <p class="nota">O app web não consegue ler os sensores sozinho. Se os sensores forem compatíveis com o app Casa (Apple Home), o próprio iPhone avisa quando uma janela fica aberta.</p>`;
  $('#sub-novo').addEventListener('click', () => formSeg(null));
  $$('[data-seg]', el).forEach((b) => b.addEventListener('click', () => formSeg(pega(b.dataset.seg))));
  $$('[data-abre-seg]', el).forEach((b) => b.addEventListener('click', () => abrirLink(pega(b.dataset.abreSeg).url)));
};
function formSeg(d) {
  formulario(d ? 'Dispositivo' : 'Novo dispositivo', [
    { k: 'tipoDisp', r: 'Tipo', t: 'select', op: TIPOS_SEG }, { k: 'nome', r: 'Nome', t: 'texto', obrig: true },
    { k: 'local', r: 'Onde fica', t: 'texto' }, { k: 'marca', r: 'Marca / modelo', t: 'texto' },
    { k: 'app', r: 'App que usa', t: 'texto' }, { k: 'url', r: 'Link do app', t: 'texto' },
    { k: 'empresa', r: 'Empresa de monitoramento / contato', t: 'texto', inteiro: true },
    { k: 'item', r: 'Item no inventário', t: 'select', op: () => [['', '—'], ...daCasa('item').map((i) => [i.id, i.nome])] },
    { k: 'nota', r: 'Notas (senhas, zonas, códigos)', t: 'area' },
  ], d || { tipoDisp: 'camera' }, (v) => { if (d) { Object.assign(d, v); salva(d, true); } else novo('seguranca', v); mudou(); }, d ? { aoApagar: () => apaga(d) } : {});
}

// ------------------------------------------------------------ CASAS E CÔMODOS
DESENHA.casas = function () {
  const el = $('#t-casas');
  const c = casaAtual();
  el.innerHTML = `${cabSub('Casas e cômodos')}
    <h2>Casas <a class="mais" id="nova-casa">+ Nova casa</a></h2>
    <div class="cartao lista" id="lista-casas">${casas().map((x) => `<div class="item" data-arrasta="${x.id}"><span class="alca-arrasta" aria-label="Arrastar">${IC_ALCA}</span>
      <button class="corpo toca" data-ec="${x.id}" style="text-align:left"><div class="t">${esc(x.nome)}</div><div class="meta">${x.endereco ? esc(x.endereco) : ''}</div></button>${x.id === CASA ? '<span class="pilula c">atual</span>' : `<button class="botao peq" data-usa-casa="${x.id}">Usar</button>`}</div>`).join('')}</div>
    ${c ? `<h2>Cômodos de ${esc(c.nome)} <a class="mais" id="novo-comodo">+ Novo</a></h2>
    <div class="cartao lista" id="lista-comodos">${comodos().map((x) => `<div class="item" data-arrasta="${x.id}"><span class="alca-arrasta" aria-label="Arrastar">${IC_ALCA}</span>
      <button class="corpo toca" data-eco="${x.id}" style="text-align:left"><div class="t">${esc(x.nome)}</div></button><span class="seta">›</span></div>`).join('') || '<div class="vazio">Nenhum cômodo</div>'}</div>
    ${comodos().length > 1 ? '<p class="nota">Segure ≡ e arraste para mudar a ordem.</p>' : ''}` : ''}`;
  $('#nova-casa').addEventListener('click', () => formulario('Nova casa', [
    { k: 'nome', r: 'Nome', t: 'texto', obrig: true, ph: 'Ex.: Casa de praia' }, { k: 'modelos', r: 'Já criar cômodos, rotinas e limpeza padrão', t: 'simnao' },
  ], { modelos: true }, (v) => { criaCasa(v.nome, v.modelos); toast('Casa criada'); }));
  $$('[data-usa-casa]', el).forEach((b) => b.addEventListener('click', () => { CASA = b.dataset.usaCasa; gravarPref('casa', CASA); desenhaTela(); toast('Casa: ' + casaAtual().nome); }));
  $$('[data-ec]', el).forEach((b) => b.addEventListener('click', () => { const x = pega(b.dataset.ec); formulario('Casa', [{ k: 'nome', r: 'Nome', t: 'texto', obrig: true }, { k: 'endereco', r: 'Endereço', t: 'texto', inteiro: true }, { k: 'nota', r: 'Notas', t: 'area' }], x,
    (v) => { Object.assign(x, v); salva(x); }, { aoApagar: () => { todos().filter((r) => r.casa === x.id).forEach((r) => { r.apagado = true; salva(r, true); }); apaga(x); CASA = ''; }, confirmaApagar: `Apagar "${x.nome}" e TUDO dela (rotinas, listas, itens, gastos) nos dois celulares?` }); }));
  $('#novo-comodo', el)?.addEventListener('click', () => formulario('Novo cômodo', [{ k: 'nome', r: 'Nome', t: 'texto', obrig: true }], {}, (v) => { novo('comodo', { ...v, ordem: comodos().length }); mudou(); }));
  $$('[data-eco]', el).forEach((b) => b.addEventListener('click', () => { const x = pega(b.dataset.eco); formulario('Cômodo', [{ k: 'nome', r: 'Nome', t: 'texto', obrig: true }], x, (v) => { Object.assign(x, v); salva(x); }, { aoApagar: () => apaga(x) }); }));
  const reordena = (ids) => { ids.forEach((id, j) => { const x = pega(id); if (x && x.ordem !== j) { x.ordem = j; salva(x, true); } }); mudou(); };
  ligaArrastar($('#lista-casas', el), reordena);
  ligaArrastar($('#lista-comodos', el), (ids) => {
    ids.forEach((id, j) => { const x = pega(id); if (x && x.ordem !== j) { x.ordem = j; salva(x, true); } }); mudou();
  });
};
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
    <div class="cartao"><p class="nota" style="margin-top:0">O GitHub já guarda todas as versões do arquivo de dados. Aqui dá para baixar uma cópia de tudo (sem as fotos).</p>
      <div class="botoes"><button class="botao" id="aj-backup">${IC.enviar} Baixar cópia (JSON)</button></div></div>
    <h2>Este celular</h2>
    <div class="cartao"><p class="nota" style="margin-top:0">Apaga os dados guardados neste celular e baixa tudo de novo do GitHub. Nada é apagado do outro celular.</p>
      <div class="botoes"><button class="botao perigo" id="aj-limpar">Baixar tudo de novo</button></div></div>`;
  $('#aj-editar').addEventListener('click', () => formAjustes(false));
  desenhaNotif($('#aj-notif', el));
  $('#aj-codigo', el)?.addEventListener('click', () => {
    const cod = 'MC1:' + btoa(JSON.stringify({ repo: CFG.repo, chave: CFG.chave }));
    const corpo = abreFolha('Código para o outro celular', '', `<p class="nota" style="margin-top:0">Mande este código só para a Camila (ele dá acesso aos dados da casa). No celular dela: Configurar › Colar código.</p>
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
const TIPOS_AVISO = [['hoje', 'Vence hoje'], ['atrasadas', 'Atrasadas'], ['comprar', 'Comprar antes'], ['lixo', 'Lixo (véspera)'], ['funcionarios', 'Quem vem hoje'], ['garantias', 'Garantias']];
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
    inativo: 'Avisos todo dia às 8h.',
    ativo: '',
  }[st];
  box.innerHTML = `${txt ? `<p class="nota" style="margin:0 0 4px">${txt}</p>` : ''}
    ${st === 'ativo' ? `<div class="linhas-sw">${TIPOS_AVISO.map(([k, t]) => `<label class="sim-nao"><span>${t}</span><input type="checkbox" class="sw" data-aviso="${k}"${(ins.prefs || {})[k] !== false ? ' checked' : ''}></label>`).join('')}</div>
      <p class="nota">Todo dia às 8h.</p>` : ''}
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
    } catch (e) { toast('Não deu para ativar: ' + (e.message || e)); }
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
      toast(SYNC.estado === 'ok' ? 'Sincronizado' : SYNC.erro || 'Não deu para conectar');
    }
    desenhaTela(); mostraSync();
  }, { rotuloSalvar: 'Salvar' });
}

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
