/* monitor-casa — telas principais: Início, Agenda, Listas, Pessoas (e a navegação) */
'use strict';

// ------------------------------------------------------------ navegação
const RAIZ = { comodo: 'mais', limpeza: 'mais', itens: 'mais', manut: 'mais', financas: 'mais', wifi: 'mais', automacao: 'mais', seguranca: 'mais', casas: 'mais', ajustes: 'mais' };
const DESENHA = {};
let telaAtual = 'inicio';
function vai(t) {
  if (!$('#t-' + t)) t = 'inicio';
  telaAtual = t;
  $$('.tela').forEach((s) => s.classList.toggle('ativa', s.id === 't-' + t));
  $$('#barra button').forEach((b) => b.classList.toggle('on', b.dataset.vai === (RAIZ[t] || t)));
  window.scrollTo(0, 0);
  desenhaTela();
  history.replaceState(null, '', location.search + '#' + t);
}
let redesenhoPendente = false;
function desenhaTela() {
  const a = document.activeElement;
  // não redesenha a tela enquanto alguém digita nela (a sincronização chega a qualquer momento)
  if (a && a.tagName === 'INPUT' && $('main').contains(a) && a.value) { redesenhoPendente = true; return; }
  if (typeof ARRASTANDO !== 'undefined' && ARRASTANDO) { redesenhoPendente = true; return; } // não redesenha no meio de um arrastar
  redesenhoPendente = false;
  const c = casaAtual();
  if (c) migraListas();
  $('#nome-casa').textContent = c ? c.nome : 'monitor casa';
  (DESENHA[telaAtual] || DESENHA.inicio)();
  const atras = rotinas().filter((x) => x.prox && diasAte(x.prox) < 0).length;
  $('#ponto-inicio').style.display = atras ? 'block' : 'none';
}
document.addEventListener('focusout', () => setTimeout(() => { if (redesenhoPendente) desenhaTela(); }, 50));
mudou = desenhaTela;
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-vai]');
  if (b) { e.preventDefault(); fechaFolha(); vai(b.dataset.vai); }
});

// ------------------------------------------------------------ sincronização (botão do topo)
mostraSync = function () {
  const b = $('#sync'); b.className = 'sync';
  let txt;
  if (!CFG || CFG.modo === 'local') txt = 'Só aqui';
  else if (SYNC.girando) { b.classList.add('girando'); txt = 'Sincronizando'; }
  else if (SYNC.estado === 'alerta') { b.classList.add('alerta'); txt = Object.keys(PEND).length ? 'Pendente' : 'Sem sync'; }
  else if (META.ultima) { b.classList.add('ok'); txt = horaDe(META.ultima).replace(/^hoje /, ''); }
  else txt = '—';
  $('span', b).textContent = txt;
};
$('#sync').addEventListener('click', () => {
  if (!CFG || CFG.modo === 'local') { vai('ajustes'); return; }
  const pend = Object.keys(PEND).length;
  const corpo = abreFolha('Sincronização', CFG.modo === 'teste' ? 'Modo de teste (no PC)' : esc(CFG.repo),
    `<div class="campos">${campo('Este celular', esc(CFG.nome))}${campo('Última vez', esc(META.ultima ? horaDe(META.ultima) : 'ainda não'))}
     ${campo('Esperando envio', pend ? plural(pend, 'mudança', 'mudanças') : 'nada', true)}
     ${FILA.length ? campo('Fotos/arquivos na fila', String(FILA.length), true) : ''}
     ${SYNC.erro ? campo('Aviso', esc(SYNC.erro), true) : ''}</div>
     <div class="botoes"><button class="botao principal largo" id="sync-agora">Sincronizar agora</button></div>`);
  $('#sync-agora', corpo).addEventListener('click', async () => { await sincroniza(true); fechaFolha(); toast(SYNC.estado === 'ok' ? 'Tudo sincronizado' : SYNC.erro); });
});

// ------------------------------------------------------------ trocar de casa
$('#btn-casa').addEventListener('click', abreCasas);
function abreCasas() {
  const cs = casas();
  const corpo = abreFolha('Casas', '', `<div class="cartao lista" id="lista-casas">
    ${cs.map((c) => `<div class="item" data-arrasta="${c.id}">${cs.length > 1 ? `<span class="alca-arrasta" aria-label="Arrastar">${IC_ALCA}</span>` : ''}
      <button class="corpo toca" data-casa="${c.id}" style="text-align:left"><div class="t">${esc(c.nome)}</div>${c.endereco ? `<div class="meta">${esc(c.endereco)}</div>` : ''}</button>
      ${c.id === CASA ? '<span class="pilula c">atual</span>' : ''}<button class="botao peq" data-ed-casa="${c.id}">Editar</button></div>`).join('') || '<div class="vazio">Nenhuma casa ainda</div>'}
  </div><div class="botoes"><button class="botao largo" id="nova-casa">+ Nova casa</button></div>`);
  $$('[data-casa]', corpo).forEach((b) => b.addEventListener('click', () => { CASA = b.dataset.casa; gravarPref('casa', CASA); fechaFolha(); desenhaTela(); }));
  $$('[data-ed-casa]', corpo).forEach((b) => b.addEventListener('click', () => formCasa(pega(b.dataset.edCasa))));
  $('#nova-casa', corpo).addEventListener('click', formNovaCasa);
  ligaArrastar($('#lista-casas', corpo), (ids) => { reordenaIds(ids); });
}

// ------------------------------------------------------------ pedaços reutilizados
function membros() { // quem usa o app (você e a Camila) + funcionários
  const s = new Set(); if (CFG?.nome) s.add(CFG.nome);
  todos().forEach((r) => { if (r.criadoPor) s.add(r.criadoPor); if (r.por) s.add(r.por); });
  return [...s];
}
function opQuem() { return [...new Set([...membros(), ...daCasa('pessoa').filter((p) => p.papel === 'funcionario').map((p) => p.nome), 'Prestador de serviço'])]; }
const semData = (r) => r.ativa !== false && !proxima(r) && !r.ultima && (r.rec || {}).tipo !== 'semana';
function pilulaQuando(prox, r) {
  if (!prox) return r && semData(r) ? '<span class="pilula a">definir data</span>' : '<span class="pilula">pausada</span>';
  const n = diasAte(prox);
  if (n < 0) return `<span class="pilula v">atrasada ${-n}d</span>`;
  if (n === 0) return '<span class="pilula c">hoje</span>';
  if (n === 1) return '<span class="pilula a">amanhã</span>';
  return `<span class="pilula">${n <= 6 ? SEM_3[dataObj(prox).getDay()] + ' ' + dataCurta(prox) : dataCurta(prox)}</span>`;
}
function linhaRotina({ r, prox }, opc = {}) {
  const meta = [r.categoria, nomeComodo(r.comodo), opc.semRec ? '' : textoRecorrencia(r.rec)].filter(Boolean).join(' · ');
  const btn = opc.feito && prox ? `<button class="feito-btn" data-feito="${r.id}">Feito</button>` : pilulaQuando(prox, r);
  return `<div class="item"><button class="corpo toca" data-rot="${r.id}" style="text-align:left"><div class="t">${esc(opc.titulo || r.nome)}</div><div class="meta">${esc(meta)}${opc.extra || ''}</div></button>${btn}</div>`;
}
const naLista = (rid) => daCasa('lista').some((x) => x.origem === rid && !x.feito);
function insumoPendente({ r, prox }) {
  if (!r.insumos || !(r.aviso > 0) || !prox) return false;
  const n = diasAte(prox); return n >= 0 && n <= r.aviso && !naLista(r.id);
}
document.addEventListener('click', (e) => {
  const a = e.target.closest('[data-rot]'); if (a) { abreRotina(pega(a.dataset.rot)); return; }
  const f = e.target.closest('[data-feito]'); if (f) { formConcluir(pega(f.dataset.feito)); return; }
  const i = e.target.closest('[data-insumo]');
  if (i) { const r = pega(i.dataset.insumo); novo('lista', { lista: 'compras', texto: r.insumos, origem: r.id, nota: `Para: ${r.nome}` }); mudou(); toast('Adicionado às Compras'); return; }
  const et = e.target.closest('[data-envia-tarefas]'); if (et) { enviaTarefas(pega(et.dataset.enviaTarefas)); return; }
  const pix = e.target.closest('[data-pix]'); if (pix) { e.stopPropagation(); copiar(pix.dataset.pix, 'Pix copiado'); return; }
  const p = e.target.closest('[data-pessoa]'); if (p) { abrePessoa(pega(p.dataset.pessoa)); return; }
});

function enviaTarefas(p) {
  const l = daCasa('lista').filter((x) => x.lista === 'afazeres' && !x.feito && x.pessoa === p.id);
  if (!l.length) { toast('Nenhuma tarefa pendente'); return; }
  const txt = [`Tarefas (${dataCurta(hojeIso())}):`, ...l.map((x) => '• ' + x.texto + (x.prazo ? ` (até ${dataCurta(x.prazo)})` : ''))].join('\n');
  if (p.telefone) abrirLink(zapLink(p.telefone, txt)); else compartilhaTexto(txt, 'Tarefas');
}
// ------------------------------------------------------------ INÍCIO
function saudacao() { const h = new Date().getHours(); return h < 12 ? 'Bom dia' : h < 18 ? 'Boa tarde' : 'Boa noite'; }
DESENHA.inicio = function () {
  const el = $('#t-inicio');
  if (!CFG) { el.innerHTML = telaBoasVindas(); return; }
  const c = casaAtual();
  if (!c) {
    const esperando = CFG.modo === 'github' && !META.ultima;
    el.innerHTML = `<h1>${saudacao()}${CFG.nome ? ', ' + esc(CFG.nome) : ''}</h1>
      <div class="cartao" style="margin-top:14px">${esperando
        ? `<div class="t" style="font-weight:600">Buscando os dados…</div><p class="nota">Se a casa já foi criada no outro celular, ela aparecerá em instantes. ${SYNC.erro ? esc(SYNC.erro) : ''}</p>
           <div class="botoes"><button class="botao largo" id="criar-casa">É a primeira vez: criar a casa</button></div>`
        : `<div class="t" style="font-weight:600">Vamos criar a sua casa</div><p class="nota">Inclui cômodos, rotinas e tarefas de limpeza padrão, ajustáveis depois.</p>
           <div class="botoes"><button class="botao principal largo" id="criar-casa">Criar "Casa principal"</button></div>`}</div>`;
    $('#criar-casa').addEventListener('click', () => { criaCasa('Casa principal', true); toast('Casa criada'); });
    return;
  }
  const hoje = hojeIso();
  const rs = rotinas().filter((x) => x.prox);
  const atrasadas = rs.filter((x) => diasAte(x.prox) < 0).sort((a, b) => a.prox.localeCompare(b.prox));
  const deHoje = rs.filter((x) => x.prox === hoje);
  const vespera = rs.filter((x) => x.r.vespera && diasAte(x.prox) === 1);
  const semana = rs.filter((x) => { const n = diasAte(x.prox); return n >= 1 && n <= Math.max(7, x.r.aviso || 0); }).sort((a, b) => a.prox.localeCompare(b.prox));
  const insumos = rs.filter(insumoPendente);
  const dow = new Date().getDay();
  const vemHoje = equipe().filter((p) => vemNoDia(p, hoje));
  const afazeres = daCasa('lista').filter((x) => x.lista === 'afazeres' && !x.feito);
  const garantias = daCasa('item').filter((i) => i.garantia && diasAte(i.garantia) >= 0 && diasAte(i.garantia) <= 30);
  const manutAbertas = daCasa('manutencao').filter((m) => m.status !== 'resolvido').length;
  const nSemData = daCasa('rotina').filter(semData).length;

  const compras = daCasa('lista').filter((x) => x.lista === 'compras' && !x.feito).sort((a, b) => (a.criado || 0) - (b.criado || 0));
  const afazHoje = afazeres.filter((x) => x.prazo && diasAte(x.prazo) <= 0);
  const consHoje = consertosAgendados().filter((m) => diasAte(m.data) <= 0).sort((a, b) => a.data.localeCompare(b.data));
  const temHoje = atrasadas.length + vespera.length + deHoje.length + vemHoje.length + afazHoje.length + consHoje.length;
  el.innerHTML = `<h1>${saudacao()}${CFG.nome ? ', ' + esc(CFG.nome) : ''}</h1>
  <p class="sub">${maiuscula(dataLonga(hoje))}</p>
  ${CFG.modo === 'github' && estadoPush() === 'inativo' && !lerPref('push-dispensado') ? `<div class="cartao" style="margin-bottom:14px"><div class="t" style="font-weight:600">Ativar notificações?</div>
     <div class="botoes"><button class="botao principal" data-vai="ajustes">Ativar</button><button class="botao" id="push-dispensa">Agora não</button></div></div>` : ''}
  <h2 style="margin-top:4px">Hoje <a class="mais" data-vai="agenda">Agenda ›</a></h2>
  <div class="cartao lista hoje-cartao">
    ${vemHoje.map((p) => { const nt = afazeres.filter((x) => x.pessoa === p.id).length; return `<button class="item toca" data-pessoa="${p.id}"><div class="corpo"><div class="t">${bolinha(p.nome)}${esc(p.nome)}</div><div class="meta">${esc([p.funcao || 'Funcionário', textoHorario(p), nt ? plural(nt, 'tarefa', 'tarefas') : ''].filter(Boolean).join(' · '))}</div></div>${p.pix ? `<span class="botao peq" data-pix="${esc(p.pix)}">${IC.copiar} Pix</span>` : '<span class="seta">›</span>'}</button>`; }).join('')}
    ${atrasadas.map((x) => linhaRotina(x, { feito: true, extra: ' · <b style="color:var(--vermelho)">' + quando(x.prox).toLowerCase() + '</b>' })).join('')}
    ${vespera.map((x) => linhaRotina(x, { titulo: 'Hoje à noite: ' + x.r.nome, extra: ' · coleta amanhã', semRec: true })).join('')}
    ${deHoje.map((x) => linhaRotina(x, { feito: true })).join('')}
    ${consHoje.map(linhaConserto).join('')}
    ${afazHoje.map(linhaLista).join('')}
    ${!temHoje ? '<div class="vazio">Nada marcado para hoje</div>' : ''}
  </div>
  ${nSemData ? `<button class="cartao modulo aviso-cartao" style="margin-top:10px" id="ir-sem-data"><div class="icone">${IC.agenda}</div><div><div class="t">${plural(nSemData, 'rotina sem data', 'rotinas sem data')}</div><div class="d">Definir próxima data</div></div><span class="seta">›</span></button>` : ''}
  <h2>Compras</h2>
  <button class="cartao modulo" data-vai="listas" onclick="ABA_LISTA='compras'"><div class="icone">${IC_PRODUTOS}</div><div><div class="t">${compras.length ? plural(compras.length, 'item para comprar', 'itens para comprar') : 'Nada para comprar'}</div>${compras.length ? `<div class="d">${esc(compras.slice(0, 3).map((x) => x.texto).join(', '))}${compras.length > 3 ? '…' : ''}</div>` : ''}</div><span class="seta">›</span></button>
  ${insumos.length ? `<div class="cartao aviso-cartao" style="margin-top:10px"><div class="rotulo">Comprar antes</div>${insumos.map(({ r, prox }) => `<div class="item"><div class="corpo"><div class="t">${esc(r.insumos)}</div><div class="meta">para ${esc(r.nome.toLowerCase())} · ${quando(prox).toLowerCase()}</div></div><button class="add-btn" data-insumo="${r.id}">+ Compras</button></div>`).join('')}</div>` : ''}
  ${comodos().length ? `<h2>Cômodos <a class="mais" data-vai="casas">Todos ›</a></h2>${cartoesComodos()}` : ''}
  <h2>Próximos dias</h2>
  <div class="cartao lista">${consertosAgendados().filter((m) => { const n = diasAte(m.data); return n >= 1 && n <= Math.max(7, m.aviso || 0); }).map(linhaConserto).join('')}${semana.slice(0, 6).map((x) => linhaRotina(x)).join('')}${!semana.length && !consertosAgendados().some((m) => { const n = diasAte(m.data); return n >= 1 && n <= 7; }) ? '<div class="vazio">Nada nos próximos dias</div>' : ''}</div>
  ${garantias.length ? `<h2>Garantias vencendo</h2><div class="cartao lista">${garantias.map((i) => `<button class="item toca" data-item="${i.id}"><div class="corpo"><div class="t">${esc(i.nome)}</div><div class="meta">Garantia até ${dataBR(i.garantia)}</div></div><span class="pilula a">${quando(i.garantia)}</span></button>`).join('')}</div>` : ''}
  ${manutAbertas > consHoje.length ? `<button class="cartao modulo" style="margin-top:14px" data-vai="manut"><div class="icone">${IC.ferramenta}</div><div><div class="t">${plural(manutAbertas, 'manutenção pendente', 'manutenções pendentes')}</div></div><span class="seta">›</span></button>` : ''}`;
  ligaLinhasLista(el);
  $('#ir-sem-data', el)?.addEventListener('click', formDatas);
  $('#push-dispensa', el)?.addEventListener('click', () => { gravarPref('push-dispensado', '1'); DESENHA.inicio(); toast('Pode ser ativado em Ajustes'); });
};
// definir de uma vez a próxima data das rotinas que ainda não têm
function formDatas() {
  const rs = daCasa('rotina').filter(semData).sort((a, b) => CATEGORIAS.indexOf(a.categoria) - CATEGORIAS.indexOf(b.categoria));
  const corpo = abreFolha('Definir próximas datas', 'Preencha apenas as datas conhecidas', `
    <div class="form">${rs.map((r) => `<div class="f inteiro"><label>${esc(r.nome)} · ${esc(textoRecorrencia(r.rec))}</label><input type="date" data-dt="${r.id}"></div>`).join('')}</div>
    <div class="botoes"><button class="botao principal largo" id="dt-salvar">Salvar datas</button></div>`);
  $('#dt-salvar', corpo).addEventListener('click', () => {
    let n = 0;
    $$('[data-dt]', corpo).forEach((i) => { if (i.value) { const r = pega(i.dataset.dt); r.inicio = i.value; salva(r, true); n++; } });
    fechaFolha(); mudou(); toast(n ? `${plural(n, 'data salva', 'datas salvas')}` : 'Nenhuma data informada');
  });
}

function telaBoasVindas() {
  setTimeout(() => {
    $('#bv-sync')?.addEventListener('click', () => formAjustes(true));
    $('#bv-local')?.addEventListener('click', () => { CFG = { nome: '', modo: 'local' }; formAjustes(true); });
  });
  return `<h1>Bem-vindo</h1><p class="sub">O monitor da casa, para você e a Camila.</p>
    <div class="cartao"><div class="t" style="font-weight:600">Sincronizar os dois celulares</div>
      <p class="nota">Dados sincronizados entre os celulares por um repositório privado no GitHub.</p>
      <div class="botoes"><button class="botao principal largo" id="bv-sync">Configurar</button></div></div>
    <div class="cartao"><div class="t" style="font-weight:600">Só experimentar</div>
      <p class="nota">Dados apenas neste celular. A sincronização pode ser ativada depois em Ajustes.</p>
      <div class="botoes"><button class="botao largo" id="bv-local">Usar só neste celular</button></div></div>`;
}

// ------------------------------------------------------------ ROTINAS (detalhe, formulário, concluir, calendário)
function abreRotina(r) {
  if (!r) return;
  const prox = proxima(r);
  const hist = daCasa('historico').filter((h) => h.rotina === r.id).sort((a, b) => b.data.localeCompare(a.data));
  const contato = pega(r.contato); const item = pega(r.item);
  const corpo = abreFolha(r.nome, `${esc(r.categoria || '')}${r.comodo ? ' · ' + esc(nomeComodo(r.comodo)) : ''}`, `
    <div class="campos">
      ${campo('Próxima data', prox ? dataBR(prox) + ' · ' + esc(quando(prox).toLowerCase()) : 'Pausada')}
      ${campo('Periodicidade', esc(textoRecorrencia(r.rec)))}
      ${campo('Última execução', r.ultima ? dataBR(r.ultima) : '—')}
      ${r.aviso > 0 ? campo('Aviso antecipado', esc(textoAntecedencia(r.aviso))) : ''}
      ${!contato && r.responsavel ? campo('Responsável', esc(r.responsavel)) : ''}
      ${r.insumos ? campo('Material a comprar antes', esc(r.insumos), true) : ''}
      ${contato ? campo('Responsável', lk('data-pessoa', contato.id, contato.nome), true) : ''}
      ${item ? campo('Aparelho', lk('data-item', item.id, item.nome), true) : ''}
      ${r.comodo && pega(r.comodo) ? campo('Cômodo', lk('data-comodo', r.comodo, nomeComodo(r.comodo)), true) : ''}
      ${r.nota ? campo('Observações', esc(r.nota), true) : ''}
    </div>
    <div class="botoes">
      ${prox ? '<button class="botao principal" id="r-feito">Concluir</button>' : ''}
      <button class="botao" id="r-editar">Editar</button>
      <button class="botao" id="r-cal">${IC.calendario} Calendário</button>
      <button class="botao" id="r-pausa">${r.ativa === false ? 'Retomar' : 'Pausar'}</button>
    </div>
    <h2>Histórico</h2>
    <div class="cartao lista">${hist.map(linhaHistorico).join('') || '<div class="vazio">Sem registros</div>'}</div>`);
  $('#r-feito', corpo)?.addEventListener('click', () => formConcluir(r));
  $('#r-editar', corpo).addEventListener('click', () => formRotina(r));
  $('#r-cal', corpo).addEventListener('click', () => exportaCalendario([r]));
  $('#r-pausa', corpo).addEventListener('click', () => { r.ativa = r.ativa === false; salva(r); abreRotina(r); });
  ligaHistorico(corpo);
}
function linhaHistorico(h) {
  return `<button class="item toca" data-hist="${h.id}"><div class="corpo"><div class="t">${esc(h.titulo)}</div><div class="meta">${bolinha(h.quem)}${dataBR(h.data)}${h.quem ? ' · ' + esc(h.quem) : ''}${h.nota ? ' · ' + esc(h.nota.slice(0, 60)) : ''}</div></div>${h.custo ? `<span class="valor">${reais(h.custo)}</span>` : ''}${(h.fotos || []).length ? '<span class="pilula">foto</span>' : ''}</button>`;
}
function ligaHistorico(el) {
  $$('[data-hist]', el).forEach((b) => b.addEventListener('click', () => {
    const h = pega(b.dataset.hist);
    formulario('Registro', [
      { k: 'data', r: 'Data', t: 'data' }, { k: 'quem', r: 'Quem fez', t: 'texto' },
      { k: 'custo', r: 'Custo', t: 'dinheiro' }, { k: 'nota', r: 'Observação', t: 'area' }, { k: 'fotos', r: 'Fotos', t: 'fotos' },
    ], h, (v) => { Object.assign(h, v); salva(h); }, { meta: esc(h.titulo), aoApagar: () => apaga(h) });
  }));
}
function formConcluir(r) {
  if (!r) return;
  formulario('Marcar como feita', [
    { k: 'data', r: 'Quando', t: 'data' },
    { k: 'quem', r: 'Quem fez', t: 'select', op: opQuem },
    { k: 'custo', r: 'Custo', t: 'dinheiro', dica: 'Lançado em Finanças' },
    { k: 'nota', r: 'Observações', t: 'area' },
    { k: 'fotos', r: 'Fotos', t: 'fotos' },
  ], { data: hojeIso(), quem: CFG.nome }, (v) => { concluiRotina(r, v); toast('Concluída. Próxima: ' + (proxima(r) ? dataBR(proxima(r)) : '—')); }, { meta: esc(r.nome), rotuloSalvar: 'Concluir' });
}
function formRotina(r) {
  const nova = !r;
  const v = r ? { ...r, prox: proxima(r) || '', aviso: String(r.aviso || 0) } : { categoria: 'Outros', rec: { tipo: 'meses', n: 1, fixa: true }, prox: hojeIso(), ativa: true, aviso: '0' };
  formulario(nova ? 'Nova rotina' : 'Editar rotina', [
    { k: 'nome', r: 'Nome', t: 'texto', obrig: true, ph: 'Ex.: Limpeza da caixa d’água' },
    { k: 'categoria', r: 'Categoria', t: 'select', op: CATEGORIAS },
    { k: 'comodo', r: 'Cômodo', t: 'select', op: opComodos },
    { k: 'rec', r: 'Periodicidade', t: 'recorrencia' },
    { k: 'prox', r: 'Próxima data', t: 'data' },
    { k: 'aviso', r: 'Aviso antecipado', t: 'select', op: ANTECEDENCIA },
    { k: 'vespera', r: 'Lembrete na véspera às 19h', t: 'simnao' },
    { k: 'contato', r: 'Responsável', t: 'select', op: () => [['', '—'], ...daCasa('pessoa').map((p) => [p.id, p.nome])] },
    { k: 'item', r: 'Aparelho', t: 'select', op: () => [['', '—'], ...daCasa('item').map((i) => [i.id, i.nome])] },
    { k: 'insumos', r: 'Material a comprar antes', t: 'texto', inteiro: true, ph: 'Ex.: cloro, veneno' },
    { k: 'ativa', r: 'Ativa', t: 'simnao' },
    { k: 'nota', r: 'Observações', t: 'area' },
  ], v, (o) => {
    const prox = o.prox; delete o.prox;
    o.aviso = Number(o.aviso) || 0; o.rec = recSemDias(o.rec);
    if (nova) { r = novo('rotina', { ...o, inicio: prox || hojeIso() }); mudou(); toast('Rotina criada'); return; }
    const antes = proxima(r);
    Object.assign(r, o);
    if (prox && prox !== antes && o.rec.tipo !== 'semana') { r.inicio = prox; r.ultima = ''; } // nova data escolhida à mão
    salva(r);
  }, nova ? {} : { aoApagar: () => apaga(r), confirmaApagar: 'Apagar esta rotina? O histórico continua guardado.' });
}
function exportaCalendario(lista) {
  const BY = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];
  const evs = [];
  for (const r of lista) {
    if (r.tipo === 'manutencao') { if (!r.data) continue; r = { id: r.id, nome: 'Manutenção: ' + r.titulo, rec: r.rec && r.rec.tipo ? r.rec : { tipo: 'unica' }, inicio: r.data, aviso: r.aviso, nota: [pega(r.prestador)?.nome, r.nota].filter(Boolean).join('\n') }; }
    const prox = proxima(r); if (!prox) continue;
    const rec = r.rec || {}; const n = rec.n || 1;
    const e = { uid: r.id, data: prox, titulo: r.nome, descricao: [r.insumos ? 'Comprar antes: ' + r.insumos : '', r.nota].filter(Boolean).join('\n'), antes: r.aviso > 0 ? r.aviso : 0, textoAntes: r.insumos ? `Comprar ${r.insumos} (${r.nome})` : `${r.nome}: em ${plural(r.aviso, 'dia', 'dias')}` };
    if (rec.tipo === 'semana') {
      if (r.vespera) { e.data = somaDias(prox, -1); e.hora = '1900'; e.titulo = 'Colocar o lixo: ' + r.nome; e.rrule = 'FREQ=WEEKLY;BYDAY=' + rec.dias.map((d) => BY[(d + 6) % 7]).join(','); }
      else e.rrule = 'FREQ=WEEKLY;BYDAY=' + rec.dias.map((d) => BY[d]).join(',');
    } else if (rec.tipo === 'dias') e.rrule = `FREQ=DAILY;INTERVAL=${n}`;
    else if (rec.tipo === 'semanas') e.rrule = `FREQ=WEEKLY;INTERVAL=${n}`;
    else if (rec.tipo === 'meses') e.rrule = `FREQ=MONTHLY;INTERVAL=${n}`;
    evs.push(e);
  }
  if (!evs.length) { toast('Nenhum evento para exportar'); return; }
  compartilhaArquivo(lista.length === 1 ? `${semAcento(lista[0].nome || lista[0].titulo).replace(/[^a-z0-9]+/g, '-')}.ics` : 'monitor-casa-agenda.ics', 'text/calendar', montaIcs(evs));
}

// ------------------------------------------------------------ AGENDA
function linhaVisita(p, ds) {
  const q = ds.length === 1 ? SEM_3[dataObj(ds[0]).getDay()] + ' ' + dataCurta(ds[0]) : ds.map((d) => SEM_3[dataObj(d).getDay()]).join(', ');
  return `<button class="item toca" data-pessoa="${p.id}"><div class="corpo"><div class="t">${bolinha(p.nome)}${esc(p.nome)}</div><div class="meta">${esc([p.funcao || 'Funcionário', textoHorario(p)].filter(Boolean).join(' · '))}</div></div>${q ? `<span class="pilula">${esc(q)}</span>` : ''}</button>`;
}
let AG = { modo: 'lista', cat: '', mes: hojeIso().slice(0, 7), dia: hojeIso(), pausadas: false };
DESENHA.agenda = function () {
  const el = $('#t-agenda');
  const todas = rotinas();
  const cats = [...new Set(todas.map((x) => x.r.categoria).filter(Boolean))].sort((a, b) => CATEGORIAS.indexOf(a) - CATEGORIAS.indexOf(b));
  const filtra = (x) => (!AG.cat || x.r.categoria === AG.cat);
  const cons = consertosAgendados(); if (cons.length) cats.push('Manutenção');
  const consF = !AG.cat || AG.cat === 'Manutenção' ? cons : [];
  const eq = equipe().filter((p) => visitas(p, hojeIso(), somaDias(hojeIso(), 31)).length); if (eq.length) cats.push('Equipe');
  const eqF = !AG.cat || AG.cat === 'Equipe' ? eq : [];
  const eqGrupo = (t) => t === 'Hoje' ? eqF.filter((p) => vemNoDia(p, hojeIso())).map((p) => linhaVisita(p, [])).join('')
    : t === 'Próximos 7 dias' ? eqF.map((p) => { const ds = visitas(p, somaDias(hojeIso(), 1), somaDias(hojeIso(), 7)); return ds.length ? linhaVisita(p, ds) : ''; }).join('') : '';
  let corpo = '';
  if (AG.modo === 'lista') {
    const ativas = todas.filter((x) => x.prox && filtra(x)).sort((a, b) => a.prox.localeCompare(b.prox));
    const grupos = [['Atrasadas', (n) => n < 0], ['Hoje', (n) => n === 0], ['Próximos 7 dias', (n) => n >= 1 && n <= 7], ['Este mês', (n) => n > 7 && n <= 31], ['Mais para frente', (n) => n > 31]];
    corpo = grupos.map(([t, f]) => { const g = ativas.filter((x) => f(diasAte(x.prox))); const gc = consF.filter((m) => f(diasAte(m.data))); const ge = eqGrupo(t); return g.length || gc.length || ge ? `<h2>${t}</h2><div class="cartao lista">${ge}${gc.map(linhaConserto).join('')}${g.map((x) => linhaRotina(x, { feito: diasAte(x.prox) <= 0 })).join('')}</div>` : ''; }).join('');
    const sd = todas.filter((x) => semData(x.r) && filtra(x));
    if (sd.length) corpo = `<h2>Sem data <a class="mais" id="ag-datas">Definir datas ›</a></h2><div class="cartao lista">${sd.map((x) => linhaRotina(x)).join('')}</div>` + corpo;
    const paus = todas.filter((x) => !x.prox && !semData(x.r) && filtra(x));
    if (paus.length) corpo += `<h2>Pausadas ou concluídas</h2><div class="cartao lista">${paus.map((x) => linhaRotina(x)).join('')}</div>`;
    if (!todas.length && !cons.length && !eq.length) corpo = '<div class="vazio">Nenhuma rotina cadastrada</div>';
  } else {
    const [a, m] = AG.mes.split('-').map(Number);
    const ini = `${AG.mes}-01`; const fimD = new Date(a, m, 0).getDate(); const fim = `${AG.mes}-${String(fimD).padStart(2, '0')}`;
    const porDia = {};
    todas.filter(filtra).forEach((x) => {
      if (x.prox && x.prox < hojeIso() && x.prox >= ini) (porDia[x.prox] = porDia[x.prox] || []).push({ ...x, atrasada: true });
      ocorrencias(x.r, ini, fim).forEach((d) => (porDia[d] = porDia[d] || []).push(x));
    });
    consF.filter((m) => m.data >= ini && m.data <= fim).forEach((m) => (porDia[m.data] = porDia[m.data] || []).push({ conserto: m, atrasada: m.data < hojeIso() }));
    eqF.forEach((p) => visitas(p, ini, fim).forEach((d) => (porDia[d] = porDia[d] || []).push({ pessoa: p })));
    const pad = new Date(a, m - 1, 1).getDay();
    corpo = `<div class="cartao"><div class="cal-cab"><button id="m-ant" aria-label="Mês anterior">‹</button><b>${MESES[m - 1]} ${a}</b><button id="m-prox" aria-label="Próximo mês">›</button></div>
      <div class="cal">${SEM_CURTA.map((s) => `<div class="sem">${s}</div>`).join('')}
      ${Array.from({ length: pad }, () => '<button class="fora"></button>').join('')}
      ${Array.from({ length: fimD }, (_, i) => { const d = `${AG.mes}-${String(i + 1).padStart(2, '0')}`; const l = porDia[d] || [];
        return `<button data-dia="${d}" class="${d === hojeIso() ? 'hoje' : ''} ${d === AG.dia ? 'sel' : ''}">${i + 1}<span class="pts">${l.slice(0, 3).map((x) => `<i class="${x.atrasada ? 'v' : x.conserto ? 'm' : x.pessoa ? 'f' : ''}"></i>`).join('')}</span></button>`; }).join('')}
      </div></div>
      <h2>${maiuscula(dataLonga(AG.dia))}</h2>
      <div class="cartao lista">${(porDia[AG.dia] || []).map((x) => x.pessoa ? linhaVisita(x.pessoa, []) : x.conserto ? linhaConserto(x.conserto) : linhaRotina(x, { feito: AG.dia <= hojeIso() })).join('') || '<div class="vazio">Nada neste dia</div>'}</div>`;
  }
  el.innerHTML = `<div class="titulo-linha"><h1>Agenda</h1><button class="mais-btn" id="ag-nova" aria-label="Nova rotina">+</button></div>
    <div class="segm"><button data-modo="lista" class="${AG.modo === 'lista' ? 'on' : ''}">Lista</button><button data-modo="mes" class="${AG.modo === 'mes' ? 'on' : ''}">Mês</button></div>
    <div class="chips"><button class="chip ${!AG.cat ? 'on' : ''}" data-cat="">Todas</button>${cats.map((c) => `<button class="chip ${AG.cat === c ? 'on' : ''}" data-cat="${esc(c)}">${esc(c)}</button>`).join('')}</div>
    ${corpo}
    <div class="botoes"><button class="botao largo" id="ag-cal">${IC.calendario} Exportar para o Calendário</button></div>`;
  $('#ag-nova').addEventListener('click', () => formRotina(null));
  $('#ag-datas', el)?.addEventListener('click', formDatas);
  $$('[data-modo]', el).forEach((b) => b.addEventListener('click', () => { AG.modo = b.dataset.modo; DESENHA.agenda(); }));
  $$('[data-cat]', el).forEach((b) => b.addEventListener('click', () => { AG.cat = b.dataset.cat; DESENHA.agenda(); }));
  $$('[data-dia]', el).forEach((b) => b.addEventListener('click', () => { AG.dia = b.dataset.dia; DESENHA.agenda(); }));
  $('#m-ant', el)?.addEventListener('click', () => { AG.mes = somaMeses(AG.mes + '-01', -1).slice(0, 7); AG.dia = AG.mes + '-01'; DESENHA.agenda(); });
  $('#m-prox', el)?.addEventListener('click', () => { AG.mes = somaMeses(AG.mes + '-01', 1).slice(0, 7); AG.dia = AG.mes + '-01'; DESENHA.agenda(); });
  $('#ag-cal').addEventListener('click', () => exportaCalendario([...todas.filter((x) => x.prox).map((x) => x.r), ...cons]));
};

// ------------------------------------------------------------ LISTAS
let ABA_LISTA = 'compras';
function linhaLista(x) {
  const meta = [x.qtd, x.lista === 'casa' && x.prioridade ? 'prioridade ' + x.prioridade : '', x.valor ? reais(x.valor) : '', x.prazo ? 'até ' + dataCurta(x.prazo) : '', pega(x.pessoa)?.nome || x.responsavel, nomeComodo(x.comodo), x.nota].filter(Boolean).join(' · ');
  return `<div class="item ${x.feito ? 'feito' : ''}"><button class="marcar ${x.feito ? 'on' : ''}" data-marca="${x.id}" aria-label="Marcar"></button>
    <button class="corpo toca" data-li="${x.id}" style="text-align:left"><div class="t">${esc(x.texto)}</div><div class="meta">${bolinha(x.criadoPor)}${esc(meta)}</div></button>${(x.fotos || [])[0] ? `<img class="mini" data-li-foto="${x.id}" data-mini="${esc(x.fotos[0].c)}" alt="">` : ''}</div>`;
}
function ligaLinhasLista(el) {
  $$('[data-marca]', el).forEach((b) => b.addEventListener('click', () => { const x = pega(b.dataset.marca); x.feito = !x.feito; if (x.feito) x.feitoEm = hojeIso(); salva(x); }));
  $$('[data-li]', el).forEach((b) => b.addEventListener('click', () => formItemLista(pega(b.dataset.li))));
  $$('[data-li-foto]', el).forEach((img) => { miniatura(img.dataset.mini).then((u) => { if (u) img.src = u; }); img.addEventListener('click', () => abreArquivo(pega(img.dataset.liFoto).fotos[0])); });
}
function formItemLista(x) {
  const extra = {
    casa: [{ k: 'prioridade', r: 'Prioridade', t: 'select', op: ['', 'alta', 'média', 'baixa'] }, { k: 'valor', r: 'Valor estimado', t: 'dinheiro' }, { k: 'link', r: 'Link do produto', t: 'texto', inteiro: true }],
    afazeres: [{ k: 'pessoa', r: 'Para quem', t: 'select', op: () => [['', '—'], ...equipe().map((p) => [p.id, p.nome])] }, { k: 'prazo', r: 'Prazo', t: 'data' }],
  }[x.lista] || [];
  formulario(x.lista === 'afazeres' ? 'Tarefa' : 'Item', [
    { k: 'texto', r: 'Descrição', t: 'texto', obrig: true, inteiro: true },
    { k: 'fotos', r: 'Foto', t: 'fotos' },
    { k: 'qtd', r: 'Quantidade', t: 'texto' },
    { k: 'lista', r: 'Lista', t: 'select', op: LISTAS },
    ...extra,
    { k: 'comodo', r: 'Cômodo', t: 'select', op: opComodos },
    { k: 'nota', r: 'Observações', t: 'area' },
  ], x, (v) => { Object.assign(x, v); salva(x); }, { meta: x.criadoPor ? `Adicionado por ${esc(x.criadoPor)}` : '', aoApagar: () => apaga(x) });
  if (x.lista !== 'afazeres') {
    const corpo = $('#folha-corpo'); const p = x.produto && pega(x.produto);
    const b = document.createElement('button'); b.className = 'botao largo'; b.style.marginTop = '8px';
    b.textContent = p ? 'Ver produto' : 'Guardar como produto';
    b.addEventListener('click', () => p ? formProduto(p, x.lista) : formulario('Novo produto', [
      { k: 'nome', r: 'Produto', t: 'texto', obrig: true }, { k: 'marca', r: 'Marca', t: 'texto' },
      { k: 'opcoes', r: 'Sabores / modelos', t: 'texto', inteiro: true, ph: 'Ex.: Clear, Limão, Maçã', dica: 'Separe por vírgula.' }, { k: 'fotos', r: 'Foto', t: 'fotos' },
    ], { nome: x.texto, fotos: x.fotos || [] }, (v) => { const np = novo('produto', v); x.produto = np.id; salva(x); toast('Produto guardado'); }));
    ($('.botoes', corpo) || corpo).appendChild(b);
  }
}
// ------------------------------------------------------------ PRODUTOS (itens prontos para as listas: marca, sabores/modelos, foto)
const IC_PRODUTOS = '<svg viewBox="0 0 24 24"><path d="M4.5 8.5h15l-1.4 11.2a1.5 1.5 0 0 1-1.5 1.3H7.4a1.5 1.5 0 0 1-1.5-1.3L4.5 8.5z"/><path d="M8.5 11V7a3.5 3.5 0 0 1 7 0v4"/></svg>';
const opcoesDe = (p) => String(p.opcoes || '').split(',').map((s) => s.trim()).filter(Boolean);
const nomeProduto = (p, op) => [p.nome, p.marca, op].filter(Boolean).join(' ');
const produtos = () => daCasa('produto').sort((a, b) => nomeProduto(a).localeCompare(nomeProduto(b)));
function achaProdutos(q) {
  const n = semAcento(q.trim().toLowerCase()); if (!n) return produtos();
  return produtos().filter((p) => semAcento(`${nomeProduto(p)} ${p.opcoes || ''}`.toLowerCase()).includes(n));
}
function linhaProduto(p) {
  const ops = opcoesDe(p);
  return `<div class="item"><button class="corpo toca" data-prod="${p.id}" style="text-align:left;display:flex;align-items:center;gap:12px">
    ${(p.fotos || [])[0] ? `<img class="mini prod" data-mini="${esc(p.fotos[0].c)}" alt="">` : `<span class="mini prod vazia">${IC_PRODUTOS}</span>`}
    <span><div class="t">${esc([p.nome, p.marca].filter(Boolean).join(' · '))}</div>${ops.length ? `<div class="meta">${esc(ops.join(', '))}</div>` : ''}</span></button>
    <button class="botao peq" data-ed-prod="${p.id}">Editar</button></div>`;
}
function ligaMinis(box) { $$('img[data-mini]', box).forEach((img) => miniatura(img.dataset.mini).then((u) => { if (u) img.src = u; })); }
// folha com todos os produtos: tocar = escolher sabor/modelo e mandar para a lista
function abreProdutos(lista, busca = '') {
  const corpo = abreFolha('Produtos', '', `<div class="form" style="margin-bottom:10px"><div class="f inteiro"><input type="search" id="pr-busca" placeholder="Procurar…" value="${esc(busca)}"></div></div>
    <div id="pr-res"></div><div class="botoes"><button class="botao largo" id="pr-novo">+ Novo produto</button></div>`);
  const res = $('#pr-res', corpo);
  const desenha = () => {
    const ps = achaProdutos($('#pr-busca', corpo).value);
    res.innerHTML = `<div class="cartao lista">${ps.map(linhaProduto).join('') || `<div class="vazio">${produtos().length ? 'Nada encontrado' : 'Nenhum produto cadastrado'}</div>`}</div>`;
    ligaMinis(res);
    $$('[data-prod]', res).forEach((b) => b.addEventListener('click', () => escolheProduto(pega(b.dataset.prod), lista)));
    $$('[data-ed-prod]', res).forEach((b) => b.addEventListener('click', () => formProduto(pega(b.dataset.edProd), lista)));
  };
  $('#pr-busca', corpo).addEventListener('input', desenha);
  $('#pr-novo', corpo).addEventListener('click', () => formProduto(null, lista, $('#pr-busca', corpo).value.trim()));
  desenha();
}
function escolheProduto(p, lista) {
  const ops = opcoesDe(p);
  const adiciona = (escolhidas, qtd) => {
    (escolhidas.length ? escolhidas : ['']).forEach((op) => novo('lista', { lista, texto: nomeProduto(p, op), qtd, produto: p.id, opcao: op, fotos: (p.fotos || []).slice(0, 1), feito: false }));
    mudou(); toast(escolhidas.length > 1 ? `${escolhidas.length} itens adicionados` : 'Item adicionado');
  };
  if (!ops.length) { adiciona([], ''); fechaFolha(); return; }
  const corpo = abreFolha(nomeProduto(p), '', `${(p.fotos || [])[0] ? `<img class="foto-prod" data-mini="${esc(p.fotos[0].c)}" alt="">` : ''}
    <div class="rotulo" style="color:var(--cinza-med);margin:4px 0 8px">${esc(p.opcaoNome || 'Qual?')}</div>
    <div class="chips" style="flex-wrap:wrap">${ops.map((o) => `<button class="chip" data-op="${esc(o)}">${esc(o)}</button>`).join('')}</div>
    <div class="form" style="margin-top:6px"><div class="f inteiro"><label>Quantidade</label><input id="pr-qtd" placeholder="Ex.: 2" inputmode="text"></div></div>
    <div class="botoes"><button class="botao principal largo" id="pr-add" disabled>Adicionar à lista</button></div>`, { aoFechar: () => desenhaTela() });
  ligaMinis(corpo);
  const marcadas = () => $$('[data-op].on', corpo).map((b) => b.dataset.op);
  $$('[data-op]', corpo).forEach((b) => b.addEventListener('click', () => { b.classList.toggle('on'); const n = marcadas().length; $('#pr-add', corpo).disabled = !n; $('#pr-add', corpo).textContent = n > 1 ? `Adicionar ${n} à lista` : 'Adicionar à lista'; }));
  $('#pr-add', corpo).addEventListener('click', () => { adiciona(marcadas(), $('#pr-qtd', corpo).value.trim()); fechaFolha(); });
}
function formProduto(p, lista, nomeInicial = '') {
  formulario(p ? 'Produto' : 'Novo produto', [
    { k: 'nome', r: 'Produto', t: 'texto', obrig: true, ph: 'Ex.: Detergente' },
    { k: 'marca', r: 'Marca', t: 'texto', ph: 'Ex.: Ypê' },
    { k: 'opcoes', r: 'Sabores / modelos', t: 'texto', inteiro: true, ph: 'Ex.: Clear, Limão, Maçã', dica: 'Separe por vírgula.' },
    { k: 'fotos', r: 'Foto', t: 'fotos' },
    { k: 'nota', r: 'Nota', t: 'area', ph: 'Ex.: onde comprar, tamanho' },
  ], p || { nome: nomeInicial }, (v) => {
    if (p) { Object.assign(p, v); salva(p); } else novo('produto', v);
    mudou(); setTimeout(() => abreProdutos(lista), 350);
  }, p ? { aoApagar: () => apaga(p) } : {});
}
// sugestões enquanto digita na lista
function sugereProdutos(el, lista) {
  const inp = $('#add-texto', el); const box = $('#pr-sug', el); if (!inp || !box) return;
  inp.addEventListener('input', () => {
    const q = inp.value.trim();
    const ps = q.length >= 2 ? achaProdutos(q).slice(0, 6) : [];
    box.innerHTML = ps.map((p) => `<button type="button" class="chip" data-sug="${p.id}">${esc(nomeProduto(p))}</button>`).join('');
    $$('[data-sug]', box).forEach((b) => b.addEventListener('click', () => { inp.value = ''; box.innerHTML = ''; escolheProduto(pega(b.dataset.sug), lista); }));
  });
}
DESENHA.listas = function () {
  const el = $('#t-listas');
  const itens = daCasa('lista');
  const da = (l) => itens.filter((x) => x.lista === l);
  const abertos = da(ABA_LISTA).filter((x) => !x.feito).sort((a, b) => (a.criado || 0) - (b.criado || 0));
  const feitos = da(ABA_LISTA).filter((x) => x.feito).sort((a, b) => (b.at || 0) - (a.at || 0));
  const ph = { compras: 'Adicionar item', casa: 'Adicionar item', afazeres: 'Nova tarefa' }[ABA_LISTA] || 'Adicionar item';
  const eqL = equipe();
  const ultimoP = lerPref('tarefa-pessoa');
  const grupos = ABA_LISTA === 'afazeres' ? [...eqL.map((p) => [p, abertos.filter((x) => x.pessoa === p.id)]), [null, abertos.filter((x) => !x.pessoa || !pega(x.pessoa))]].filter(([, l]) => l.length) : null;
  el.innerHTML = `<h1>Listas</h1>
    <div class="segm">${LISTAS.map(([k, t]) => { const n = da(k).filter((x) => !x.feito).length; return `<button data-lista="${k}" class="${ABA_LISTA === k ? 'on' : ''}">${t}${n ? ` (${n})` : ''}</button>`; }).join('')}</div>
    <form class="add-rapido" id="add-lista"><input id="add-texto" placeholder="${esc(ph)}" enterkeyhint="done" autocomplete="off">${ABA_LISTA === 'afazeres' && eqL.length ? `<select id="add-pessoa" class="add-sel"><option value="">Para quem</option>${eqL.map((p) => `<option value="${p.id}"${p.id === ultimoP ? ' selected' : ''}>${esc(p.nome.split(' ')[0])}</option>`).join('')}</select>` : ''}${ABA_LISTA !== 'afazeres' ? `<button type="button" class="prod-btn" id="abre-prod" aria-label="Produtos">${IC_PRODUTOS}</button>` : ''}<button>+</button></form>
    <div class="chips" id="pr-sug" style="margin-top:-6px"></div>
    ${grupos ? (grupos.map(([p, l]) => `<h2>${p ? esc(p.nome) : 'Sem responsável'}${p && p.telefone ? ` <a class="mais" data-envia-tarefas="${p.id}">Enviar ›</a>` : ''}</h2><div class="cartao lista">${l.map(linhaLista).join('')}</div>`).join('') || '<div class="cartao lista"><div class="vazio">Nenhuma tarefa pendente</div></div>')
      : `<div class="cartao lista">${abertos.map(linhaLista).join('') || '<div class="vazio">Lista vazia</div>'}</div>`}
    ${feitos.length ? `<h2>${ABA_LISTA === 'afazeres' ? 'Concluídas' : 'Comprados'} (${feitos.length}) <a class="mais" id="limpa-feitos">Limpar</a></h2><div class="cartao lista">${feitos.slice(0, 30).map(linhaLista).join('')}</div>` : ''}
    ${ABA_LISTA === 'compras' && abertos.length ? `<div class="botoes"><button class="botao largo" id="envia-lista">${IC.enviar} Enviar lista</button></div>` : ''}`;
  $$('[data-lista]', el).forEach((b) => b.addEventListener('click', () => { ABA_LISTA = b.dataset.lista; DESENHA.listas(); }));
  $('#add-lista').addEventListener('submit', (e) => {
    e.preventDefault(); const inp = $('#add-texto'); const t = inp.value.trim(); if (!t) return;
    const pp = $('#add-pessoa')?.value || ''; if ($('#add-pessoa')) gravarPref('tarefa-pessoa', pp);
    novo('lista', { lista: ABA_LISTA, texto: t, feito: false, ...(pp ? { pessoa: pp } : {}) });
    inp.value = ''; DESENHA.listas(); $('#add-texto').focus();
  });
  $('#abre-prod', el)?.addEventListener('click', () => abreProdutos(ABA_LISTA));
  sugereProdutos(el, ABA_LISTA);
  $('#limpa-feitos', el)?.addEventListener('click', () => { if (confirm('Remover os itens concluídos da lista?')) { feitos.forEach((x) => { x.apagado = true; salva(x, true); }); mudou(); } });
  $('#envia-lista', el)?.addEventListener('click', () => compartilhaTexto(`Compras (${casaAtual().nome}):\n` + abertos.map((x) => `• ${x.texto}${x.qtd ? ' (' + x.qtd + ')' : ''}`).join('\n'), 'Compras'));
  ligaLinhasLista(el);
};

// ------------------------------------------------------------ PESSOAS (funcionários e contatos com Pix)
let ABA_PESSOA = 'funcionario';
DESENHA.pessoas = function () {
  const el = $('#t-pessoas');
  const ps = daCasa('pessoa').filter((p) => (p.papel || 'contato') === ABA_PESSOA).sort((a, b) => a.nome.localeCompare(b.nome));
  el.innerHTML = `<div class="titulo-linha"><h1>Pessoas</h1><button class="mais-btn" id="p-nova" aria-label="Adicionar">+</button></div>
    <div class="segm"><button data-pp="funcionario" class="${ABA_PESSOA === 'funcionario' ? 'on' : ''}">Funcionários</button><button data-pp="contato" class="${ABA_PESSOA === 'contato' ? 'on' : ''}">Contatos e Pix</button></div>
    <div class="cartao lista">${ps.map((p) => `<div class="item"><button class="corpo toca" data-pessoa="${p.id}" style="text-align:left"><div class="t">${bolinha(p.nome)}${esc(p.nome)}</div>
      <div class="meta">${esc([p.funcao, p.papel === 'funcionario' ? textoRecorrencia(recPessoa(p)) : '', p.telefone].filter(Boolean).join(' · '))}</div></button>
      ${p.pix ? `<button class="botao peq" data-pix="${esc(p.pix)}">${IC.copiar} Pix</button>` : ''}</div>`).join('') || `<div class="vazio">${ABA_PESSOA === 'funcionario' ? 'Nenhum funcionário cadastrado' : 'Nenhum contato cadastrado'}</div>`}</div>`;
  $$('[data-pp]', el).forEach((b) => b.addEventListener('click', () => { ABA_PESSOA = b.dataset.pp; DESENHA.pessoas(); }));
  $('#p-nova').addEventListener('click', () => formPessoa(null));
};
function formPessoa(p) {
  const nova = !p;
  formulario(nova ? (ABA_PESSOA === 'funcionario' ? 'Novo funcionário' : 'Novo contato') : 'Editar', [
    { k: 'nome', r: 'Nome', t: 'texto', obrig: true, inteiro: true },
    { k: 'papel', r: 'Tipo', t: 'select', op: [['funcionario', 'Funcionário'], ['contato', 'Contato / fornecedor']] },
    { k: 'funcao', r: 'Função / serviço', t: 'texto', ph: 'Ex.: faxineira, gás' },
    { k: 'telefone', r: 'Telefone / WhatsApp', t: 'tel' },
    { k: 'pix', r: 'Chave Pix', t: 'texto' },
    { k: 'rec', r: 'Frequência de trabalho', t: 'recorrencia' },
    { k: 'inicio', r: 'Data de referência', t: 'data' },
    { k: 'entrada', r: 'Entrada', t: 'hora' },
    { k: 'saida', r: 'Saída', t: 'hora' },
    { k: 'valor', r: 'Valor (diária / mês / serviço)', t: 'dinheiro' },
    { k: 'cpf', r: 'CPF', t: 'cpf' },
    { k: 'endereco', r: 'Endereço', t: 'texto', inteiro: true },
    { k: 'nota', r: 'Observações', t: 'area' },
  ], { ...valoresPessoa(p), rec: p ? (p.papel === 'funcionario' ? recPessoa(p) : p.rec || { tipo: 'unica' }) : (ABA_PESSOA === 'funcionario' ? { tipo: 'semana', dias: [] } : { tipo: 'unica' }), inicio: p?.inicio || hojeIso() }, (v) => {
    v.dias = v.rec && v.rec.tipo === 'semana' ? v.rec.dias : [];
    if (v.entrada || v.saida) v.horario = ''; // o horário antigo, escrito à mão, dá lugar à entrada/saída
    if (nova) novo('pessoa', v); else Object.assign(p, v); if (!nova) salva(p); mudou();
  }, nova ? {} : { aoApagar: () => apaga(p) });
}
// horário antigo escrito à mão ("7 às 17", "8h-16h30") vira entrada/saída no formulário
function valoresPessoa(p) {
  if (!p) return { papel: ABA_PESSOA, dias: [] };
  const v = { ...p };
  if (!v.entrada && v.horario) {
    const m = /(\d{1,2})(?:[:h](\d{2}))?\D+(\d{1,2})(?:[:h](\d{2}))?/.exec(v.horario);
    if (m) { const z = (n) => String(n || 0).padStart(2, '0'); v.entrada = `${z(m[1])}:${z(m[2])}`; v.saida = `${z(m[3])}:${z(m[4])}`; }
  }
  return v;
}
function abrePessoa(p) {
  if (!p) return;
  const pags = daCasa('gasto').filter((g) => g.pessoa === p.id).sort((a, b) => b.data.localeCompare(a.data));
  const rots = daCasa('rotina').filter((r) => r.contato === p.id);
  const tars = daCasa('lista').filter((x) => x.lista === 'afazeres' && !x.feito && x.pessoa === p.id);
  const cons = daCasa('manutencao').filter((m) => m.prestador === p.id).sort((a, b) => (b.data || '').localeCompare(a.data || ''));
  const corpo = abreFolha(p.nome, esc(p.funcao || (p.papel === 'funcionario' ? 'Funcionário' : 'Contato')), `
    <div class="campos">
      ${campo('Telefone', esc(p.telefone))}${campo('Pix', p.pix ? `<span class="segredo">${esc(p.pix)}</span>` : '')}
      ${p.papel === 'funcionario' ? campo('Frequência', esc(textoRecorrencia(recPessoa(p)))) : ''}
      ${campo('Horário', esc(textoHorario(p)))}${campo('Valor', p.valor ? reais(p.valor) : '')}${campo('CPF', esc(formataCPF(p.cpf)))}
      ${campo('Endereço', esc(p.endereco), true)}${campo('Observações', esc(p.nota), true)}
    </div>
    <div class="botoes">
      ${p.pix ? `<button class="botao principal" data-pix="${esc(p.pix)}">${IC.copiar} Copiar Pix</button>` : ''}
      ${p.telefone ? `<a class="botao" href="${telLink(p.telefone)}">${IC.telefone} Ligar</a><a class="botao" href="${zapLink(p.telefone)}" target="_blank" rel="noopener">${IC.zap} WhatsApp</a>` : ''}
      <button class="botao" id="p-pagar">${IC.dinheiro} Registrar pagamento</button>
      <button class="botao" id="p-editar">Editar</button>
    </div>
    ${tars.length ? `<h2>Tarefas${p.telefone ? ` <a class="mais" data-envia-tarefas="${p.id}">Enviar ›</a>` : ''}</h2><div class="cartao lista">${tars.map(linhaLista).join('')}</div>` : ''}
    ${rots.length ? `<h2>Rotinas</h2><div class="cartao lista">${rots.map((r) => linhaRotina({ r, prox: proxima(r) })).join('')}</div>` : ''}
    ${cons.length ? `<h2>Manutenção</h2><div class="cartao lista">${cons.map((m) => m.status === 'agendado' && m.data ? linhaConserto(m) : linhaManut(m)).join('')}</div>` : ''}
    <h2>Pagamentos</h2>
    <div class="cartao lista">${pags.map((g) => `<div class="item"><div class="corpo"><div class="t">${esc(g.descricao)}</div><div class="meta">${dataBR(g.data)}${g.pagoPor ? ' · pago por ' + esc(g.pagoPor) : ''}</div></div><span class="valor">${reais(g.valor)}</span></div>`).join('') || '<div class="vazio">Nenhum pagamento registrado</div>'}</div>`);
  ligaLinhasLista(corpo);
  $('#p-editar', corpo).addEventListener('click', () => formPessoa(p));
  $('#p-pagar', corpo).addEventListener('click', () => formulario('Pagamento', [
    { k: 'data', r: 'Data', t: 'data' }, { k: 'valor', r: 'Valor', t: 'dinheiro', obrig: true },
    { k: 'descricao', r: 'Referente a', t: 'texto', inteiro: true }, { k: 'pagoPor', r: 'Pago por', t: 'select', op: membros },
    { k: 'comprovante', r: 'Comprovante', t: 'fotos' },
  ], { data: hojeIso(), valor: p.valor || '', descricao: `${p.nome}${p.funcao ? ' (' + p.funcao + ')' : ''}`, pagoPor: CFG.nome }, (v) => {
    novo('gasto', { ...v, categoria: p.papel === 'funcionario' ? 'Funcionários' : (/g[aá]s/i.test(p.funcao || '') ? 'Gás' : 'Outros'), pessoa: p.id }); mudou(); toast('Pagamento registrado');
  }, { meta: esc(p.nome) }));
}
