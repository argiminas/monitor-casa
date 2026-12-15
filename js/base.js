/* monitor-casa — base: utilidades, folha (janela de baixo), formulários, fotos/arquivos, leitor de PDF, calendário (.ics) */
'use strict';

const VERSAO_APP = 'mc-v16';
const params = new URLSearchParams(location.search);
// ?teste=caio ou ?teste=camila → modo de teste no PC: sem GitHub, cada aba é "um celular" e os dois
// sincronizam por um "GitHub de mentira" guardado no próprio navegador.
const TESTE = params.get('teste');
const PREFIXO = TESTE ? `mc-t-${TESTE}-` : 'mc-';

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];

// ------------------------------------------------------------ guardar no aparelho
function lerPref(k, padrao = '') { try { const v = localStorage.getItem(PREFIXO + k); return v === null ? padrao : v; } catch { return padrao; } }
function gravarPref(k, v) { try { localStorage.setItem(PREFIXO + k, v); return true; } catch { return false; } }
function lerJSON(k, padrao) { try { const t = lerPref(k); return t ? JSON.parse(t) : padrao; } catch { return padrao; } }
const gravarJSON = (k, v) => gravarPref(k, JSON.stringify(v));

// ------------------------------------------------------------ texto e datas
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const semAcento = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const digitos = (s) => String(s || '').replace(/\D/g, '');
function isoLocal(d = new Date()) { const z = (n) => String(n).padStart(2, '0'); return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}`; }
const hojeIso = () => isoLocal();
const dataObj = (iso) => new Date(iso + 'T12:00:00');
function somaDias(iso, n) { const d = dataObj(iso); d.setDate(d.getDate() + n); return isoLocal(d); }
function somaMeses(iso, n, diaFixo) {
  const d = dataObj(iso); const dia = diaFixo || d.getDate();
  d.setDate(1); d.setMonth(d.getMonth() + n);
  const ult = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
  d.setDate(Math.min(dia, ult));
  return isoLocal(d);
}
function diasAte(iso) { return Math.round((dataObj(iso) - dataObj(hojeIso())) / 864e5); }
const SEMANA = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];
const SEM_CURTA = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'];
const SEM_3 = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const maiuscula = (s) => String(s || '').replace(/^./, (c) => c.toUpperCase());
function dataLonga(iso) { const d = dataObj(iso); return `${SEMANA[d.getDay()]}, ${d.getDate()} de ${MESES[d.getMonth()]}`; }
function dataBR(iso) { return iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}` : ''; }
function dataCurta(iso) { return iso ? iso.slice(8, 10) + '/' + iso.slice(5, 7) : ''; }
function quando(iso) {
  if (!iso) return 'sem data';
  const n = diasAte(iso);
  if (n === 0) return 'hoje';
  if (n === 1) return 'amanhã';
  if (n === -1) return 'ontem';
  if (n < 0) return `há ${-n} dias`;
  if (n < 7) return `${SEMANA[dataObj(iso).getDay()]}, ${dataCurta(iso)}`;
  return `em ${n} dias · ${dataCurta(iso)}`;
}
function horaDe(ms) {
  if (!ms) return '';
  const d = new Date(ms); const hm = d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  const dia = isoLocal(d);
  return dia === hojeIso() ? `hoje ${hm}` : dia === somaDias(hojeIso(), -1) ? `ontem ${hm}` : `${dataCurta(dia)} ${hm}`;
}
const plural = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;
const reais = (v) => (Number(v) || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
function numero(s) { // aceita "1.234,56", "1234.56", "R$ 80"
  if (typeof s === 'number') return s;
  let t = String(s || '').replace(/[^\d,.-]/g, '');
  if (t.includes(',')) t = t.replace(/\./g, '').replace(',', '.');
  const n = parseFloat(t); return Number.isFinite(n) ? n : 0;
}
// CPF sempre com pontos e traço: 123.456.789-01 (vai formatando enquanto digita)
function formataCPF(s) {
  const d = digitos(s).slice(0, 11);
  return d.replace(/^(\d{3})(\d)/, '$1.$2').replace(/^(\d{3})\.(\d{3})(\d)/, '$1.$2.$3').replace(/\.(\d{3})(\d{1,2})$/, '.$1-$2');
}
// "07:00" → "7h", "07:30" → "7h30"
function formataHora(h) { const m = /^(\d{1,2}):(\d{2})/.exec(h || ''); return m ? `${+m[1]}h${m[2] === '00' ? '' : m[2]}` : ''; }
// horário de um dia específico (periodicidade semanal com horário por dia) ou o padrão
function horaNoDia(rec, iso) { const h = rec && rec.tipo === 'semana' && rec.horas && iso ? rec.horas[dataObj(iso).getDay()] : null; return h || null; }
function textoHorario(p, iso) {
  const h = horaNoDia(p.rec, iso); const [e, s] = Array.isArray(h) ? h : [p.entrada, p.saida];
  return e && s ? `${formataHora(e)} às ${formataHora(s)}` : e ? 'a partir das ' + formataHora(e) : (p.horario || '');
}
const horaRotina = (r, iso) => horaNoDia(r.rec, iso) || r.hora || '';
const novoId = (p = 'r') => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

// cor fixa por pessoa (bolinha com a inicial)
const CORES_QUEM = ['#177A55', '#C2410C', '#7C3AED', '#2563EB', '#DB2777', '#0E7490'];
function corDe(nome) { let h = 0; for (const c of String(nome || '?')) h = (h * 31 + c.charCodeAt(0)) >>> 0; return CORES_QUEM[h % CORES_QUEM.length]; }
const bolinha = (nome) => nome ? `<span class="quem" style="background:${corDe(nome)}" title="${esc(nome)}">${esc(nome.trim()[0].toUpperCase())}</span>` : '';

let toastT;
function toast(txt, ms = 2600) { const t = $('#toast'); t.textContent = txt; t.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('on'), ms); }
async function copiar(txt, aviso = 'Copiado') {
  try { await navigator.clipboard.writeText(txt); toast(aviso); }
  catch { const a = document.createElement('textarea'); a.value = txt; document.body.appendChild(a); a.select(); try { document.execCommand('copy'); toast(aviso); } catch { toast('Não foi possível copiar'); } a.remove(); }
}
function abrirLink(url) { if (url) window.open(url, '_blank', 'noopener'); }
function telLink(t) { const d = digitos(t); return d ? 'tel:' + d : ''; }
function zapLink(t, texto = '') { let d = digitos(t); if (!d) return ''; if (d.length <= 11) d = '55' + d; return `https://wa.me/${d}${texto ? '?text=' + encodeURIComponent(texto) : ''}`; }

const IC = {
  casa: '<svg viewBox="0 0 24 24"><path d="M3 11 12 4l9 7"/><path d="M5 10v10h14V10"/></svg>',
  agenda: '<svg viewBox="0 0 24 24"><rect x="3.5" y="5" width="17" height="15" rx="2.5"/><path d="M3.5 10h17M8 3v4M16 3v4"/></svg>',
  vassoura: '<svg viewBox="0 0 24 24"><path d="M14 3 9.5 11"/><path d="M6 11.5h7.5l1.5 9H4.5z"/><path d="M8 15v5M11 15v5"/></svg>',
  caixa: '<svg viewBox="0 0 24 24"><path d="M3.5 7.5 12 3l8.5 4.5v9L12 21l-8.5-4.5z"/><path d="M3.5 7.5 12 12l8.5-4.5M12 12v9"/></svg>',
  chave: '<svg viewBox="0 0 24 24"><path d="M14.5 5.5a4 4 0 0 0 4.9 4.9l1.1 1.1-2 2-1.1-1.1-6.9 6.9a2.1 2.1 0 0 1-3-3l6.9-6.9-1.1-1.1 2-2z"/></svg>',
  dinheiro: '<svg viewBox="0 0 24 24"><rect x="2.5" y="6" width="19" height="12" rx="2.5"/><circle cx="12" cy="12" r="2.8"/><path d="M6 9.5v5M18 9.5v5"/></svg>',
  wifi: '<svg viewBox="0 0 24 24"><path d="M2.5 9a14 14 0 0 1 19 0M5.5 12.5a9.5 9.5 0 0 1 13 0M8.6 16a5 5 0 0 1 6.8 0"/><circle cx="12" cy="19.2" r="1"/></svg>',
  raio: '<svg viewBox="0 0 24 24"><path d="M13 2.5 4.5 13.5H12l-1 8 8.5-11H12z"/></svg>',
  escudo: '<svg viewBox="0 0 24 24"><path d="M12 3 4.5 6v5.5c0 4.6 3.2 8.4 7.5 9.5 4.3-1.1 7.5-4.9 7.5-9.5V6z"/><path d="m9 12 2.2 2.2L15.5 10"/></svg>',
  predio: '<svg viewBox="0 0 24 24"><path d="M3 11 12 4l9 7"/><path d="M5 10v10h14V10"/><path d="M10 20v-5h4v5"/></svg>',
  engrenagem: '<svg viewBox="0 0 24 24"><path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z"/><circle cx="12" cy="12" r="3"/></svg>',
  arquivo: '<svg viewBox="0 0 24 24"><path d="M7 3h7l5 5v13H7z"/><path d="M14 3v5h5"/></svg>',
  foto: '<svg viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="14" rx="2.5"/><circle cx="12" cy="12" r="3.5"/></svg>',
  externo: '<svg viewBox="0 0 24 24"><path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/></svg>',
  calendario: '<svg viewBox="0 0 24 24"><rect x="3.5" y="5" width="17" height="15" rx="2.5"/><path d="M3.5 10h17M8 3v4M16 3v4M12 13v4M10 15h4"/></svg>',
  telefone: '<svg viewBox="0 0 24 24"><path d="M5 3.5h3.5l1.5 4-2 1.5a11 11 0 0 0 7 7l1.5-2 4 1.5V19a1.5 1.5 0 0 1-1.6 1.5C10.6 20 4 13.4 3.5 5.1A1.5 1.5 0 0 1 5 3.5z"/></svg>',
  zap: '<svg viewBox="0 0 24 24"><path d="M4 20l1.3-3.8A8 8 0 1 1 8 19z"/></svg>',
  copiar: '<svg viewBox="0 0 24 24"><rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3"/></svg>',
  enviar: '<svg viewBox="0 0 24 24"><path d="M12 3v12M7 8l5-5 5 5"/><path d="M5 13v6a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-6"/></svg>',
  ferramenta: '<svg viewBox="0 0 24 24"><path d="M14.7 6.3a4 4 0 0 0-5 5L4 17v3h3l5.7-5.7a4 4 0 0 0 5-5l-2.4 2.4-2.6-.6-.6-2.6z"/></svg>',
};

// ------------------------------------------------------------ folha (janela que sobe de baixo)
let aoFecharFolha = null;
function abreFolha(titulo, meta, html, opc = {}) {
  $('#folha-titulo').textContent = titulo;
  $('#folha-meta').innerHTML = meta || '';
  const corpo = $('#folha-corpo'); corpo.innerHTML = html; corpo.scrollTop = 0;
  $('#veu').classList.add('aberto'); $('#folha').classList.add('aberta');
  aoFecharFolha = opc.aoFechar || null;
  return corpo;
}
function fechaFolha() {
  $('#veu').classList.remove('aberto'); $('#folha').classList.remove('aberta');
  if (document.activeElement && $('#folha').contains(document.activeElement)) document.activeElement.blur();
  const f = aoFecharFolha; aoFecharFolha = null; if (f) f();
}
$('#veu').addEventListener('click', fechaFolha);
$('#folha-fechar').addEventListener('click', fechaFolha);
// arrastar a alça para baixo fecha
{
  let y0 = null;
  $('#folha').addEventListener('touchstart', (e) => { if (e.target.closest('.alca, .cab')) y0 = e.touches[0].clientY; }, { passive: true });
  $('#folha').addEventListener('touchend', (e) => { if (y0 !== null && e.changedTouches[0].clientY - y0 > 70) fechaFolha(); y0 = null; }, { passive: true });
}
const campo = (r, v, inteiro) => (v === undefined || v === null || v === '') ? '' : `<div class="campo${inteiro ? ' inteiro' : ''}"><div class="r">${esc(r)}</div><div class="v">${v}</div></div>`;

// ------------------------------------------------------------ formulário genérico
/* campos: [{ k, r (rótulo), t (tipo), op (opções), dica, inteiro, ph }]
   tipos: texto, area, numero, dinheiro, data, select, semana, simnao, fotos, arquivos, recorrencia */
function formulario(titulo, campos, valores, aoSalvar, opc = {}) {
  const v = { ...valores };
  const html = `<form class="form" id="form-gen" autocomplete="off">
    ${campos.map((c) => campoForm(c, v[c.k])).join('')}
  </form>
  <div class="botoes">
    <button class="botao principal largo" id="f-salvar">${esc(opc.rotuloSalvar || 'Salvar')}</button>
    ${opc.aoApagar ? '<button class="botao perigo largo" id="f-apagar">Apagar</button>' : ''}
  </div>`;
  const corpo = abreFolha(titulo, opc.meta || '', html);
  const anexos = {}; // k -> lista atual [{c: caminho, n: nome, tipo}]
  campos.filter((c) => c.t === 'fotos' || c.t === 'arquivos').forEach((c) => { anexos[c.k] = [...(v[c.k] || [])]; desenhaAnexos(corpo, c, anexos[c.k]); });
  campos.filter((c) => c.t === 'recorrencia').forEach((c) => ligaRecorrencia(corpo, c.k, c.horas));
  // campos que só aparecem conforme outro campo (ex.: pagamento mensal → dia do pagamento)
  const cond = campos.filter((c) => c.se);
  const visivel = (c) => { const w = $(`[data-k="${c.k}"]`, corpo)?.closest('.f'); return !w || w.style.display !== 'none'; };
  if (cond.length) {
    const atualiza = () => { const vals = {}; $$('select[data-k]', corpo).forEach((s) => { vals[s.dataset.k] = s.value; }); cond.forEach((c) => { const w = $(`[data-k="${c.k}"]`, corpo)?.closest('.f'); if (w) w.style.display = c.se(vals) ? '' : 'none'; }); };
    corpo.addEventListener('change', atualiza); atualiza();
  }
  $$('.semana-sel button', corpo).forEach((b) => b.addEventListener('click', (e) => { e.preventDefault(); b.classList.toggle('on'); }));
  $$('[data-cpf]', corpo).forEach((i) => i.addEventListener('input', () => { i.value = formataCPF(i.value); }));
  $('#form-gen', corpo).addEventListener('submit', (e) => e.preventDefault());
  $('#f-salvar', corpo).addEventListener('click', async (e) => {
    e.preventDefault();
    const out = {};
    for (const c of campos) {
      const el = $(`[data-k="${c.k}"]`, corpo);
      if (c.t === 'semana') out[c.k] = $$('button.on', el).map((b) => +b.dataset.d);
      else if (c.t === 'simnao') out[c.k] = $('input', el).checked;
      else if (c.t === 'fotos' || c.t === 'arquivos') out[c.k] = anexos[c.k];
      else if (c.t === 'recorrencia') out[c.k] = leRecorrencia(corpo, c.k);
      else if (c.t === 'numero') out[c.k] = el.value === '' ? '' : numero(el.value);
      else if (c.t === 'dinheiro') out[c.k] = el.value === '' ? '' : numero(el.value);
      else out[c.k] = el.value.trim();
      if (c.obrig && !out[c.k] && visivel(c)) { toast(`Preencha: ${c.r}`); el.focus?.(); return; }
    }
    const r = await aoSalvar(out);
    if (r !== false) fechaFolha();
  });
  if (opc.aoApagar) $('#f-apagar', corpo).addEventListener('click', (e) => {
    e.preventDefault();
    if (confirm(opc.confirmaApagar || 'Apagar este registro? Ele some dos dois celulares.')) { opc.aoApagar(); fechaFolha(); }
  });
  return corpo;
}
function campoForm(c, val) {
  const cls = `f${c.inteiro || ['area', 'semana', 'fotos', 'arquivos', 'recorrencia', 'simnao'].includes(c.t) ? ' inteiro' : ''}`;
  const rot = `<label>${esc(c.r)}</label>`;
  const dica = c.dica ? `<div class="dica">${esc(c.dica)}</div>` : '';
  const ph = c.ph ? ` placeholder="${esc(c.ph)}"` : '';
  switch (c.t) {
    case 'area': return `<div class="${cls}">${rot}<textarea data-k="${c.k}"${ph}>${esc(val)}</textarea>${dica}</div>`;
    case 'numero': return `<div class="${cls}">${rot}<input data-k="${c.k}" inputmode="decimal" value="${esc(val)}"${ph}>${dica}</div>`;
    case 'dinheiro': return `<div class="${cls}">${rot}<input data-k="${c.k}" inputmode="decimal" value="${val === '' || val === undefined ? '' : esc(String(val).replace('.', ','))}" placeholder="R$ 0,00">${dica}</div>`;
    case 'data': return `<div class="${cls}">${rot}<input data-k="${c.k}" type="date" value="${esc(val)}">${dica}</div>`;
    case 'hora': return `<div class="${cls}">${rot}<input data-k="${c.k}" type="time" step="900" value="${esc(val)}">${dica}</div>`;
    case 'cpf': return `<div class="${cls}">${rot}<input data-k="${c.k}" data-cpf inputmode="numeric" maxlength="14" placeholder="000.000.000-00" value="${esc(formataCPF(val))}">${dica}</div>`;
    case 'select': {
      const ops = (typeof c.op === 'function' ? c.op() : c.op).map((o) => Array.isArray(o) ? o : [o, o]);
      return `<div class="${cls}">${rot}<select data-k="${c.k}">${ops.map(([k, t]) => `<option value="${esc(k)}"${String(k) === String(val ?? '') ? ' selected' : ''}>${esc(t)}</option>`).join('')}</select>${dica}</div>`;
    }
    case 'semana': return `<div class="${cls}">${rot}<div class="semana-sel" data-k="${c.k}">${SEM_CURTA.map((s, i) => `<button data-d="${i}" class="${(val || []).includes(i) ? 'on' : ''}" aria-label="${SEMANA[i]}">${s}</button>`).join('')}</div>${dica}</div>`;
    case 'simnao': return `<div class="${cls}"><label class="sim-nao" data-k="${c.k}"><span>${esc(c.r)}</span><input type="checkbox" class="sw"${val ? ' checked' : ''}></label>${dica}</div>`;
    case 'fotos': case 'arquivos': return `<div class="${cls}">${rot}<div class="anexos" data-k="${c.k}"></div>${dica}</div>`;
    case 'recorrencia': return formRecorrencia(c.k, val || {}, c.r, c.horas);
    default: return `<div class="${cls}">${rot}<input data-k="${c.k}" value="${esc(val)}"${ph}${c.t === 'tel' ? ' inputmode="tel"' : ''}>${dica}</div>`;
  }
}

// --- periodicidade (rotinas, manutenções, funcionários) e aviso antecipado
const PERIODOS = [['unica', 'Não se repete'], ['d1', 'Diária'], ['semana', 'Semanal'], ['s2', 'Quinzenal'], ['m1', 'Mensal'], ['m2', 'Bimestral'], ['m3', 'Trimestral'], ['m6', 'Semestral'], ['m12', 'Anual'], ['outra', 'Outra']];
const ANTECEDENCIA = [['0', 'Sem aviso antecipado'], ['1', '1 dia antes'], ['2', '2 dias antes'], ['3', '3 dias antes'], ['5', '5 dias antes'], ['7', '1 semana antes'], ['15', '15 dias antes'], ['30', '30 dias antes']];
const textoAntecedencia = (n) => (ANTECEDENCIA.find((x) => x[0] === String(n || 0)) || ['', n + ' dias antes'])[1];
function periodoDe(r) {
  const n = r.n || 1;
  if (!r.tipo || r.tipo === 'unica') return 'unica';
  if (r.tipo === 'semana' || (r.tipo === 'semanas' && n === 1)) return 'semana';
  if (r.tipo === 'dias' && n === 1) return 'd1';
  if (r.tipo === 'semanas' && n === 2) return 's2';
  if (r.tipo === 'meses' && [1, 2, 3, 6, 12].includes(n)) return 'm' + n;
  return 'outra';
}
/* horas: 1 = um horário por dia (rotinas), 2 = entrada e saída por dia (funcionários). Vazio = usa o horário padrão. */
function formRecorrencia(k, r, rotulo, horas) {
  const p = periodoDe(r);
  const dias = r.tipo === 'semana' ? (r.dias || []) : [];
  return `<div class="f inteiro" data-k="${k}" data-rec${horas ? ` data-horas="${horas}"` : ''}>
    <label>${esc(rotulo || 'Periodicidade')}</label>
    <select data-rec-p>${PERIODOS.map(([a, b]) => `<option value="${a}"${a === p ? ' selected' : ''}>${b}</option>`).join('')}</select>
    <div data-rec-semana-box style="margin-top:8px"><div class="semana-sel">${SEM_CURTA.map((s, i) => `<button data-d="${i}" class="${dias.includes(i) ? 'on' : ''}">${s}</button>`).join('')}</div>
      ${horas ? `<div class="horas-dia" data-rec-horas data-val="${esc(JSON.stringify(r.horas || {}))}"></div>` : ''}</div>
    <div class="form" data-rec-outra-box style="margin:8px 0 0"><div class="f"><input data-rec-n inputmode="numeric" value="${esc(p === 'outra' ? r.n || 1 : 1)}" placeholder="A cada"></div>
      <div class="f"><select data-rec-u>${[['dias', 'dias'], ['semanas', 'semanas'], ['meses', 'meses']].map(([a, b]) => `<option value="${a}"${a === (p === 'outra' ? r.tipo : 'meses') ? ' selected' : ''}>${b}</option>`).join('')}</select></div></div>
  </div>`;
}
function ligaRecorrencia(corpo, k, horas) {
  const box = $(`[data-k="${k}"][data-rec]`, corpo);
  const atualiza = () => {
    const p = $('[data-rec-p]', box).value;
    $('[data-rec-semana-box]', box).style.display = p === 'semana' ? '' : 'none';
    $('[data-rec-outra-box]', box).style.display = p === 'outra' ? '' : 'none';
  };
  $('[data-rec-p]', box).addEventListener('change', atualiza);
  atualiza();
  const hb = $('[data-rec-horas]', box); if (!hb) return;
  const val = JSON.parse(hb.dataset.val || '{}');
  const lerHoras = () => $$('[data-hd]', hb).forEach((row) => { const ts = $$('input', row).map((i) => i.value); val[row.dataset.hd] = horas === 2 ? ts : ts[0]; });
  const desenha = () => {
    const ds = $$('.semana-sel button.on', box).map((b) => +b.dataset.d).sort();
    hb.innerHTML = ds.length ? `<div class="dica">Horário por dia (opcional)</div>${ds.map((d) => { const v = val[d]; const [a, b] = Array.isArray(v) ? v : [v || '', ''];
      return `<div class="hd" data-hd="${d}"><span>${SEM_3[d]}</span><input type="time" step="900" value="${esc(a || '')}">${horas === 2 ? `<span>às</span><input type="time" step="900" value="${esc(b || '')}">` : ''}</div>`; }).join('')}` : '';
  };
  $$('.semana-sel button', box).forEach((b) => b.addEventListener('click', () => { lerHoras(); setTimeout(desenha, 0); }));
  desenha();
}
// semanal sem dias marcados: {tipo:'semana', dias:[]} (quem usa decide; ver recSemDias)
function leRecorrencia(corpo, k) {
  const box = $(`[data-k="${k}"][data-rec]`, corpo);
  const p = $('[data-rec-p]', box).value;
  if (p === 'unica') return { tipo: 'unica' };
  if (p === 'semana') {
    const r = { tipo: 'semana', dias: $$('[data-rec-semana-box] button.on', box).map((b) => +b.dataset.d) };
    const hs = {}; $$('[data-hd]', box).forEach((row) => { const ts = $$('input', row).map((i) => i.value); if (ts[0]) hs[row.dataset.hd] = box.dataset.horas === '2' ? ts : ts[0]; });
    if (Object.keys(hs).length) r.horas = hs;
    return r;
  }
  if (p === 'outra') return { tipo: $('[data-rec-u]', box).value, n: Math.max(1, parseInt($('[data-rec-n]', box).value, 10) || 1), fixa: true };
  return { tipo: { d: 'dias', s: 'semanas', m: 'meses' }[p[0]], n: +p.slice(1), fixa: true };
}
// para rotinas e manutenções: semanal sem dias = a cada 7 dias a partir da data escolhida
const recSemDias = (rec) => (rec && rec.tipo === 'semana' && !(rec.dias || []).length ? { tipo: 'semanas', n: 1, fixa: true } : rec);
function textoRecorrencia(r) {
  if (!r || !r.tipo) return '';
  const p = periodoDe(r);
  if (p === 'semana') return r.tipo === 'semana' && (r.dias || []).length ? 'Semanal (' + r.dias.slice().sort().map((d) => { const h = (r.horas || {})[d]; return SEM_3[d] + (h ? ' ' + formataHora(Array.isArray(h) ? h[0] : h) : ''); }).join(', ') + ')' : 'Semanal';
  if (p !== 'outra') return PERIODOS.find((x) => x[0] === p)[1];
  return `A cada ${r.n} ${r.tipo}`;
}

// ------------------------------------------------------------ fotos e arquivos (manuais, notas, comprovantes)
/* Cada arquivo vai para a pasta arquivos/ do repositório de dados. No aparelho fica uma cópia (Cache)
   para abrir sem internet. Se estiver sem internet, o envio fica na fila e sai na próxima sincronização. */
const CACHE_ARQ = 'mc-arq' + (TESTE ? '-t' : '');
const urlArq = (c) => new URL('__arq/' + c, location.href).href; // chave do cache
async function guardaArqLocal(caminho, blob) { try { const c = await caches.open(CACHE_ARQ); await c.put(urlArq(caminho), new Response(blob, { headers: { 'content-type': blob.type || 'application/octet-stream' } })); } catch {} }
async function arqLocal(caminho) { try { const c = await caches.open(CACHE_ARQ); const r = await c.match(urlArq(caminho)); return r ? await r.blob() : null; } catch { return null; } }
async function pegaArquivo(caminho) {
  let b = await arqLocal(caminho);
  if (b) return b;
  b = await Remoto.lerArquivo(caminho); // dados.js
  if (b) await guardaArqLocal(caminho, b);
  return b;
}
function reduzFoto(arquivo, max = 1600, q = 0.78) {
  return new Promise((ok) => {
    const img = new Image(); const url = URL.createObjectURL(arquivo);
    img.onload = () => {
      const s = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
      const cv = document.createElement('canvas'); cv.width = Math.round(img.naturalWidth * s); cv.height = Math.round(img.naturalHeight * s);
      cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height);
      URL.revokeObjectURL(url);
      cv.toBlob((b) => ok(b || arquivo), 'image/jpeg', q);
    };
    img.onerror = () => { URL.revokeObjectURL(url); ok(arquivo); };
    img.src = url;
  });
}
function escolheArquivos(aceita, varios) {
  return new Promise((ok) => {
    const inp = $('#escolher-arquivo');
    inp.value = ''; inp.accept = aceita; inp.multiple = !!varios;
    inp.onchange = () => ok([...inp.files]);
    inp.click();
  });
}
async function adicionaAnexos(tipoCampo) {
  const soFoto = tipoCampo === 'fotos';
  const fs = await escolheArquivos(soFoto ? 'image/*' : 'application/pdf,image/*', true);
  const novos = [];
  for (const f of fs) {
    const ehImg = /^image\//.test(f.type);
    if (!ehImg && f.size > 25e6) { toast(`${f.name}: grande demais (máx. 25 MB)`); continue; }
    const blob = ehImg ? await reduzFoto(f) : f;
    const ext = ehImg ? 'jpg' : (f.name.split('.').pop() || 'pdf').toLowerCase();
    const caminho = `arquivos/${novoId('a')}.${ext}`;
    await guardaArqLocal(caminho, blob);
    filaEnvio(caminho); // dados.js
    novos.push({ c: caminho, n: ehImg ? 'Foto' : f.name, tipo: ehImg ? 'img' : 'pdf' });
  }
  return novos;
}
function desenhaAnexos(corpo, c, lista) {
  const box = $(`.anexos[data-k="${c.k}"]`, corpo);
  box.innerHTML = lista.map((a, i) => `<div class="anexo ${a.tipo === 'pdf' ? 'pdf' : ''}" data-i="${i}">${a.tipo === 'pdf' ? 'PDF<br>' + esc(a.n.slice(0, 18)) : ''}<button class="x" data-x="${i}" aria-label="Tirar">✕</button></div>`).join('')
    + `<button class="anexo novo" aria-label="Adicionar">${c.t === 'fotos' ? IC.foto + '<small>Foto</small>' : '+'}</button>`;
  lista.forEach((a, i) => { if (a.tipo !== 'pdf') miniatura(a.c).then((u) => { const el = $(`.anexo[data-i="${i}"]`, box); if (u && el) el.insertAdjacentHTML('afterbegin', `<img src="${u}" alt="">`); }); });
  $$('[data-x]', box).forEach((b) => b.addEventListener('click', (e) => { e.preventDefault(); lista.splice(+b.dataset.x, 1); desenhaAnexos(corpo, c, lista); }));
  $('.anexo.novo', box).addEventListener('click', async (e) => {
    e.preventDefault();
    const novos = await adicionaAnexos(c.t);
    lista.push(...novos); desenhaAnexos(corpo, c, lista);
  });
}
const urlsMini = new Map();
async function miniatura(caminho) {
  if (urlsMini.has(caminho)) return urlsMini.get(caminho);
  try { const b = await pegaArquivo(caminho); if (!b) return ''; const u = URL.createObjectURL(b); urlsMini.set(caminho, u); return u; } catch { return ''; }
}
// mostra fotos/arquivos de um registro dentro da folha
function htmlAnexosVer(lista, grupo = 'f') {
  if (!lista || !lista.length) return '';
  return `<div class="fotos-ver">${lista.map((a, i) => a.tipo === 'pdf'
    ? `<button class="botao" data-arq-g="${grupo}" data-arq-i="${i}">${IC.arquivo} ${esc(a.n)}</button>`
    : `<img data-arq-g="${grupo}" data-arq-i="${i}" data-mini="${esc(a.c)}" alt="">`).join('')}</div>`;
}
function ligaAnexosVer(corpo, lista, grupo = 'f') {
  $$(`[data-arq-g="${grupo}"]`, corpo).forEach((el) => {
    if (el.dataset.mini) miniatura(el.dataset.mini).then((u) => { if (u) el.src = u; });
    el.addEventListener('click', () => abreArquivo(lista[+el.dataset.arqI]));
  });
}

// ------------------------------------------------------------ leitor (PDF e fotos)
let pdfjs = null, zoom = 1, docAtual = null;
async function carregaPdfjs() {
  if (!pdfjs) { pdfjs = await import('../vendor/pdfjs/pdf.min.mjs'); pdfjs.GlobalWorkerOptions.workerSrc = new URL('vendor/pdfjs/pdf.worker.min.mjs', location.href).href; }
  return pdfjs;
}
async function abreArquivo(a) {
  const L = $('#leitor'), P = $('#leitor-paginas');
  $('#leitor-titulo').textContent = a.n || 'Arquivo'; $('#leitor-pag').textContent = 'Abrindo…';
  P.innerHTML = ''; L.hidden = false; zoom = 1; docAtual = null;
  try {
    const b = await pegaArquivo(a.c);
    if (!b) throw new Error('sem arquivo');
    if (a.tipo !== 'pdf') { P.innerHTML = `<img src="${URL.createObjectURL(b)}" style="width:100%">`; $('#leitor-pag').textContent = ''; return; }
    const lib = await carregaPdfjs();
    docAtual = await lib.getDocument({ data: new Uint8Array(await b.arrayBuffer()), isEvalSupported: false }).promise;
    await desenhaPdf();
  } catch (e) { $('#leitor-pag').textContent = 'Não deu para abrir (sem internet?)'; }
}
async function desenhaPdf() {
  const P = $('#leitor-paginas'); P.innerHTML = '';
  const larg = P.clientWidth - 16;
  $('#leitor-pag').textContent = plural(docAtual.numPages, 'página', 'páginas');
  for (let i = 1; i <= docAtual.numPages; i++) {
    const pg = await docAtual.getPage(i);
    const v0 = pg.getViewport({ scale: 1 });
    const escala = (larg / v0.width) * zoom; const dpr = Math.min(devicePixelRatio || 1, 2.5);
    const vp = pg.getViewport({ scale: escala * dpr });
    const cv = document.createElement('canvas'); cv.width = vp.width; cv.height = vp.height;
    cv.style.width = vp.width / dpr + 'px'; cv.style.height = vp.height / dpr + 'px';
    P.appendChild(cv);
    await pg.render({ canvasContext: cv.getContext('2d'), viewport: vp }).promise;
  }
}
$('#leitor-fechar').addEventListener('click', () => { $('#leitor').hidden = true; $('#leitor-paginas').innerHTML = ''; docAtual = null; });
$('#leitor-mais').addEventListener('click', () => { if (docAtual) { zoom = Math.min(zoom * 1.35, 4); desenhaPdf(); } else $$('#leitor-paginas img').forEach((i) => { i.style.width = (parseFloat(i.style.width) || 100) * 1.35 + '%'; }); });
$('#leitor-menos').addEventListener('click', () => { if (docAtual) { zoom = Math.max(zoom / 1.35, 0.5); desenhaPdf(); } else $$('#leitor-paginas img').forEach((i) => { i.style.width = Math.max(40, (parseFloat(i.style.width) || 100) / 1.35) + '%'; }); });

// ------------------------------------------------------------ compartilhar / baixar arquivos gerados
async function compartilhaArquivo(nome, tipo, conteudo) {
  const blob = conteudo instanceof Blob ? conteudo : new Blob([conteudo], { type: tipo });
  const f = new File([blob], nome, { type: tipo });
  if (navigator.canShare && navigator.canShare({ files: [f] })) {
    try { await navigator.share({ files: [f], title: nome }); return; } catch (e) { if (e.name === 'AbortError') return; }
  }
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = nome; document.body.appendChild(a); a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 2000);
}
async function compartilhaTexto(texto, titulo) {
  if (navigator.share) { try { await navigator.share({ text: texto, title: titulo }); return; } catch (e) { if (e.name === 'AbortError') return; } }
  copiar(texto, 'Texto copiado: cole no WhatsApp');
}

// ------------------------------------------------------------ calendário do iPhone (.ics)
/* O app web não consegue tocar alarme sozinho no iPhone fechado. Por isso cada rotina pode ir para o
   Calendário do iPhone, que avisa na hora certa (e alguns dias antes, quando precisa comprar algo). */
function icsTexto(s) { return String(s || '').replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/[,;]/g, (c) => '\\' + c); }
function montaIcs(eventos) {
  const agora = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');
  const linhas = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//monitor-casa//PT-BR', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH'];
  for (const e of eventos) {
    const d = e.data.replace(/-/g, '');
    linhas.push('BEGIN:VEVENT', `UID:${e.uid}@monitor-casa`, `DTSTAMP:${agora}`,
      `DTSTART:${d}T${e.hora || '0800'}00`, `DURATION:PT30M`, `SUMMARY:${icsTexto(e.titulo)}`);
    if (e.descricao) linhas.push(`DESCRIPTION:${icsTexto(e.descricao)}`);
    if (e.rrule) linhas.push(`RRULE:${e.rrule}`);
    linhas.push('BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${icsTexto(e.titulo)}`, 'TRIGGER:PT0M', 'END:VALARM');
    if (e.antes) linhas.push('BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${icsTexto(e.textoAntes || 'Comprar: ' + e.titulo)}`, `TRIGGER:-P${e.antes}D`, 'END:VALARM');
    linhas.push('END:VEVENT');
  }
  linhas.push('END:VCALENDAR');
  return linhas.join('\r\n');
}

// ------------------------------------------------------------ tema claro / escuro
const IC_LUA = '<svg viewBox="0 0 24 24"><path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5Z"/></svg>';
const IC_SOL = '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4"/></svg>';
const escuroAgora = () => document.documentElement.dataset.tema ? document.documentElement.dataset.tema === 'escuro' : matchMedia('(prefers-color-scheme: dark)').matches;
function mostraTema() {
  const e = escuroAgora();
  $('#btn-tema').innerHTML = e ? IC_SOL : IC_LUA;
  $('#cor-tema').setAttribute('content', e ? '#111113' : '#ffffff');
}
$('#btn-tema').addEventListener('click', () => {
  const novo = escuroAgora() ? 'claro' : 'escuro';
  document.documentElement.dataset.tema = novo; try { localStorage.setItem('mc-tema', novo); } catch {}
  mostraTema();
});
matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change', mostraTema);

// ------------------------------------------------------------ faixa de baixo do iPhone (igual ao monitor-argiminas)
function medeCSS(prop) {
  const d = document.createElement('div');
  d.style.cssText = `position:fixed;left:0;top:0;width:1px;height:${prop};pointer-events:none;visibility:hidden`;
  document.body.appendChild(d); const v = d.getBoundingClientRect().height; d.remove(); return v;
}
function ajustaTela() {
  const app = navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;
  const deitado = innerWidth > innerHeight;
  const largTela = deitado ? Math.max(screen.width, screen.height) : Math.min(screen.width, screen.height);
  const altTela = deitado ? Math.min(screen.width, screen.height) : Math.max(screen.width, screen.height);
  const altJanela = Math.round(Math.min(innerHeight, document.documentElement.clientHeight || innerHeight, medeCSS('100%') || innerHeight));
  const sobra = altTela - altJanela;
  const falta = app && Math.abs(innerWidth - largTela) <= 2 && sobra > 8 && sobra <= 160 ? sobra : 0;
  document.documentElement.style.setProperty('--falta', falta + 'px');
  document.documentElement.style.setProperty('--topo', Math.round($('#topo').getBoundingClientRect().height) + 'px');
}
addEventListener('resize', () => setTimeout(ajustaTela, 50));
addEventListener('orientationchange', () => setTimeout(ajustaTela, 300));
