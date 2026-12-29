/**
 * Portal de Produtividade e Custos · Unigás — backend (Google Apps Script).
 *
 * Banco de dados: a planilha à qual este script está vinculado.
 * Imagens: pasta no Google Drive (criada pelo setup()).
 *
 * Abas:
 *   Config        chave | valor
 *   Usuarios      id | nome | email | perfil | contratos | salt | hash | ativo | foto | criado_em | ultimo_acesso
 *   Sessoes       token | usuario_id | criado_em | expira_em
 *   Custos        id | gasista | contrato | inicio | fim | salario | combustivel | pedagio | outras | meta | atualizado_em | atualizado_por
 *   Municipios    cidade | uf | lat | lng | atualizado_em
 *   Gasistas      nome | contrato | foto_id | observacao | atualizado_em
 *   Anexos        id | gasista | arquivo_id | nome | mime | descricao | criado_em | criado_por
 *   Importacoes   id | data | usuario | tipo | arquivo | linhas | novas | atualizadas | ignoradas | de | ate
 *   Precos        id | tipo | contrato | valor | inicio | fim | atualizado_em | atualizado_por   (valor pago pela Comgás por tipo de serviço)
 *   N_AAAA_MM     notas do mês (uma aba por mês): nota | data | status | tipo | cidade | gasista | seguimento | motivo | contrato | importado_em | lote | servicos
 */

var TZ = 'America/Sao_Paulo';
var CONTRATOS = ['INTERIOR', 'VALE'];
/** Áreas do portal. Cada usuário vê só as áreas dele (admin geral vê todas). */
var AREAS = ['PRODUTIVIDADE', 'HABITADO', 'COMERCIO', 'CASAS'];
/** Perfis dentro da área Habitado. */
var PERFIS_HAB = ['ADMIN', 'COORDENACAO', 'SUPERVISOR', 'ADMINISTRATIVO', 'ENCARREGADO', 'LIGACAO', 'INSTALADOR'];
var COLS_NOTA = ['nota', 'data', 'status', 'tipo', 'cidade', 'gasista', 'seguimento', 'motivo', 'contrato', 'importado_em', 'lote', 'servicos'];
var ESQUEMA = {
  Config: ['chave', 'valor'],
  Usuarios: ['id', 'nome', 'email', 'perfil', 'contratos', 'salt', 'hash', 'ativo', 'foto', 'criado_em', 'ultimo_acesso', 'areas', 'perfil_hab', 'encarregado'],
  Sessoes: ['token', 'usuario_id', 'criado_em', 'expira_em'],
  Custos: ['id', 'gasista', 'contrato', 'inicio', 'fim', 'salario', 'combustivel', 'pedagio', 'outras', 'meta', 'atualizado_em', 'atualizado_por'],
  Municipios: ['cidade', 'uf', 'lat', 'lng', 'atualizado_em'],
  Gasistas: ['nome', 'contrato', 'foto_id', 'observacao', 'atualizado_em'],
  Anexos: ['id', 'gasista', 'arquivo_id', 'nome', 'mime', 'descricao', 'criado_em', 'criado_por'],
  Importacoes: ['id', 'data', 'usuario', 'tipo', 'arquivo', 'linhas', 'novas', 'atualizadas', 'ignoradas', 'de', 'ate'],
  Precos: ['id', 'tipo', 'contrato', 'valor', 'inicio', 'fim', 'atualizado_em', 'atualizado_por', 'cod', 'base'],
  Frota: ['k', 'tipo', 'placa', 'pessoa', 'dia', 'ate', 'valor', 'valor2', 'valor3', 'importado_em'],
  Placas: ['id', 'placa', 'gasista', 'inicio', 'fim', 'obs', 'atualizado_em', 'atualizado_por'],
};
var CONFIG_PADRAO = {
  nome_portal: 'Produtividade e Custos',
  ciclo_dia: '16',
  uf_padrao: 'SP',
  email_suporte: '',
  meta_nexec_pct: '15',
  drive_pasta_id: '',
  data_min: '',
  data_max: '',
  ultima_importacao: '',
  versao_dados: '1',
};

/** Memória da execução atual (cada chamada ao Web App é uma execução nova). */
var _memo = {};

// ---------------------------------------------------------------- respostas

function Erro_(mensagem, code) {
  var e = new Error(mensagem);
  e.code = code || 'ERRO';
  return e;
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

// ---------------------------------------------------------------- planilha

function ss_() {
  if (!_memo.ss) _memo.ss = SpreadsheetApp.getActiveSpreadsheet();
  return _memo.ss;
}

function aba_(nome, cabecalho) {
  var sh = ss_().getSheetByName(nome);
  if (!sh && cabecalho) {
    sh = ss_().insertSheet(nome);
    sh.getRange(1, 1, 1, cabecalho.length).setValues([cabecalho]).setFontWeight('bold');
    sh.setFrozenRows(1);
  }
  return sh;
}

/** Lê uma aba inteira como lista de objetos (com memória na execução). */
function lerTabela_(nome, semMemo) {
  if (!semMemo && _memo['t:' + nome]) return _memo['t:' + nome];
  var cab = ESQUEMA[nome];
  var sh = aba_(nome, cab);
  if (sh.getLastColumn() < cab.length) sh.getRange(1, 1, 1, cab.length).setValues([cab]).setFontWeight('bold');
  var n = sh.getLastRow();
  var linhas = [];
  if (n > 1) {
    var vals = sh.getRange(2, 1, n - 1, cab.length).getValues();
    for (var i = 0; i < vals.length; i++) {
      var o = {};
      for (var j = 0; j < cab.length; j++) o[cab[j]] = vals[i][j];
      if (cab[0] && String(o[cab[0]]) === '') continue;
      linhas.push(o);
    }
  }
  var t = { nome: nome, sh: sh, cab: cab, linhas: linhas };
  _memo['t:' + nome] = t;
  return t;
}

/** Regrava a aba inteira a partir de t.linhas. */
function gravarTabela_(t) {
  var sh = t.sh, cab = t.cab;
  var antigas = sh.getLastRow();
  var vals = t.linhas.map(function (o) {
    return cab.map(function (c) {
      var v = o[c];
      return v === undefined || v === null ? '' : v;
    });
  });
  if (vals.length) sh.getRange(2, 1, vals.length, cab.length).setValues(vals);
  if (antigas - 1 > vals.length) sh.getRange(vals.length + 2, 1, antigas - 1 - vals.length, cab.length).clearContent();
  _memo['t:' + t.nome] = t;
}

// ---------------------------------------------------------------- config

function config_() {
  if (_memo.config) return _memo.config;
  var c = {};
  Object.keys(CONFIG_PADRAO).forEach(function (k) { c[k] = CONFIG_PADRAO[k]; });
  // a planilha converte "2026-11-26" em data: volta para texto AAAA-MM-DD
  lerTabela_('Config').linhas.forEach(function (r) { c[String(r.chave)] = Object.prototype.toString.call(r.valor) === '[object Date]' ? iso_(r.valor) : String(r.valor); });
  _memo.config = c;
  return c;
}

function salvarConfig_(mudancas) {
  var t = lerTabela_('Config', true);
  Object.keys(mudancas).forEach(function (k) {
    var r = t.linhas.filter(function (x) { return x.chave === k; })[0];
    if (r) r.valor = String(mudancas[k]);
    else t.linhas.push({ chave: k, valor: String(mudancas[k]) });
  });
  gravarTabela_(t);
  _memo.config = null;
}

function configPublica_() {
  var c = config_();
  var ult = null;
  try { ult = c.ultima_importacao ? JSON.parse(c.ultima_importacao) : null; } catch (e) { ult = null; }
  return {
    nomePortal: c.nome_portal,
    cicloDia: Number(c.ciclo_dia) || 16,
    ufPadrao: c.uf_padrao || 'SP',
    emailSuporte: c.email_suporte,
    metaNexecPct: Number(c.meta_nexec_pct) || 15,
    dataMin: c.data_min || null,
    dataMax: c.data_max || null,
    ultimaImportacao: ult,
    versaoDados: c.versao_dados,
  };
}

// ---------------------------------------------------------------- utilidades

function agoraIso_() {
  return Utilities.formatDate(new Date(), TZ, "yyyy-MM-dd'T'HH:mm:ss");
}

function hojeIso_() {
  return Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd');
}

/** Converte Date, "2026-11-26", "26/11/2026" ou número de série do Excel em "AAAA-MM-DD". */
function iso_(v) {
  if (v === null || v === undefined || v === '') return '';
  if (Object.prototype.toString.call(v) === '[object Date]') return isNaN(v.getTime()) ? '' : Utilities.formatDate(v, TZ, 'yyyy-MM-dd');
  var s = String(v).trim().replace(/^'/, '');
  var m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (m) return m[1] + '-' + ('0' + m[2]).slice(-2) + '-' + ('0' + m[3]).slice(-2);
  m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2,4})/);
  if (m) {
    var a = Number(m[3]) < 100 ? 2000 + Number(m[3]) : Number(m[3]);
    return a + '-' + ('0' + m[2]).slice(-2) + '-' + ('0' + m[1]).slice(-2);
  }
  return '';
}

function texto_(v) {
  if (v === null || v === undefined) return '';
  if (Object.prototype.toString.call(v) === '[object Date]') return iso_(v);
  return String(v).replace(/^'/, '').trim();
}

function num_(v) {
  if (typeof v === 'number') return v;
  var s = String(v || '').replace(/R\$|\s/g, '');
  if (!s) return 0;
  if (s.indexOf(',') >= 0) s = s.replace(/\./g, '').replace(',', '.');
  var n = parseFloat(s);
  return isFinite(n) ? n : 0;
}

function uuid_() {
  return Utilities.getUuid().replace(/-/g, '').slice(0, 16);
}

function normalizar_(s) {
  return String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase().replace(/[^A-Z0-9]+/g, ' ').trim();
}

function contratoValido_(c) {
  c = String(c || '').toUpperCase();
  if (c.indexOf('VALE') >= 0) return 'VALE';
  if (c.indexOf('INT') >= 0) return 'INTERIOR';
  return '';
}

/** Lista "N_AAAA_MM" entre duas datas. */
function abasDoPeriodo_(de, ate) {
  var out = [];
  var y = Number(de.slice(0, 4)), m = Number(de.slice(5, 7));
  var y2 = Number(ate.slice(0, 4)), m2 = Number(ate.slice(5, 7));
  var guarda = 0;
  while ((y < y2 || (y === y2 && m <= m2)) && guarda++ < 240) {
    out.push('N_' + y + '_' + ('0' + m).slice(-2));
    m++;
    if (m > 12) { m = 1; y++; }
  }
  return out;
}

function somarMeses_(iso, n) {
  var y = Number(iso.slice(0, 4)), m = Number(iso.slice(5, 7)) - 1 + n;
  y += Math.floor(m / 12);
  m = ((m % 12) + 12) % 12;
  return y + '-' + ('0' + (m + 1)).slice(-2) + '-01';
}

function abaDaData_(iso) {
  return 'N_' + iso.slice(0, 4) + '_' + iso.slice(5, 7);
}

/** Incrementa a versão dos dados: invalida os caches das abas de notas. */
function novaVersaoDados_() {
  var v = String(Number(config_().versao_dados || 1) + 1);
  salvarConfig_({ versao_dados: v });
  return v;
}

// ---------------------------------------------------------------- cache em pedaços (limite de 100 KB por chave)

function cacheLer_(chave) {
  try {
    var c = CacheService.getScriptCache();
    var n = c.get(chave + ':n');
    if (!n) return null;
    var partes = [];
    for (var i = 0; i < Number(n); i++) {
      var p = c.get(chave + ':' + i);
      if (p === null) return null;
      partes.push(p);
    }
    return JSON.parse(partes.join(''));
  } catch (e) {
    return null;
  }
}

function cacheGravar_(chave, obj, segundos) {
  try {
    var s = JSON.stringify(obj);
    var c = CacheService.getScriptCache();
    var tam = 90000, n = Math.ceil(s.length / tam);
    if (n > 60) return;
    for (var i = 0; i < n; i++) c.put(chave + ':' + i, s.slice(i * tam, (i + 1) * tam), segundos || 21600);
    c.put(chave + ':n', String(n), segundos || 21600);
  } catch (e) {
    /* cache é só otimização */
  }
}
