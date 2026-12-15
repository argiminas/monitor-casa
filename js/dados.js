/* monitor-casa — dados e sincronização.
   Tudo fica num arquivo só (dados.json) num repositório PRIVADO do GitHub. Cada celular guarda uma cópia
   e manda só o que mudou: cada registro tem a hora da última edição ("at") e, se os dois mexerem ao mesmo
   tempo, fica a edição mais nova de cada registro (nada do outro se perde). Fotos e manuais vão para arquivos/. */
'use strict';

// ------------------------------------------------------------ configuração deste aparelho
let CFG = lerJSON('config', null); // { nome, repo: 'dono/nome', chave, modo: 'github' | 'local' }
if (TESTE && !CFG) CFG = { nome: maiuscula(TESTE), modo: 'teste' };
const sincroniza_ligada = () => CFG && (CFG.modo === 'teste' || (CFG.modo === 'github' && CFG.repo && CFG.chave));

// ------------------------------------------------------------ base64 (UTF-8)
function paraB64(texto) {
  const bytes = new TextEncoder().encode(texto); let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return btoa(s);
}
function deB64(b64) { const bin = atob(String(b64).replace(/\s/g, '')); const u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return new TextDecoder().decode(u); }
function blobParaB64(blob) { return new Promise((ok, erro) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(',')[1] || ''); r.onerror = erro; r.readAsDataURL(blob); }); }

// ------------------------------------------------------------ "remoto": GitHub de verdade ou de teste
const GH = 'https://api.github.com/repos/';
const Remoto = {
  cab(extra = {}) { return { Authorization: 'Bearer ' + CFG.chave, 'X-GitHub-Api-Version': '2022-11-28', ...extra }; },
  erroHttp(r) { const e = new Error('HTTP ' + r.status); e.status = r.status; if (r.status === 401 || r.status === 403) e.chave = true; if (r.status === 409 || r.status === 422) e.conflito = true; return e; },

  async ler(etag) {
    if (CFG.modo === 'teste') return Teste.ler(etag);
    const r = await fetch(GH + CFG.repo + '/contents/dados.json', { cache: 'no-store', headers: this.cab({ Accept: 'application/vnd.github+json', ...(etag ? { 'If-None-Match': etag } : {}) }) });
    if (r.status === 304) return { igual: true };
    if (r.status === 404) return { vazio: true };
    if (!r.ok) throw this.erroHttp(r);
    const j = await r.json();
    let texto;
    if (j.content && j.encoding === 'base64') texto = deB64(j.content);
    else { // acima de 1 MB a API não manda o conteúdo junto: busca pelo "blob"
      const b = await fetch(GH + CFG.repo + '/git/blobs/' + j.sha, { cache: 'no-store', headers: this.cab({ Accept: 'application/vnd.github+json' }) });
      if (!b.ok) throw this.erroHttp(b);
      texto = deB64((await b.json()).content);
    }
    return { dados: JSON.parse(texto), sha: j.sha, etag: r.headers.get('ETag') };
  },
  async gravar(dados, sha) {
    if (CFG.modo === 'teste') return Teste.gravar(dados, sha);
    const corpo = { message: `monitor-casa: ${CFG.nome || 'celular'}`, content: paraB64(JSON.stringify(dados)) };
    if (sha) corpo.sha = sha;
    const r = await fetch(GH + CFG.repo + '/contents/dados.json', { method: 'PUT', headers: this.cab({ 'Content-Type': 'application/json' }), body: JSON.stringify(corpo) });
    if (!r.ok) throw this.erroHttp(r);
    return (await r.json()).content.sha;
  },
  async lerArquivo(caminho) {
    if (!sincroniza_ligada()) return null;
    if (CFG.modo === 'teste') return Teste.lerArquivo(caminho);
    const r = await fetch(GH + CFG.repo + '/contents/' + caminho, { headers: this.cab({ Accept: 'application/vnd.github.raw' }) });
    if (r.status === 404) return null;
    if (!r.ok) throw this.erroHttp(r);
    return await r.blob();
  },
  async gravarArquivo(caminho, blob) {
    if (CFG.modo === 'teste') return Teste.gravarArquivo(caminho, blob);
    const r = await fetch(GH + CFG.repo + '/contents/' + caminho, { method: 'PUT', headers: this.cab({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ message: `monitor-casa: arquivo (${CFG.nome || 'celular'})`, content: await blobParaB64(blob) }) });
    if (r.status === 422) return; // já existe
    if (!r.ok) throw this.erroHttp(r);
  },
};
// GitHub de mentira para testar no PC com duas abas (?teste=caio e ?teste=camila)
const Teste = {
  espera: () => new Promise((ok) => setTimeout(ok, 250)),
  async ler(etag) {
    await this.espera();
    const t = localStorage.getItem('mc-teste-remoto'); if (!t) return { vazio: true };
    const j = JSON.parse(t); if (etag && etag === j.sha) return { igual: true };
    return { dados: j.dados, sha: j.sha, etag: j.sha };
  },
  async gravar(dados, sha) {
    await this.espera();
    const t = localStorage.getItem('mc-teste-remoto'); const atual = t ? JSON.parse(t).sha : null;
    if ((atual || null) !== (sha || null)) { const e = new Error('conflito'); e.conflito = true; throw e; }
    const novo = 's' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
    localStorage.setItem('mc-teste-remoto', JSON.stringify({ sha: novo, dados })); return novo;
  },
  async lerArquivo(c) { const k = await caches.open('mc-teste-remoto-arq'); const r = await k.match(urlArq(c)); return r ? r.blob() : null; },
  async gravarArquivo(c, blob) { await this.espera(); const k = await caches.open('mc-teste-remoto-arq'); await k.put(urlArq(c), new Response(blob)); },
};

// ------------------------------------------------------------ banco local
let DB = lerJSON('db', { regs: {} });
let PEND = lerJSON('pend', {});        // ids mudados aqui e ainda não enviados
let META = lerJSON('meta', {});        // { sha, etag, ultima }
let FILA = lerJSON('fila', []);        // arquivos (fotos/manuais) ainda não enviados
const salvaLocal = () => { gravarJSON('db', DB); gravarJSON('pend', PEND); gravarJSON('meta', META); gravarJSON('fila', FILA); };

const todos = () => Object.values(DB.regs).filter((r) => !r.apagado);
const pega = (id) => (id && DB.regs[id] && !DB.regs[id].apagado ? DB.regs[id] : null);
let CASA = lerPref('casa');
function casas() { return todos().filter((r) => r.tipo === 'casa').sort((a, b) => (a.ordem ?? 0) - (b.ordem ?? 0) || a.criado - b.criado); }
function casaAtual() { let c = pega(CASA); if (!c) { c = casas()[0] || null; CASA = c ? c.id : ''; } return c; }
const daCasa = (tipo) => { const c = casaAtual(); return c ? todos().filter((r) => r.tipo === tipo && r.casa === c.id) : []; };

function novo(tipo, campos = {}) {
  const r = { id: novoId(tipo.slice(0, 2)), tipo, casa: tipo === 'casa' ? undefined : (campos.casa || CASA), criado: Date.now(), criadoPor: CFG?.nome || '', ...campos };
  return salva(r, true);
}
let mudou = () => {}; // telas.js troca por "desenha tudo"
function salva(r, silencioso) {
  r.at = Date.now(); r.por = CFG?.nome || '';
  DB.regs[r.id] = r; PEND[r.id] = 1;
  salvaLocal(); agendaSync();
  if (!silencioso) mudou();
  return r;
}
function apaga(r) { r.apagado = true; salva(r); }

// ------------------------------------------------------------ sincronização
let SYNC = { estado: 'parado', erro: '', girando: false, deNovo: false };
let mostraSync = () => {};
let timerSync = null;
function agendaSync(ms = 900) { clearTimeout(timerSync); if (sincroniza_ligada()) timerSync = setTimeout(sincroniza, ms); }
function filaEnvio(caminho) { if (!FILA.includes(caminho)) FILA.push(caminho); salvaLocal(); agendaSync(); }

function mescla(remoto) {
  let trouxe = 0;
  for (const [id, r] of Object.entries((remoto && remoto.regs) || {})) {
    const l = DB.regs[id];
    if (!l || (r.at || 0) > (l.at || 0)) { DB.regs[id] = r; delete PEND[id]; trouxe++; }
  }
  return trouxe;
}
async function enviaArquivos() {
  for (const c of [...FILA]) {
    const b = await arqLocal(c);
    if (b) await Remoto.gravarArquivo(c, b);
    FILA = FILA.filter((x) => x !== c); salvaLocal();
  }
}
async function sincroniza(forcar) {
  if (!sincroniza_ligada()) { SYNC.estado = 'local'; mostraSync(); return; }
  if (SYNC.girando) { SYNC.deNovo = true; return; }
  SYNC.girando = true; mostraSync();
  let trouxe = 0;
  try {
    if (FILA.length) await enviaArquivos();
    for (let tentativa = 0; tentativa < 5; tentativa++) {
      const temPend = Object.keys(PEND).length > 0;
      const r = await Remoto.ler(temPend || forcar ? null : META.etag);
      if (r.igual) break;
      if (!r.vazio) { trouxe += mescla(r.dados); META.etag = r.etag; }
      if (!Object.keys(PEND).length) { META.sha = r.sha || null; break; }
      try {
        // limpa registros apagados há mais de 6 meses (ninguém mais precisa deles)
        const limite = Date.now() - 180 * 864e5;
        for (const [id, x] of Object.entries(DB.regs)) if (x.apagado && (x.at || 0) < limite) delete DB.regs[id];
        const sha = await Remoto.gravar({ versao: 1, app: VERSAO_APP, gravado: Date.now(), por: CFG.nome || '', regs: DB.regs }, r.vazio ? null : r.sha);
        PEND = {}; META.sha = sha; META.etag = null; break;
      } catch (e) { if (!e.conflito) throw e; /* o outro celular gravou antes: lê de novo e junta */ }
    }
    META.ultima = Date.now(); SYNC.estado = 'ok'; SYNC.erro = '';
  } catch (e) {
    SYNC.estado = 'alerta';
    SYNC.erro = e.chave ? 'A chave do GitHub não funcionou (Mais › Ajustes).' : (navigator.onLine === false ? 'Sem internet: as mudanças ficam guardadas e vão depois.' : 'Não deu para sincronizar agora: tenta de novo sozinho.');
  } finally {
    salvaLocal(); SYNC.girando = false;
    if (trouxe) mudou(); mostraSync();
    if (SYNC.deNovo) { SYNC.deNovo = false; sincroniza(); }
  }
}
setInterval(() => { if (document.visibilityState === 'visible') sincroniza(); }, 15e3);
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') sincroniza(); });
addEventListener('online', () => sincroniza());
// no teste, a outra aba avisa na hora quando grava
if (TESTE) addEventListener('storage', (e) => { if (e.key === 'mc-teste-remoto') sincroniza(); });

// ------------------------------------------------------------ rotinas: quando é a próxima vez
function passoRotina(r, d) {
  const rec = r.rec || {}; const n = rec.n || 1;
  if (rec.tipo === 'dias') return somaDias(d, n);
  if (rec.tipo === 'semanas') return somaDias(d, 7 * n);
  if (rec.tipo === 'meses') return somaMeses(d, n, rec.fixa && r.inicio ? dataObj(r.inicio).getDate() : undefined);
  return null;
}
function proxima(r) {
  if (r.ativa === false) return null;
  const rec = r.rec || {}; const hoje = hojeIso();
  if (rec.tipo === 'semana') {
    if (!(rec.dias || []).length) return null;
    let d = r.ultima && r.ultima >= hoje ? somaDias(hoje, 1) : hoje;
    for (let i = 0; i < 8; i++, d = somaDias(d, 1)) if (rec.dias.includes(dataObj(d).getDay())) return d;
    return null;
  }
  if (rec.tipo === 'unica') return r.ultima ? null : (r.inicio || null);
  if (!r.ultima) return r.inicio || null; // sem data ainda: o app pede para definir
  if (!rec.fixa) return passoRotina(r, r.ultima);
  let d = r.inicio || r.ultima; let g = 0;
  while (d <= r.ultima && g++ < 3000) d = passoRotina(r, d);
  return d;
}
function ocorrencias(r, de, ate) {
  const out = []; let p = proxima(r); let g = 0;
  while (p && p <= ate && g++ < 5000) {
    if (p >= de) out.push(p);
    if ((r.rec || {}).tipo === 'semana') { let d = somaDias(p, 1); for (let i = 0; i < 8 && !r.rec.dias.includes(dataObj(d).getDay()); i++) d = somaDias(d, 1); p = d; }
    else if ((r.rec || {}).tipo === 'unica') break;
    else p = passoRotina(r, p);
  }
  return out;
}
const rotinas = () => daCasa('rotina').map((r) => ({ r, prox: proxima(r) }));
// funcionários: dias de trabalho pela periodicidade (registros antigos: só os dias da semana)
const recPessoa = (p) => p.rec || { tipo: 'semana', dias: p.dias || [] };
function visitas(p, de, ate) {
  if (p.papel !== 'funcionario') return [];
  const rec = recPessoa(p); if (!rec.tipo || rec.tipo === 'unica') return [];
  if (rec.tipo === 'semana') { const out = []; for (let d = de, g = 0; d <= ate && g < 800; d = somaDias(d, 1), g++) if ((rec.dias || []).includes(dataObj(d).getDay())) out.push(d); return out; }
  return ocorrencias({ rec, inicio: p.inicio || hojeIso(), ativa: true }, de, ate);
}
const vemNoDia = (p, d) => visitas(p, d, d).length > 0;
const porOrdem = (a, b) => (a.ordem ?? 1e9) - (b.ordem ?? 1e9) || a.nome.localeCompare(b.nome);
const equipe = () => daCasa('pessoa').filter((p) => p.papel === 'funcionario').sort(porOrdem);
const moradores = () => daCasa('pessoa').filter((p) => p.papel === 'morador').sort(porOrdem);
const ehMorador = (p) => !!p && p.papel === 'morador';
const ehFaxina = (p) => !!p && /faxin|diarist|limpeza|dom[eé]stic/i.test(p.funcao || '');
// pagamento: por dia trabalhado, um por mês ou por serviço
const PAGAMENTOS = [['', '—'], ['diaria', 'Por dia trabalhado'], ['mensal', 'Mensal (um pagamento no mês)'], ['servico', 'Por serviço']];
function diaPagamento(p, mes) { // 'AAAA-MM' → data do pagamento mensal (dia 31 vira o último dia do mês)
  const [a, m] = mes.split('-').map(Number); const ult = new Date(a, m, 0).getDate();
  return `${mes}-${String(Math.min(Number(p.diaPag) || ult, ult)).padStart(2, '0')}`;
}
function resumoPagamento(p, mes = hojeIso().slice(0, 7)) {
  if (!['diaria', 'mensal'].includes(p.pagamento) || !(p.valor > 0)) return null;
  const fimMes = diaPagamento({ diaPag: 31 }, mes); const ate = hojeIso() < fimMes ? hojeIso() : fimMes;
  const dias = p.pagamento === 'diaria' ? visitas(p, mes + '-01', ate).length : 0; // dias de trabalho previstos até hoje
  const previsto = p.pagamento === 'diaria' ? dias * p.valor : Number(p.valor);
  const pago = daCasa('gasto').filter((g) => g.pessoa === p.id && (g.data || '').startsWith(mes)).reduce((s, g) => s + (Number(g.valor) || 0), 0);
  return { dias, previsto, pago, falta: Math.max(0, previsto - pago) };
}
// pagamentos mensais que vencem no dia (e ainda não foram registrados no mês)
const pagamentosDoDia = (d = hojeIso()) => daCasa('pessoa').filter((p) => p.pagamento === 'mensal' && p.valor > 0 && diaPagamento(p, d.slice(0, 7)) === d && (resumoPagamento(p, d.slice(0, 7))?.falta || 0) > 0);
// listas antigas: "Falta na casa" entra em Compras maiores; pedidos da faxina viram Tarefas
function migraListas() {
  // o que se repete é rotina; reparo é pontual
  daCasa('manutencao').filter((m) => m.rec && m.rec.tipo && m.rec.tipo !== 'unica').forEach((m) => {
    novo('rotina', { nome: m.titulo, categoria: 'Conservação', rec: m.rec, inicio: m.data || hojeIso(), aviso: m.aviso || 0, item: m.item || '', comodo: m.comodo || '', contato: m.prestador || '', nota: m.nota || '', ativa: true }); 
    m.apagado = true; salva(m, true);
  });
  daCasa('lista').forEach((x) => { const l = { falta: 'casa', faxina: 'afazeres' }[x.lista]; if (l) { x.lista = l; salva(x, true); } });
  // moradores (quem usa o app) viram pessoas, para receber tarefas e lembretes; id fixo evita duplicar entre os celulares
  const c = casaAtual();
  if (c && !c.moradoresOk) {
    const nomes = [...new Set([CFG?.nome, ...daCasa('rotina').concat(daCasa('lista')).map((r) => r.criadoPor)].filter((n) => n && !/rob[oô]/i.test(n)).map((n) => maiuscula(n.trim())))];
    nomes.forEach((n) => { if (!daCasa('pessoa').some((p) => semAcento(p.nome.split(' ')[0]) === semAcento(n.split(' ')[0]))) { const id = 'pe-' + c.id + '-' + semAcento(n).replace(/[^a-z0-9]/g, ''); if (!DB.regs[id]) salva({ id, tipo: 'pessoa', casa: c.id, criado: Date.now(), criadoPor: CFG?.nome || '', nome: n, papel: 'morador', funcao: 'Proprietário' }, true); } });
    c.moradoresOk = true; salva(c, true);
  }
}
// pessoa (morador) que corresponde a quem usa este celular
const euMorador = () => moradores().find((p) => semAcento(p.nome.split(' ')[0]) === semAcento((CFG?.nome || '').split(' ')[0])) || null;

function concluiRotina(r, v) {
  const data = v.data || hojeIso();
  if (!r.ultima || data >= r.ultima) r.ultima = data;
  salva(r, true);
  const h = novo('historico', { rotina: r.id, titulo: r.nome, categoria: r.categoria, comodo: r.comodo || '', item: r.item || '', data, quem: v.quem || CFG.nome, custo: v.custo || 0, nota: v.nota || '', fotos: v.fotos || [] });
  if (v.custo > 0) novo('gasto', { data, descricao: r.nome, categoria: CAT_GASTO_DE[r.categoria] || 'Manutenção', valor: v.custo, pagoPor: v.quem || CFG.nome, origem: h.id });
  // insumos que estavam na lista por causa desta rotina: some da lista
  daCasa('lista').filter((x) => x.origem === r.id && !x.feito).forEach((x) => { x.feito = true; salva(x, true); });
  mudou();
}

// ------------------------------------------------------------ categorias e modelos
const CATEGORIAS = ['Utilidades', 'Piscina', 'Jardim', 'Pragas', 'Climatização', 'Energia', 'Cozinha', 'Limpeza pesada', 'Conservação', 'Outros'];
const CAT_GASTO = ['Funcionários', 'Gás', 'Piscina', 'Jardim', 'Pragas', 'Manutenção', 'Limpeza', 'Contas (luz, água, internet)', 'Compras', 'Obras', 'Outros'];
const CAT_GASTO_DE = { Utilidades: 'Gás', Piscina: 'Piscina', Jardim: 'Jardim', Pragas: 'Pragas', 'Climatização': 'Manutenção', Energia: 'Manutenção', Cozinha: 'Manutenção', 'Limpeza pesada': 'Limpeza', 'Conservação': 'Obras', Outros: 'Outros' };
const LISTAS = [['compras', 'Mercado'], ['menores', 'Menores'], ['casa', 'Maiores'], ['afazeres', 'Tarefas'], ['lembretes', 'Lembretes']];
const NOME_LISTA = { compras: 'Mercado', menores: 'Compras menores', casa: 'Compras maiores', afazeres: 'Tarefas', lembretes: 'Lembretes' };
const ehCompra = (l) => ['compras', 'menores', 'casa'].includes(l);
// data e hora de uma tarefa (prazo) ou lembrete (data)
const dataLista = (x) => x.lista === 'lembretes' ? x.data || '' : x.prazo || '';

const COMODOS_PADRAO = ['Sala', 'Cozinha', 'Lavanderia', 'Suíte', 'Quarto 2', 'Quarto 3', 'Banheiro social', 'Escritório', 'Área gourmet', 'Garagem', 'Piscina', 'Jardim', 'Calçada', 'Área técnica'];
// [categoria, nome, recorrência, insumos, avisar N dias antes, cômodo, extras]
const ROTINAS_PADRAO = [
  ['Utilidades', 'Gás: trocar botijão P45', { tipo: 'dias', n: 60 }, 'Pedir botijão P45', 5, 'Área técnica', { nota: 'São 2 botijões P45. Ao marcar como feita, anote qual foi trocado (1 ou 2). Ajuste o intervalo depois de ver quanto cada um dura.' }],
  ['Utilidades', 'Lixo orgânico (coleta)', { tipo: 'semana', dias: [1, 3, 5] }, '', 0, 'Calçada', { vespera: true, nota: 'Ajuste os dias da coleta da sua rua.' }],
  ['Utilidades', 'Lixo reciclável (coleta)', { tipo: 'semana', dias: [4] }, '', 0, 'Calçada', { vespera: true, nota: 'Ajuste o dia da coleta da sua rua.' }],
  ['Piscina', 'Limpeza da piscina', { tipo: 'semanas', n: 1 }, '', 0, 'Piscina'],
  ['Piscina', 'Cloro da piscina', { tipo: 'dias', n: 3 }, 'Cloro', 3, 'Piscina'],
  ['Piscina', 'Sal da piscina', { tipo: 'meses', n: 3 }, 'Sal para piscina', 5, 'Piscina'],
  ['Jardim', 'Corte de grama', { tipo: 'dias', n: 15 }, '', 0, 'Jardim'],
  ['Jardim', 'Adubo', { tipo: 'meses', n: 3 }, 'Adubo', 5, 'Jardim'],
  ['Jardim', 'Veneno da grama', { tipo: 'meses', n: 2 }, 'Veneno para grama', 5, 'Jardim'],
  ['Pragas', 'Dedetização (empresa)', { tipo: 'meses', n: 6 }, 'Agendar a dedetizadora', 15, '', { nota: 'Semestral ou anual: ajuste o intervalo.' }],
  ['Pragas', 'Veneno dentro de casa', { tipo: 'dias', n: 15 }, 'Inseticida / veneno de uso doméstico', 3, '', { nota: 'Aplicação própria entre as dedetizações.' }],
  ['Climatização', 'Limpeza dos filtros do ar-condicionado', { tipo: 'dias', n: 30 }, '', 0, ''],
  ['Climatização', 'Revisão do ar-condicionado', { tipo: 'meses', n: 12 }, 'Agendar o técnico', 15, ''],
  ['Energia', 'Limpeza das placas solares', { tipo: 'meses', n: 6 }, '', 0, '', { ativa: false, nota: 'Pausada: ligue quando as placas forem instaladas.' }],
  ['Cozinha', 'Limpeza da caixa de gordura', { tipo: 'meses', n: 3 }, '', 0, 'Cozinha'],
  ['Cozinha', 'Triturador da pia (tirar o cheiro)', { tipo: 'dias', n: 15 }, 'Limpador de triturador / bicarbonato', 2, 'Cozinha'],
  ['Limpeza pesada', 'Limpeza grossa mensal', { tipo: 'meses', n: 1 }, '', 0, ''],
  ['Limpeza pesada', 'Limpeza dos vidros', { tipo: 'meses', n: 1 }, '', 0, ''],
  ['Limpeza pesada', 'Limpeza das venezianas', { tipo: 'meses', n: 3 }, '', 0, ''],
  ['Limpeza pesada', 'Limpeza da garagem', { tipo: 'meses', n: 1 }, '', 0, 'Garagem'],
  ['Limpeza pesada', 'Lavar a calçada (jato)', { tipo: 'meses', n: 3 }, '', 0, 'Calçada'],
  ['Limpeza pesada', 'Limpeza dos tapetes', { tipo: 'meses', n: 6 }, 'Agendar a lavanderia de tapetes', 7, ''],
  ['Limpeza pesada', 'Limpeza do sofá', { tipo: 'meses', n: 6 }, 'Agendar a higienização', 7, 'Sala'],
  ['Limpeza pesada', 'Limpeza das cortinas', { tipo: 'meses', n: 6 }, '', 0, ''],
  ['Conservação', 'Impermeabilização (concreto e paredes)', { tipo: 'meses', n: 24 }, 'Impermeabilizante', 15, ''],
  ['Conservação', 'Conferir lâmpadas queimadas', { tipo: 'meses', n: 1 }, '', 0, '', { nota: 'O que faltar, anote em Listas › Menores.' }],
];
// tarefas da faxina por cômodo: [cômodo, tarefa, a cada N dias]
const LIMPEZA_PADRAO = [
  ['Cozinha', 'Fogão e coifa', 7], ['Cozinha', 'Micro-ondas', 7], ['Cozinha', 'Geladeira por dentro', 30], ['Cozinha', 'Armários por fora', 15], ['Cozinha', 'Chão', 7],
  ['Sala', 'Tirar o pó dos móveis', 7], ['Sala', 'Aspirar o sofá', 15], ['Sala', 'Chão', 7],
  ['Suíte', 'Trocar roupa de cama', 7], ['Suíte', 'Tirar o pó', 7], ['Suíte', 'Banheiro: box e azulejos', 7], ['Suíte', 'Banheiro: ralos', 15],
  ['Banheiro social', 'Box, pia e vaso', 7], ['Banheiro social', 'Ralos', 15],
  ['Quarto 2', 'Tirar o pó e chão', 7], ['Quarto 3', 'Tirar o pó e chão', 7],
  ['Lavanderia', 'Tanque e chão', 7], ['Área gourmet', 'Churrasqueira e bancada', 15],
];
const AUTOMACAO_PADRAO = [['LG ThinQ', '993504342'], ['SmartThings', '1222822904'], ['Winker', '1121080703'], ['Daikin Smart AC', '1557849398']];
const lojaApp = (nome) => `https://apps.apple.com/br/search?term=${encodeURIComponent(nome)}`;

function criaCasa(nome, comModelos) {
  const casa = novo('casa', { nome, ordem: casas().length });
  CASA = casa.id; gravarPref('casa', CASA);
  if (comModelos) {
    const idComodo = {};
    COMODOS_PADRAO.forEach((n, i) => { idComodo[n] = novo('comodo', { casa: casa.id, nome: n, ordem: i }).id; });
    // as rotinas começam sem data (menos as de dia da semana): o app pede para dizer quando é a próxima de cada uma
    ROTINAS_PADRAO.forEach(([categoria, nomeR, rec, insumos, aviso, comodo, extra = {}]) => {
      novo('rotina', { casa: casa.id, nome: nomeR, categoria, rec, insumos, aviso, comodo: idComodo[comodo] || '', inicio: '', ativa: true, responsavel: '', ...extra });
    });
    LIMPEZA_PADRAO.forEach(([c, t, n]) => novo('limpeza', { casa: casa.id, comodo: idComodo[c] || '', texto: t, cada: n }));
    AUTOMACAO_PADRAO.forEach(([n, loja], i) => novo('automacao', { casa: casa.id, nome: n, loja, desc: '', url: '', ordem: i }));
  }
  mudou();
  return casa;
}
const comodos = () => daCasa('comodo').sort((a, b) => (a.ordem ?? 0) - (b.ordem ?? 0));
const nomeComodo = (id) => pega(id)?.nome || '';
const opComodos = () => [['', '—'], ...comodos().map((c) => [c.id, c.nome])];
