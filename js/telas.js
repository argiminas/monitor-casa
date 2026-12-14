/* monitor-casa — telas principais: Início, Agenda, Listas, Pessoas (e a navegação) */
'use strict';

// ------------------------------------------------------------ navegação
const RAIZ = { limpeza: 'mais', itens: 'mais', manut: 'mais', financas: 'mais', wifi: 'mais', automacao: 'mais', seguranca: 'mais', casas: 'mais', ajustes: 'mais' };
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
     <div class="botoes"><button class="botao principal largo" id="sync-agora">Sincronizar agora</button></div>
     <p class="nota">O app confere sozinho a cada 15 segundos enquanto está aberto, e toda vez que é aberto. O que você muda aqui aparece no outro celular em poucos segundos.</p>`);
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
  const p = e.target.closest('[data-pessoa]'); if (p) { abrePessoa(pega(p.dataset.pessoa)); return; }
  const pix = e.target.closest('[data-pix]'); if (pix) { e.stopPropagation(); copiar(pix.dataset.pix, 'Pix copiado'); }
});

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
        ? `<div class="t" style="font-weight:600">Buscando os dados…</div><p class="nota">Se a outra pessoa já usa o app, a casa aparece aqui em instantes. ${SYNC.erro ? esc(SYNC.erro) : ''}</p>
           <div class="botoes"><button class="botao largo" id="criar-casa">É a primeira vez: criar a casa</button></div>`
        : `<div class="t" style="font-weight:600">Vamos criar a sua casa</div><p class="nota">Ela já vem com os cômodos, as rotinas (gás, lixo, piscina, jardim, pragas, ar-condicionado, limpezas…) e a faxina por cômodo. Depois é só ajustar.</p>
           <div class="botoes"><button class="botao principal largo" id="criar-casa">Criar "Casa principal"</button></div>`}</div>`;
    $('#criar-casa').addEventListener('click', () => { criaCasa('Casa principal', true); toast('Casa criada'); });
    return;
  }
  const hoje = hojeIso();
  const rs = rotinas().filter((x) => x.prox);
  const atrasadas = rs.filter((x) => diasAte(x.prox) < 0).sort((a, b) => a.prox.localeCompare(b.prox));
  const deHoje = rs.filter((x) => x.prox === hoje);
  const vespera = rs.filter((x) => x.r.vespera && diasAte(x.prox) === 1);
  const semana = rs.filter((x) => { const n = diasAte(x.prox); return n >= 1 && n <= 7; }).sort((a, b) => a.prox.localeCompare(b.prox));
  const insumos = rs.filter(insumoPendente);
  const dow = new Date().getDay();
  const vemHoje = daCasa('pessoa').filter((p) => p.papel === 'funcionario' && (p.dias || []).includes(dow));
  const compras = daCasa('lista').filter((x) => x.lista === 'compras' && !x.feito).length;
  const afazeres = daCasa('lista').filter((x) => x.lista === 'afazeres' && !x.feito);
  const garantias = daCasa('item').filter((i) => i.garantia && diasAte(i.garantia) >= 0 && diasAte(i.garantia) <= 30);
  const manutAbertas = daCasa('manutencao').filter((m) => m.status !== 'resolvido').length;
  const nSemData = daCasa('rotina').filter(semData).length;

  el.innerHTML = `<h1>${saudacao()}${CFG.nome ? ', ' + esc(CFG.nome) : ''}</h1>
  <p class="sub">${maiuscula(dataLonga(hoje))}</p>
  <div class="grade">
    <button class="cartao kpi ${atrasadas.length ? 'alerta' : 'bom'}" data-vai="agenda"><span class="num">${atrasadas.length}</span><span class="rot">${atrasadas.length === 1 ? 'rotina atrasada' : 'rotinas atrasadas'}</span></button>
    <button class="cartao kpi" data-vai="agenda"><span class="num">${deHoje.length}</span><span class="rot">para hoje</span></button>
    <button class="cartao kpi" data-vai="listas"><span class="num">${compras}</span><span class="rot">na lista de compras</span></button>
    <button class="cartao kpi" data-vai="pessoas"><span class="num">${vemHoje.length}</span><span class="rot">${vemHoje.length ? 'vem hoje: ' + esc(vemHoje.map((p) => p.nome.split(' ')[0]).join(', ')) : 'funcionários hoje'}</span></button>
  </div>
  ${CFG.modo === 'github' && estadoPush() === 'inativo' && !lerPref('push-dispensado') ? `<div class="cartao" style="margin-top:14px"><div class="t" style="font-weight:600">Receber avisos no celular?</div>
     <div class="botoes"><button class="botao principal" data-vai="ajustes">Ativar</button><button class="botao" id="push-dispensa">Agora não</button></div></div>` : ''}
  ${nSemData ? `<button class="cartao modulo aviso-cartao" style="margin-top:14px" id="ir-sem-data"><div class="icone">${IC.agenda}</div><div><div class="t">${plural(nSemData, 'rotina sem data', 'rotinas sem data')}</div><div class="d">Diga quando é a próxima vez de cada uma (gás, piscina, dedetização…)</div></div><span class="seta">›</span></button>` : ''}
  ${atrasadas.length ? `<div class="cartao atencao" style="margin-top:14px"><div class="rotulo">Atrasadas</div><div>${atrasadas.map((x) => linhaRotina(x, { feito: true, extra: ' · ' + quando(x.prox) })).join('')}</div></div>` : ''}
  ${insumos.length ? `<div class="cartao aviso-cartao" style="margin-top:14px"><div class="rotulo">Comprar antes</div>
     ${insumos.map(({ r, prox }) => `<div class="item"><div class="corpo"><div class="t">${esc(r.insumos)}</div><div class="meta">${esc(r.nome)} · ${quando(prox)}</div></div><button class="add-btn" data-insumo="${r.id}">+ Compras</button></div>`).join('')}</div>` : ''}
  <h2>Hoje <a class="mais" data-vai="agenda">Agenda ›</a></h2>
  <div class="cartao lista">
    ${vespera.map((x) => linhaRotina(x, { titulo: 'Hoje à noite: ' + x.r.nome, extra: ' · coleta amanhã', semRec: true })).join('')}
    ${deHoje.map((x) => linhaRotina(x, { feito: true })).join('')}
    ${vemHoje.map((p) => `<button class="item toca" data-pessoa="${p.id}"><div class="corpo"><div class="t">${esc(p.nome)} vem hoje</div><div class="meta">${esc([p.funcao, textoHorario(p)].filter(Boolean).join(' · '))}</div></div><span class="seta">›</span></button>`).join('')}
    ${!vespera.length && !deHoje.length && !vemHoje.length ? '<div class="vazio">Nada marcado para hoje</div>' : ''}
  </div>
  ${afazeres.length ? `<h2>Afazeres <a class="mais" data-vai="listas" onclick="ABA_LISTA='afazeres'">Ver ›</a></h2><div class="cartao lista">${afazeres.slice(0, 5).map(linhaLista).join('')}</div>` : ''}
  <h2>Próximos 7 dias</h2>
  <div class="cartao lista">${semana.map((x) => linhaRotina(x)).join('') || '<div class="vazio">Nada nos próximos dias</div>'}</div>
  ${garantias.length ? `<h2>Garantias vencendo</h2><div class="cartao lista">${garantias.map((i) => `<button class="item toca" data-item="${i.id}"><div class="corpo"><div class="t">${esc(i.nome)}</div><div class="meta">Garantia até ${dataBR(i.garantia)}</div></div><span class="pilula a">${quando(i.garantia)}</span></button>`).join('')}</div>` : ''}
  ${manutAbertas ? `<h2>Manutenções em aberto</h2><button class="cartao modulo" data-vai="manut"><div class="icone">${IC.ferramenta}</div><div><div class="t">${plural(manutAbertas, 'manutenção', 'manutenções')}</div><div class="d">Toque para ver</div></div><span class="seta">›</span></button>` : ''}`;
  ligaLinhasLista(el);
  $('#ir-sem-data', el)?.addEventListener('click', formDatas);
  $('#push-dispensa', el)?.addEventListener('click', () => { gravarPref('push-dispensado', '1'); DESENHA.inicio(); toast('Dá para ativar depois em Mais › Ajustes'); });
};
// definir de uma vez a próxima data das rotinas que ainda não têm
function formDatas() {
  const rs = daCasa('rotina').filter(semData).sort((a, b) => CATEGORIAS.indexOf(a.categoria) - CATEGORIAS.indexOf(b.categoria));
  const corpo = abreFolha('Quando é a próxima vez?', 'Deixe em branco o que ainda não sabe', `
    <div class="form">${rs.map((r) => `<div class="f inteiro"><label>${esc(r.nome)} · ${esc(textoRecorrencia(r.rec))}</label><input type="date" data-dt="${r.id}"></div>`).join('')}</div>
    <div class="botoes"><button class="botao principal largo" id="dt-salvar">Salvar datas</button></div>
    <p class="nota">Dica: se foi feita há pouco, coloque a data da próxima vez (ex.: gás trocado hoje → daqui a uns 2 meses). As que vocês não usam, abra na Agenda e toque em "Pausar" ou "Apagar".</p>`);
  $('#dt-salvar', corpo).addEventListener('click', () => {
    let n = 0;
    $$('[data-dt]', corpo).forEach((i) => { if (i.value) { const r = pega(i.dataset.dt); r.inicio = i.value; salva(r, true); n++; } });
    fechaFolha(); mudou(); toast(n ? `${plural(n, 'data salva', 'datas salvas')}` : 'Nada mudou');
  });
}

function telaBoasVindas() {
  setTimeout(() => {
    $('#bv-sync')?.addEventListener('click', () => formAjustes(true));
    $('#bv-local')?.addEventListener('click', () => { CFG = { nome: '', modo: 'local' }; formAjustes(true); });
  });
  return `<h1>Bem-vindo</h1><p class="sub">O monitor da casa, para você e a Camila.</p>
    <div class="cartao"><div class="t" style="font-weight:600">Sincronizar os dois celulares</div>
      <p class="nota">Tudo o que um muda aparece no outro. Os dados ficam num repositório privado do GitHub (de graça). Veja o passo a passo no GUIA.</p>
      <div class="botoes"><button class="botao principal largo" id="bv-sync">Configurar</button></div></div>
    <div class="cartao"><div class="t" style="font-weight:600">Só experimentar</div>
      <p class="nota">Usa só neste celular, sem sincronizar. Dá para ligar a sincronização depois em Mais › Ajustes.</p>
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
      ${campo('Próxima vez', prox ? esc(maiuscula(quando(prox))) + (diasAte(prox) > 1 ? '' : '') : 'pausada')}
      ${campo('Repete', esc(textoRecorrencia(r.rec)))}
      ${campo('Última vez', r.ultima ? dataBR(r.ultima) : 'ainda não')}
      ${campo('Responsável', esc(r.responsavel))}
      ${r.insumos ? campo('Comprar antes', `${esc(r.insumos)}${r.aviso ? ` <small>(aviso ${r.aviso} dias antes)</small>` : ''}`, true) : ''}
      ${contato ? campo('Contato', `${esc(contato.nome)}${contato.telefone ? ' · ' + esc(contato.telefone) : ''}`, true) : ''}
      ${item ? campo('Item', esc(item.nome), true) : ''}
      ${r.nota ? campo('Nota', esc(r.nota), true) : ''}
    </div>
    <div class="botoes">
      ${prox ? '<button class="botao principal" id="r-feito">Marcar como feita</button>' : ''}
      <button class="botao" id="r-editar">Editar</button>
      <button class="botao" id="r-cal">${IC.calendario} Calendário</button>
      <button class="botao" id="r-pausa">${r.ativa === false ? 'Retomar' : 'Pausar'}</button>
    </div>
    <h2>Histórico</h2>
    <div class="cartao lista">${hist.map(linhaHistorico).join('') || '<div class="vazio">Ainda não foi feita pelo app</div>'}</div>`);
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
    { k: 'custo', r: 'Quanto custou', t: 'dinheiro', dica: 'Se tiver custo, vai para Finanças' },
    { k: 'nota', r: 'Observação', t: 'area', ph: r.nome.startsWith('Gás') ? 'Ex.: troquei o botijão 1' : '' },
    { k: 'fotos', r: 'Fotos', t: 'fotos' },
  ], { data: hojeIso(), quem: CFG.nome }, (v) => { concluiRotina(r, v); toast('Feito! Próxima: ' + (proxima(r) ? quando(proxima(r)) : '—')); }, { meta: esc(r.nome), rotuloSalvar: 'Concluir' });
}
function formRotina(r) {
  const nova = !r;
  const v = r ? { ...r, prox: proxima(r) || '' } : { categoria: 'Outros', rec: { tipo: 'meses', n: 1 }, prox: hojeIso(), ativa: true, aviso: 0 };
  formulario(nova ? 'Nova rotina' : 'Editar rotina', [
    { k: 'nome', r: 'Nome', t: 'texto', obrig: true, ph: 'Ex.: Limpeza da caixa d’água' },
    { k: 'categoria', r: 'Categoria', t: 'select', op: CATEGORIAS },
    { k: 'comodo', r: 'Cômodo / área', t: 'select', op: opComodos },
    { k: 'rec', r: 'Repete', t: 'recorrencia' },
    { k: 'prox', r: 'Próxima vez', t: 'data', dica: 'Para "dias da semana" não precisa' },
    { k: 'responsavel', r: 'Responsável', t: 'texto', ph: 'Ex.: faxineira, jardineiro' },
    { k: 'insumos', r: 'O que comprar antes', t: 'texto', inteiro: true, ph: 'Ex.: veneno, cloro (deixe vazio se não precisa)' },
    { k: 'aviso', r: 'Avisar quantos dias antes', t: 'numero' },
    { k: 'contato', r: 'Contato', t: 'select', op: () => [['', '—'], ...daCasa('pessoa').map((p) => [p.id, p.nome])] },
    { k: 'item', r: 'Item da casa', t: 'select', op: () => [['', '—'], ...daCasa('item').map((i) => [i.id, i.nome])] },
    { k: 'vespera', r: 'Avisar na véspera (ex.: lixo)', t: 'simnao' },
    { k: 'ativa', r: 'Ativa', t: 'simnao' },
    { k: 'nota', r: 'Nota', t: 'area' },
  ], v, (o) => {
    const prox = o.prox; delete o.prox;
    o.aviso = Number(o.aviso) || 0;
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
    const prox = proxima(r); if (!prox) continue;
    const rec = r.rec || {}; const n = rec.n || 1;
    const e = { uid: r.id, data: prox, titulo: r.nome, descricao: [r.insumos ? 'Comprar antes: ' + r.insumos : '', r.nota].filter(Boolean).join('\n'), antes: r.insumos && r.aviso ? r.aviso : 0, textoAntes: `Comprar ${r.insumos} (${r.nome})` };
    if (rec.tipo === 'semana') {
      if (r.vespera) { e.data = somaDias(prox, -1); e.hora = '1900'; e.titulo = 'Colocar o lixo: ' + r.nome; e.rrule = 'FREQ=WEEKLY;BYDAY=' + rec.dias.map((d) => BY[(d + 6) % 7]).join(','); }
      else e.rrule = 'FREQ=WEEKLY;BYDAY=' + rec.dias.map((d) => BY[d]).join(',');
    } else if (rec.tipo === 'dias') e.rrule = `FREQ=DAILY;INTERVAL=${n}`;
    else if (rec.tipo === 'semanas') e.rrule = `FREQ=WEEKLY;INTERVAL=${n}`;
    else if (rec.tipo === 'meses') e.rrule = `FREQ=MONTHLY;INTERVAL=${n}`;
    evs.push(e);
  }
  if (!evs.length) { toast('Nada para enviar (rotina pausada?)'); return; }
  compartilhaArquivo(lista.length === 1 ? `${semAcento(lista[0].nome).replace(/[^a-z0-9]+/g, '-')}.ics` : 'monitor-casa-agenda.ics', 'text/calendar', montaIcs(evs));
}

// ------------------------------------------------------------ AGENDA
let AG = { modo: 'lista', cat: '', mes: hojeIso().slice(0, 7), dia: hojeIso(), pausadas: false };
DESENHA.agenda = function () {
  const el = $('#t-agenda');
  const todas = rotinas();
  const cats = [...new Set(todas.map((x) => x.r.categoria).filter(Boolean))].sort((a, b) => CATEGORIAS.indexOf(a) - CATEGORIAS.indexOf(b));
  const filtra = (x) => (!AG.cat || x.r.categoria === AG.cat);
  let corpo = '';
  if (AG.modo === 'lista') {
    const ativas = todas.filter((x) => x.prox && filtra(x)).sort((a, b) => a.prox.localeCompare(b.prox));
    const grupos = [['Atrasadas', (n) => n < 0], ['Hoje', (n) => n === 0], ['Próximos 7 dias', (n) => n >= 1 && n <= 7], ['Este mês', (n) => n > 7 && n <= 31], ['Mais para frente', (n) => n > 31]];
    corpo = grupos.map(([t, f]) => { const g = ativas.filter((x) => f(diasAte(x.prox))); return g.length ? `<h2>${t}</h2><div class="cartao lista">${g.map((x) => linhaRotina(x, { feito: diasAte(x.prox) <= 0 })).join('')}</div>` : ''; }).join('');
    const sd = todas.filter((x) => semData(x.r) && filtra(x));
    if (sd.length) corpo = `<h2>Sem data <a class="mais" id="ag-datas">Definir datas ›</a></h2><div class="cartao lista">${sd.map((x) => linhaRotina(x)).join('')}</div>` + corpo;
    const paus = todas.filter((x) => !x.prox && !semData(x.r) && filtra(x));
    if (paus.length) corpo += `<h2>Pausadas ou concluídas</h2><div class="cartao lista">${paus.map((x) => linhaRotina(x)).join('')}</div>`;
    if (!todas.length) corpo = '<div class="vazio">Nenhuma rotina. Toque em + para criar.</div>';
  } else {
    const [a, m] = AG.mes.split('-').map(Number);
    const ini = `${AG.mes}-01`; const fimD = new Date(a, m, 0).getDate(); const fim = `${AG.mes}-${String(fimD).padStart(2, '0')}`;
    const porDia = {};
    todas.filter(filtra).forEach((x) => {
      if (x.prox && x.prox < hojeIso() && x.prox >= ini) (porDia[x.prox] = porDia[x.prox] || []).push({ ...x, atrasada: true });
      ocorrencias(x.r, ini, fim).forEach((d) => (porDia[d] = porDia[d] || []).push(x));
    });
    const pad = new Date(a, m - 1, 1).getDay();
    corpo = `<div class="cartao"><div class="cal-cab"><button id="m-ant" aria-label="Mês anterior">‹</button><b>${MESES[m - 1]} ${a}</b><button id="m-prox" aria-label="Próximo mês">›</button></div>
      <div class="cal">${SEM_CURTA.map((s) => `<div class="sem">${s}</div>`).join('')}
      ${Array.from({ length: pad }, () => '<button class="fora"></button>').join('')}
      ${Array.from({ length: fimD }, (_, i) => { const d = `${AG.mes}-${String(i + 1).padStart(2, '0')}`; const l = porDia[d] || [];
        return `<button data-dia="${d}" class="${d === hojeIso() ? 'hoje' : ''} ${d === AG.dia ? 'sel' : ''}">${i + 1}<span class="pts">${l.slice(0, 3).map((x) => `<i class="${x.atrasada ? 'v' : ''}"></i>`).join('')}</span></button>`; }).join('')}
      </div></div>
      <h2>${maiuscula(dataLonga(AG.dia))}</h2>
      <div class="cartao lista">${(porDia[AG.dia] || []).map((x) => linhaRotina(x, { feito: AG.dia <= hojeIso() })).join('') || '<div class="vazio">Nada neste dia</div>'}</div>`;
  }
  el.innerHTML = `<div class="titulo-linha"><h1>Agenda</h1><button class="mais-btn" id="ag-nova" aria-label="Nova rotina">+</button></div>
    <div class="segm"><button data-modo="lista" class="${AG.modo === 'lista' ? 'on' : ''}">Lista</button><button data-modo="mes" class="${AG.modo === 'mes' ? 'on' : ''}">Mês</button></div>
    <div class="chips"><button class="chip ${!AG.cat ? 'on' : ''}" data-cat="">Todas</button>${cats.map((c) => `<button class="chip ${AG.cat === c ? 'on' : ''}" data-cat="${esc(c)}">${esc(c)}</button>`).join('')}</div>
    ${corpo}
    <div class="botoes"><button class="botao largo" id="ag-cal">${IC.calendario} Mandar todas para o Calendário do iPhone</button></div>
    <p class="nota">O Calendário do iPhone é quem avisa com o app fechado (no dia e, quando há algo a comprar, alguns dias antes). Se mudar datas aqui, mande de novo a rotina que mudou.</p>`;
  $('#ag-nova').addEventListener('click', () => formRotina(null));
  $('#ag-datas', el)?.addEventListener('click', formDatas);
  $$('[data-modo]', el).forEach((b) => b.addEventListener('click', () => { AG.modo = b.dataset.modo; DESENHA.agenda(); }));
  $$('[data-cat]', el).forEach((b) => b.addEventListener('click', () => { AG.cat = b.dataset.cat; DESENHA.agenda(); }));
  $$('[data-dia]', el).forEach((b) => b.addEventListener('click', () => { AG.dia = b.dataset.dia; DESENHA.agenda(); }));
  $('#m-ant', el)?.addEventListener('click', () => { AG.mes = somaMeses(AG.mes + '-01', -1).slice(0, 7); AG.dia = AG.mes + '-01'; DESENHA.agenda(); });
  $('#m-prox', el)?.addEventListener('click', () => { AG.mes = somaMeses(AG.mes + '-01', 1).slice(0, 7); AG.dia = AG.mes + '-01'; DESENHA.agenda(); });
  $('#ag-cal').addEventListener('click', () => exportaCalendario(todas.filter((x) => x.prox).map((x) => x.r)));
};

// ------------------------------------------------------------ LISTAS
let ABA_LISTA = 'compras';
function linhaLista(x) {
  const meta = [x.qtd, x.lista === 'falta' && x.prioridade ? 'prioridade ' + x.prioridade : '', x.valor ? reais(x.valor) : '', x.prazo ? 'até ' + dataCurta(x.prazo) : '', x.responsavel, nomeComodo(x.comodo), x.nota].filter(Boolean).join(' · ');
  return `<div class="item ${x.feito ? 'feito' : ''}"><button class="marcar ${x.feito ? 'on' : ''}" data-marca="${x.id}" aria-label="Marcar"></button>
    <button class="corpo toca" data-li="${x.id}" style="text-align:left"><div class="t">${esc(x.texto)}</div><div class="meta">${bolinha(x.criadoPor)}${esc(meta)}</div></button>${(x.fotos || [])[0] ? `<img class="mini" data-li-foto="${x.id}" data-mini="${esc(x.fotos[0].c)}" alt="">` : x.imagem ? `<img class="mini" src="${esc(x.imagem)}" alt="" loading="lazy" onerror="this.remove()">` : ''}</div>`;
}
function ligaLinhasLista(el) {
  $$('[data-marca]', el).forEach((b) => b.addEventListener('click', () => { const x = pega(b.dataset.marca); x.feito = !x.feito; if (x.feito) x.feitoEm = hojeIso(); salva(x); }));
  $$('[data-li]', el).forEach((b) => b.addEventListener('click', () => formItemLista(pega(b.dataset.li))));
  $$('[data-li-foto]', el).forEach((img) => { miniatura(img.dataset.mini).then((u) => { if (u) img.src = u; }); img.addEventListener('click', () => abreArquivo(pega(img.dataset.liFoto).fotos[0])); });
}
function formItemLista(x) {
  const extra = {
    falta: [{ k: 'prioridade', r: 'Prioridade', t: 'select', op: ['', 'alta', 'média', 'baixa'] }, { k: 'valor', r: 'Valor estimado', t: 'dinheiro' }, { k: 'link', r: 'Link do produto', t: 'texto', inteiro: true }],
    afazeres: [{ k: 'prazo', r: 'Prazo', t: 'data' }, { k: 'responsavel', r: 'Quem faz', t: 'select', op: () => ['', ...opQuem()] }],
    casa: [{ k: 'valor', r: 'Valor estimado', t: 'dinheiro' }],
  }[x.lista] || [];
  formulario('Editar', [
    { k: 'texto', r: 'O quê', t: 'texto', obrig: true, inteiro: true },
    { k: 'fotos', r: 'Foto do item', t: 'fotos', dica: 'Toque no ícone da câmera: tirar foto ou escolher do álbum' },
    { k: 'qtd', r: 'Quantidade', t: 'texto' },
    { k: 'lista', r: 'Lista', t: 'select', op: LISTAS },
    ...extra,
    { k: 'comodo', r: 'Cômodo', t: 'select', op: opComodos },
    { k: 'nota', r: 'Nota', t: 'area' },
  ], x, (v) => { Object.assign(x, v); salva(x); }, { meta: `Adicionado por ${esc(x.criadoPor || '—')}`, aoApagar: () => apaga(x) });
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
// ------------------------------------------------------------ PRODUTOS (catálogo pronto + os da casa: marca, sabores/modelos, foto)
const IC_PRODUTOS = '<svg viewBox="0 0 24 24"><path d="M4.5 8.5h15l-1.4 11.2a1.5 1.5 0 0 1-1.5 1.3H7.4a1.5 1.5 0 0 1-1.5-1.3L4.5 8.5z"/><path d="M8.5 11V7a3.5 3.5 0 0 1 7 0v4"/></svg>';
const opcoesDe = (p) => String(p.opcoes || '').split(',').map((s) => s.trim()).filter(Boolean);
const nomeProduto = (p, op) => [p.nome, p.marca, op].filter(Boolean).join(' ');
const produtos = () => daCasa('produto').sort((a, b) => nomeProduto(a).localeCompare(nomeProduto(b)));
const CATS_PROD = ['Limpeza', 'Higiene e beleza', 'Mercearia', 'Bebidas', 'Laticínios e frios', 'Doces e lanches', 'Padaria e cereais', 'Piscina', 'Casa e jardim', 'Pet', 'Farmácia e outros'];
const HOST_IMG = { f: 'images.openfoodfacts.org', p: 'images.openproductsfacts.org', b: 'images.openbeautyfacts.org' };
const urlImg = (i) => i ? `https://${HOST_IMG[i[0]]}/images/products/${i.slice(1)}` : '';
let CATALOGO = null;
async function catalogo() { // ~milhares de produtos brasileiros com foto (Open Food Facts) + produtos de casa
  if (CATALOGO) return CATALOGO;
  try {
    const lista = await (await fetch('catalogo/produtos.json?v=1')).json();
    CATALOGO = lista.map((x) => ({ nome: x.n, marca: x.m, opcoes: x.o || '', tam: x.q || '', cat: x.c, imagem: urlImg(x.i), busca: comSinonimos(semAcento(`${x.n} ${x.m} ${x.o || ''}`)) }));
  } catch { CATALOGO = []; }
  return CATALOGO;
}
// sinônimos: quem procura um acha o outro
const SINONIMOS = [['detergente', 'lava-loucas', 'lava loucas'], ['sabao liquido', 'lava-roupas', 'lava roupas'], ['papel higienico', 'papel hig'], ['refrigerante', 'refri'], ['agua sanitaria', 'alvejante', 'cloro'], ['creme dental', 'pasta de dente'], ['amaciante', 'amaciante de roupas']];
const comSinonimos = (s) => s + SINONIMOS.filter((g) => g.some((w) => s.includes(w))).map((g) => ' ' + g.join(' ')).join('');
const buscaDe = (p) => p.busca || comSinonimos(semAcento(`${nomeProduto(p)} ${p.opcoes || ''}`)); // não grava nada nos registros da casa
function bate(q, p) { return q.split(/\s+/).every((w) => buscaDe(p).includes(w)); }
function imgProduto(p, cls = 'mini prod') {
  if ((p.fotos || [])[0]) return `<img class="${cls}" data-mini="${esc(p.fotos[0].c)}" alt="">`;
  if (p.imagem) return `<img class="${cls}" src="${esc(p.imagem)}" alt="" loading="lazy" onerror="this.replaceWith(Object.assign(document.createElement('span'),{className:'${cls} vazia',innerHTML:IC_PRODUTOS}))">`;
  return `<span class="${cls} vazia">${IC_PRODUTOS}</span>`;
}
function linhaProduto(p, k) {
  const ops = opcoesDe(p);
  const sub = [ops.length ? ops.join(', ') : '', p.tam].filter(Boolean).join(' · ');
  return `<div class="item"><button class="corpo toca" data-pk="${k}" style="text-align:left;display:flex;align-items:center;gap:12px">${imgProduto(p)}
    <span><div class="t">${esc([p.nome, p.marca].filter(Boolean).join(' · '))}</div>${sub ? `<div class="meta">${esc(sub)}</div>` : ''}</span></button>
    ${p.id ? `<button class="botao peq" data-ed-prod="${p.id}">Editar</button>` : ''}</div>`;
}
function ligaMinis(box) { $$('img[data-mini]', box).forEach((img) => miniatura(img.dataset.mini).then((u) => { if (u) img.src = u; })); }
let CAT_PROD = '';
// folha dos produtos: categorias, busca no catálogo e na internet; tocar = escolher sabor e mandar para a lista
async function abreProdutos(lista, busca = '') {
  const cat = await catalogo();
  const meus = produtos();
  if (!CAT_PROD) CAT_PROD = meus.length ? 'meus' : 'Limpeza';
  const cats = CATS_PROD.filter((c) => cat.some((x) => x.cat === c));
  const corpo = abreFolha('Produtos', '', `<div class="form" style="margin-bottom:6px"><div class="f inteiro"><input type="search" id="pr-busca" placeholder="Procurar (ex.: detergente ypê)" value="${esc(busca)}"></div></div>
    <div class="chips" id="pr-cats">${meus.length ? `<button class="chip" data-cat="meus">Da casa (${meus.length})</button>` : ''}${cats.map((c) => `<button class="chip" data-cat="${esc(c)}">${esc(c)}</button>`).join('')}</div>
    <div id="pr-res"></div>
    <div class="botoes"><button class="botao largo" id="pr-novo">+ Cadastrar outro</button></div>
    <p class="nota" style="text-align:center">Fotos: Open Food Facts (CC BY-SA)</p>`);
  const res = $('#pr-res', corpo); const inp = $('#pr-busca', corpo);
  let mostrados = []; let tempo; let pedido = 0;
  const desenha = () => {
    const q = semAcento(inp.value.trim());
    $$('[data-cat]', corpo).forEach((b) => b.classList.toggle('on', !q && b.dataset.cat === CAT_PROD));
    $('#pr-cats', corpo).style.display = q ? 'none' : '';
    let ps;
    if (q) ps = [...produtos().filter((p) => bate(q, p)), ...cat.filter((p) => bate(q, p))];
    else ps = CAT_PROD === 'meus' ? produtos() : cat.filter((p) => p.cat === CAT_PROD);
    mostrados = ps.slice(0, 80);
    res.innerHTML = `<div class="cartao lista">${mostrados.map(linhaProduto).join('') || '<div class="vazio">Nada no catálogo</div>'}</div>
      ${ps.length > 80 ? `<p class="nota" style="text-align:center">Mostrando 80 de ${ps.length}. Digite para achar mais rápido.</p>` : ''}
      ${q.length >= 3 ? '<h2>Na internet</h2><div class="cartao lista" id="pr-web"><div class="vazio">Procurando…</div></div>' : ''}`;
    liga(res);
    clearTimeout(tempo);
    if (q.length >= 3) tempo = setTimeout(() => buscaWeb(inp.value.trim()), 600);
  };
  const liga = (box) => {
    ligaMinis(box);
    $$('[data-pk]', box).forEach((b) => b.addEventListener('click', () => escolheProduto(mostrados[Number(b.dataset.pk)], lista)));
    $$('[data-ed-prod]', box).forEach((b) => b.addEventListener('click', () => formProduto(pega(b.dataset.edProd), lista)));
  };
  async function buscaWeb(q) {
    const meu = ++pedido;
    try {
      const u = `https://search.openfoodfacts.org/search?q=${encodeURIComponent(q)}&page_size=24&langs=pt&fields=code,product_name,product_name_pt,brands,quantity,image_front_small_url`;
      const d = await (await fetch(u)).json(); if (meu !== pedido) return;
      const cod = (u) => (String(u).match(/products\/([\d/]+)\//) || [])[1] || u; // mesmo produto = mesmo código de barras
      const ja = new Set([...mostrados, ...cat].map((p) => p.imagem && cod(p.imagem)).filter(Boolean));
      const web = (d.hits || []).filter((h) => h.image_front_small_url && !ja.has(cod(h.image_front_small_url)) && (h.product_name_pt || h.product_name))
        .map((h) => ({ nome: h.product_name_pt || h.product_name, marca: ((h.brands || [''])[0] || '').split(':').pop(), tam: h.quantity || '', imagem: h.image_front_small_url }));
      const box = $('#pr-web', corpo); if (!box) return;
      const base = mostrados.length; mostrados = [...mostrados, ...web];
      box.innerHTML = web.map((p, j) => linhaProduto(p, base + j)).join('') || '<div class="vazio">Nada encontrado</div>';
      liga(box);
    } catch { const box = $('#pr-web', corpo); if (box) box.innerHTML = '<div class="vazio">Sem internet</div>'; }
  }
  $$('[data-cat]', corpo).forEach((b) => b.addEventListener('click', () => { CAT_PROD = b.dataset.cat; desenha(); res.scrollIntoView({ block: 'nearest' }); }));
  inp.addEventListener('input', desenha);
  $('#pr-novo', corpo).addEventListener('click', () => formProduto(null, lista, inp.value.trim()));
  desenha();
}
// produto do catálogo usado uma vez vira "da casa" (aparece primeiro e dá para editar sabores e foto)
function guardaProduto(p) {
  if (p.id) return p;
  const ja = produtos().find((x) => x.nome === p.nome && (x.marca || '') === (p.marca || '') && (x.imagem || '') === (p.imagem || ''));
  return ja || novo('produto', { nome: p.nome, marca: p.marca || '', opcoes: p.opcoes || '', tam: p.tam || '', imagem: p.imagem || '', cat: p.cat || '' });
}
function escolheProduto(p, lista) {
  const ops = opcoesDe(p);
  const adiciona = (escolhidas, qtd) => {
    const g = guardaProduto(p);
    (escolhidas.length ? escolhidas : ['']).forEach((op) => novo('lista', { lista, texto: nomeProduto(g, op), qtd, produto: g.id, opcao: op, fotos: (g.fotos || []).slice(0, 1), imagem: g.imagem || '', feito: false }));
    mudou(); toast(escolhidas.length > 1 ? `${escolhidas.length} itens na lista` : 'Na lista');
  };
  const corpo = abreFolha(nomeProduto(p), p.tam ? esc(p.tam) : '', `<div class="foto-prod-box">${imgProduto(p, 'foto-prod')}</div>
    ${ops.length ? `<div class="rotulo" style="color:var(--cinza-med);margin:4px 0 8px">Qual?</div>
    <div class="chips" style="flex-wrap:wrap">${ops.map((o) => `<button class="chip" data-op="${esc(o)}">${esc(o)}</button>`).join('')}</div>` : ''}
    <div class="form" style="margin-top:6px"><div class="f inteiro"><label>Quantidade</label><input id="pr-qtd" placeholder="Ex.: 2" inputmode="text"></div></div>
    <div class="botoes"><button class="botao principal largo" id="pr-add"${ops.length ? ' disabled' : ''}>Adicionar à lista</button></div>`, { aoFechar: () => desenhaTela() });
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
    { k: 'tam', r: 'Tamanho', t: 'texto', ph: 'Ex.: 500 ml' },
    { k: 'fotos', r: 'Foto', t: 'fotos' },
    { k: 'nota', r: 'Nota', t: 'area', ph: 'Ex.: onde comprar' },
  ], p || { nome: nomeInicial }, (v) => {
    if (p) { Object.assign(p, v); salva(p); } else novo('produto', v);
    mudou(); setTimeout(() => abreProdutos(lista), 350);
  }, p ? { aoApagar: () => apaga(p) } : {});
}
// sugestões enquanto digita na lista (da casa primeiro, depois o catálogo)
function sugereProdutos(el, lista) {
  const inp = $('#add-texto', el); const box = $('#pr-sug', el); if (!inp || !box) return;
  inp.addEventListener('input', async () => {
    const q = semAcento(inp.value.trim());
    const cat = q.length >= 2 ? await catalogo() : [];
    const ps = q.length >= 2 ? [...produtos().filter((p) => bate(q, p)), ...cat.filter((p) => bate(q, p))].slice(0, 8) : [];
    box.innerHTML = ps.map((p, j) => `<button type="button" class="chip" data-sug="${j}">${esc(nomeProduto(p))}</button>`).join('');
    $$('[data-sug]', box).forEach((b) => b.addEventListener('click', () => { inp.value = ''; box.innerHTML = ''; escolheProduto(ps[Number(b.dataset.sug)], lista); }));
  });
}
DESENHA.listas = function () {
  const el = $('#t-listas');
  const itens = daCasa('lista');
  const da = (l) => itens.filter((x) => x.lista === l);
  const abertos = da(ABA_LISTA).filter((x) => !x.feito).sort((a, b) => (a.criado || 0) - (b.criado || 0));
  const feitos = da(ABA_LISTA).filter((x) => x.feito).sort((a, b) => (b.at || 0) - (a.at || 0));
  const ph = { compras: 'Adicionar às compras', casa: 'Ex.: lâmpada, filtro, produto de limpeza', falta: 'Ex.: cadeira da varanda', afazeres: 'Ex.: chamar o eletricista' }[ABA_LISTA];
  el.innerHTML = `<h1>Listas</h1>
    <div class="segm">${LISTAS.map(([k, t]) => { const n = da(k).filter((x) => !x.feito).length; return `<button data-lista="${k}" class="${ABA_LISTA === k ? 'on' : ''}">${t}${n ? ` (${n})` : ''}</button>`; }).join('')}</div>
    <form class="add-rapido" id="add-lista"><input id="add-texto" placeholder="${esc(ph)}" enterkeyhint="done" autocomplete="off">${ABA_LISTA !== 'afazeres' ? `<button type="button" class="prod-btn" id="abre-prod" aria-label="Produtos">${IC_PRODUTOS}</button>` : ''}<button>+</button></form>
    <div class="chips" id="pr-sug" style="margin-top:-6px"></div>
    <div class="cartao lista">${abertos.map(linhaLista).join('') || '<div class="vazio">Lista vazia</div>'}</div>
    ${feitos.length ? `<h2>${ABA_LISTA === 'afazeres' ? 'Feitos' : 'Comprados'} (${feitos.length}) <a class="mais" id="limpa-feitos">Limpar</a></h2><div class="cartao lista">${feitos.slice(0, 30).map(linhaLista).join('')}</div>` : ''}
    ${ABA_LISTA === 'compras' && abertos.length ? `<div class="botoes"><button class="botao largo" id="envia-lista">${IC.enviar} Mandar a lista (WhatsApp)</button></div>` : ''}`;
  $$('[data-lista]', el).forEach((b) => b.addEventListener('click', () => { ABA_LISTA = b.dataset.lista; DESENHA.listas(); }));
  $('#add-lista').addEventListener('submit', (e) => {
    e.preventDefault(); const inp = $('#add-texto'); const t = inp.value.trim(); if (!t) return;
    // "2 pacotes de arroz" → quantidade separada não é obrigatória: fica no texto
    novo('lista', { lista: ABA_LISTA, texto: t, feito: false });
    inp.value = ''; DESENHA.listas(); $('#add-texto').focus();
  });
  $('#abre-prod', el)?.addEventListener('click', () => abreProdutos(ABA_LISTA));
  sugereProdutos(el, ABA_LISTA);
  $('#limpa-feitos', el)?.addEventListener('click', () => { if (confirm('Tirar da lista os itens marcados? (nos dois celulares)')) { feitos.forEach((x) => { x.apagado = true; salva(x, true); }); mudou(); } });
  $('#envia-lista', el)?.addEventListener('click', () => compartilhaTexto(`Compras (${casaAtual().nome}):\n` + abertos.map((x) => `• ${x.texto}${x.qtd ? ' (' + x.qtd + ')' : ''}`).join('\n'), 'Compras'));
  ligaLinhasLista(el);
};

// ------------------------------------------------------------ PESSOAS (funcionários e contatos com Pix)
let ABA_PESSOA = 'funcionario';
DESENHA.pessoas = function () {
  const el = $('#t-pessoas');
  const ps = daCasa('pessoa').filter((p) => (p.papel || 'contato') === ABA_PESSOA).sort((a, b) => a.nome.localeCompare(b.nome));
  const dow = new Date().getDay();
  let semana = '';
  if (ABA_PESSOA === 'funcionario' && ps.length) {
    semana = `<div class="cartao" style="margin-bottom:12px"><div class="rotulo" style="color:var(--cinza-med)">Quem vem na semana</div>
      <div class="cal" style="margin-top:8px">${SEM_CURTA.map((s, i) => `<div style="text-align:center"><div class="sem" style="${i === dow ? 'color:var(--cor)' : ''}">${SEM_3[i]}</div>${ps.filter((p) => (p.dias || []).includes(i)).map((p) => `<div style="margin-top:4px">${bolinha(p.nome)}</div>`).join('')}</div>`).join('')}</div></div>`;
  }
  el.innerHTML = `<div class="titulo-linha"><h1>Pessoas</h1><button class="mais-btn" id="p-nova" aria-label="Adicionar">+</button></div>
    <div class="segm"><button data-pp="funcionario" class="${ABA_PESSOA === 'funcionario' ? 'on' : ''}">Funcionários</button><button data-pp="contato" class="${ABA_PESSOA === 'contato' ? 'on' : ''}">Contatos e Pix</button></div>
    ${semana}
    <div class="cartao lista">${ps.map((p) => `<div class="item"><button class="corpo toca" data-pessoa="${p.id}" style="text-align:left"><div class="t">${bolinha(p.nome)}${esc(p.nome)}</div>
      <div class="meta">${esc([p.funcao, p.papel === 'funcionario' && (p.dias || []).length ? p.dias.slice().sort().map((d) => SEM_3[d]).join(', ') : '', p.telefone].filter(Boolean).join(' · '))}</div></button>
      ${p.pix ? `<button class="botao peq" data-pix="${esc(p.pix)}">${IC.copiar} Pix</button>` : ''}</div>`).join('') || `<div class="vazio">${ABA_PESSOA === 'funcionario' ? 'Cadastre os funcionários da casa' : 'Gás, piscineiro, jardineiro, dedetizadora, técnico do ar…'}</div>`}</div>`;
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
    { k: 'dias', r: 'Dias que vem', t: 'semana' },
    { k: 'entrada', r: 'Entrada', t: 'hora' },
    { k: 'saida', r: 'Saída', t: 'hora' },
    { k: 'valor', r: 'Valor (diária / mês / serviço)', t: 'dinheiro' },
    { k: 'cpf', r: 'CPF', t: 'cpf' },
    { k: 'endereco', r: 'Endereço', t: 'texto', inteiro: true },
    { k: 'nota', r: 'Observações', t: 'area' },
  ], valoresPessoa(p), (v) => {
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
  const corpo = abreFolha(p.nome, esc(p.funcao || (p.papel === 'funcionario' ? 'Funcionário' : 'Contato')), `
    <div class="campos">
      ${campo('Telefone', esc(p.telefone))}${campo('Pix', p.pix ? `<span class="segredo">${esc(p.pix)}</span>` : '')}
      ${p.papel === 'funcionario' ? campo('Dias', esc((p.dias || []).slice().sort().map((d) => SEM_3[d]).join(', '))) : ''}
      ${campo('Horário', esc(textoHorario(p)))}${campo('Valor', p.valor ? reais(p.valor) : '')}${campo('CPF', esc(formataCPF(p.cpf)))}
      ${campo('Endereço', esc(p.endereco), true)}${campo('Observações', esc(p.nota), true)}
      ${rots.length ? campo('Rotinas', esc(rots.map((r) => r.nome).join(', ')), true) : ''}
    </div>
    <div class="botoes">
      ${p.pix ? `<button class="botao principal" data-pix="${esc(p.pix)}">${IC.copiar} Copiar Pix</button>` : ''}
      ${p.telefone ? `<a class="botao" href="${telLink(p.telefone)}">${IC.telefone} Ligar</a><a class="botao" href="${zapLink(p.telefone)}" target="_blank" rel="noopener">${IC.zap} WhatsApp</a>` : ''}
      <button class="botao" id="p-pagar">${IC.dinheiro} Registrar pagamento</button>
      <button class="botao" id="p-editar">Editar</button>
    </div>
    <h2>Pagamentos</h2>
    <div class="cartao lista">${pags.map((g) => `<div class="item"><div class="corpo"><div class="t">${esc(g.descricao)}</div><div class="meta">${dataBR(g.data)}${g.pagoPor ? ' · pago por ' + esc(g.pagoPor) : ''}</div></div><span class="valor">${reais(g.valor)}</span></div>`).join('') || '<div class="vazio">Nenhum pagamento registrado</div>'}</div>`);
  $('#p-editar', corpo).addEventListener('click', () => formPessoa(p));
  $('#p-pagar', corpo).addEventListener('click', () => formulario('Pagamento', [
    { k: 'data', r: 'Data', t: 'data' }, { k: 'valor', r: 'Valor', t: 'dinheiro', obrig: true },
    { k: 'descricao', r: 'Referente a', t: 'texto', inteiro: true }, { k: 'pagoPor', r: 'Pago por', t: 'select', op: membros },
    { k: 'comprovante', r: 'Comprovante', t: 'fotos' },
  ], { data: hojeIso(), valor: p.valor || '', descricao: `${p.nome}${p.funcao ? ' (' + p.funcao + ')' : ''}`, pagoPor: CFG.nome }, (v) => {
    novo('gasto', { ...v, categoria: p.papel === 'funcionario' ? 'Funcionários' : (/g[aá]s/i.test(p.funcao || '') ? 'Gás' : 'Outros'), pessoa: p.id }); mudou(); toast('Pagamento registrado');
  }, { meta: esc(p.nome) }));
}
