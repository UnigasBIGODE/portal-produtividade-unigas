/**
 * Notas (uma aba por mês), custos, municípios, gasistas e imagens no Drive.
 */

// ---------------------------------------------------------------- leitura das notas

/** Linhas de uma aba mensal, já normalizadas (com cache por versão dos dados). */
function notasDaAba_(nome) {
  var chave = 'aba:' + nome + ':' + config_().versao_dados;
  if (_memo[chave]) return _memo[chave];
  var cache = cacheLer_(chave);
  if (cache) return (_memo[chave] = cache);
  var sh = ss_().getSheetByName(nome);
  var out = [];
  if (sh && sh.getLastRow() > 1) {
    var vals = sh.getRange(2, 1, sh.getLastRow() - 1, COLS_NOTA.length).getValues();
    for (var i = 0; i < vals.length; i++) {
      var r = vals[i];
      var d = iso_(r[1]);
      if (!d) continue;
      // [nota, data, status(1=NEXEC), tipo, cidade, gasista, seguimento, motivo, contrato]
      out.push([texto_(r[0]), d, String(r[2]) === 'NEXEC' ? 1 : 0, texto_(r[3]), texto_(r[4]), texto_(r[5]), texto_(r[6]), texto_(r[7]), String(r[8]) === 'VALE' ? 1 : 0, texto_(r[11])]);
    }
  }
  cacheGravar_(chave, out);
  _memo[chave] = out;
  return out;
}

/**
 * Notas entre "de" e "ate" (máx. 400 dias por chamada), só dos contratos do usuário,
 * em formato compacto: textos repetidos vão num dicionário.
 */
function acaoDados_(u, p) {
  var de = iso_(p.de), ate = iso_(p.ate);
  if (!de || !ate) throw Erro_('Informe o período (de / até).', 'VALIDACAO');
  if (de > ate) { var x = de; de = ate; ate = x; }
  var dias = Math.round((new Date(ate + 'T12:00:00') - new Date(de + 'T12:00:00')) / 864e5) + 1;
  if (dias > 400) throw Erro_('Escolha um período de até 400 dias.', 'PERIODO_LONGO');
  var permitidos = contratosDe_(u);
  var soInterior = permitidos.length === 1 && permitidos[0] === 'INTERIOR';
  var soVale = permitidos.length === 1 && permitidos[0] === 'VALE';
  var dic = [], idx = {};
  function D(v) {
    var i = idx[v];
    if (i === undefined) { i = dic.length; dic.push(v); idx[v] = i; }
    return i;
  }
  var linhas = [];
  abasDoPeriodo_(de, ate).forEach(function (nome) {
    notasDaAba_(nome).forEach(function (r) {
      if (r[1] < de || r[1] > ate) return;
      if ((soInterior && r[8] === 1) || (soVale && r[8] === 0)) return;
      // [nota, data, contrato, status, tipo, cidade, gasista, seguimento, motivo, servicos]
      linhas.push([r[0], r[1], r[8], r[2], D(r[3]), D(r[4]), D(r[5]), D(r[6]), D(r[7]), D(r[9] || '')]);
    });
  });
  var custos = lerTabela_('Custos').linhas
    .filter(function (c) { return permitidos.indexOf(c.contrato) >= 0 && iso_(c.inicio) <= ate && iso_(c.fim) >= de; })
    .map(custoPublico_);
  return { de: de, ate: ate, dic: dic, linhas: linhas, custos: custos, precos: acaoPrecos_(), geradoEm: agoraIso_(), config: configPublica_() };
}

// ---------------------------------------------------------------- importação de notas

/**
 * Recebe um lote de notas já normalizadas pelo site:
 *   { lote, arquivo, modo: 'mesclar' | 'substituirPeriodo', linhas: [[nota, data, status, tipo, cidade, gasista, seguimento, motivo, contrato]] }
 * Notas com o mesmo número são substituídas (vale a versão mais recente).
 * 'substituirPeriodo': antes de gravar, apaga as notas já existentes nas mesmas datas e contratos do arquivo.
 */
function acaoImportarNotas_(u, p) {
  var lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    var porAba = {};
    var ignoradas = 0;
    (p.linhas || []).forEach(function (r) {
      var d = iso_(r[1]);
      var st = String(r[2] || '').toUpperCase();
      var c = contratoValido_(r[8]);
      if (!d || (st !== 'EXEC' && st !== 'NEXEC') || !c || !texto_(r[5])) { ignoradas++; return; }
      var aba = abaDaData_(d);
      (porAba[aba] = porAba[aba] || []).push([texto_(r[0]), d, st, texto_(r[3]).toUpperCase(), texto_(r[4]).toUpperCase(), texto_(r[5]).toUpperCase(), texto_(r[6]).toUpperCase(), texto_(r[7]), c, r[9] === undefined || r[9] === null ? undefined : String(r[9]).slice(0, 45000)]);
    });
    var novas = 0, atualizadas = 0, removidas = 0, agora = agoraIso_(), lote = String(p.lote || uuid_());
    var datasCtr = {};
    if (p.modo === 'substituirPeriodo' && p.primeiro) {
      // o site manda, no 1º lote, todas as datas/contratos do arquivo
      (p.datasContratos || []).forEach(function (k) { datasCtr[k] = true; });
    }
    var dMin = '', dMax = '';
    // nota que mudou de mês: tira a versão antiga das abas vizinhas (até 3 meses antes/depois)
    var destino = {}, bMin = '', bMax = '', movidas = 0;
    Object.keys(porAba).forEach(function (aba) {
      porAba[aba].forEach(function (r) {
        if (r[0]) destino[r[0]] = aba;
        if (!bMin || r[1] < bMin) bMin = r[1];
        if (!bMax || r[1] > bMax) bMax = r[1];
      });
    });
    if (bMin && Object.keys(destino).length) {
      abasDoPeriodo_(somarMeses_(bMin, -3), somarMeses_(bMax, 3)).forEach(function (nome) {
        var sh = ss_().getSheetByName(nome);
        if (!sh || sh.getLastRow() < 2) return;
        var n = sh.getLastRow();
        var atuais = sh.getRange(2, 1, n - 1, COLS_NOTA.length).getValues();
        var ficam = atuais.filter(function (r) { var k = texto_(r[0]); return !(k && destino[k] && destino[k] !== nome); });
        if (ficam.length === atuais.length) return;
        movidas += atuais.length - ficam.length;
        ficam = ficam.map(function (r) { var x = r.slice(); x[0] = "'" + texto_(x[0]); x[1] = "'" + iso_(x[1]); return x; });
        if (ficam.length) sh.getRange(2, 1, ficam.length, COLS_NOTA.length).setValues(ficam);
        sh.getRange(ficam.length + 2, 1, n - 1 - ficam.length, COLS_NOTA.length).clearContent();
      });
    }
    Object.keys(porAba).forEach(function (nome) {
      var sh = aba_(nome, COLS_NOTA);
      var n = sh.getLastRow();
      var atuais = n > 1 ? sh.getRange(2, 1, n - 1, COLS_NOTA.length).getValues() : [];
      if (Object.keys(datasCtr).length) {
        var antes = atuais.length;
        atuais = atuais.filter(function (r) { return !datasCtr[iso_(r[1]) + '|' + r[8]]; });
        removidas += antes - atuais.length;
      }
      var pos = {};
      atuais.forEach(function (r, i) { var k = texto_(r[0]); if (k) pos[k] = i; });
      porAba[nome].forEach(function (r) {
        var linha = ["'" + r[0], "'" + r[1], r[2], r[3], r[4], r[5], r[6], r[7], r[8], agora, lote, r[9] === undefined || r[9] === null ? '' : String(r[9])];
        // sem a aba de serviços no arquivo, mantém os serviços já gravados da nota
        if ((r[9] === undefined || r[9] === null) && r[0] && pos[r[0]] !== undefined) linha[11] = atuais[pos[r[0]]][11] || '';
        if (!dMin || r[1] < dMin) dMin = r[1];
        if (!dMax || r[1] > dMax) dMax = r[1];
        if (r[0] && pos[r[0]] !== undefined) { atuais[pos[r[0]]] = linha; atualizadas++; }
        else { if (r[0]) pos[r[0]] = atuais.length; atuais.push(linha); novas++; }
      });
      // mantém nota e data como texto ao regravar
      atuais = atuais.map(function (r) {
        var a = r.slice();
        if (String(a[0]).charAt(0) !== "'") a[0] = "'" + texto_(a[0]);
        if (String(a[1]).charAt(0) !== "'") a[1] = "'" + iso_(a[1]);
        return a;
      });
      if (atuais.length) sh.getRange(2, 1, atuais.length, COLS_NOTA.length).setValues(atuais);
      if (n - 1 > atuais.length) sh.getRange(atuais.length + 2, 1, n - 1 - atuais.length, COLS_NOTA.length).clearContent();
    });
    // as datas apagadas que caíram em abas sem notas novas no lote
    if (Object.keys(datasCtr).length) {
      var abasDatas = {};
      Object.keys(datasCtr).forEach(function (k) { abasDatas[abaDaData_(k.split('|')[0])] = true; });
      Object.keys(abasDatas).forEach(function (nome) {
        if (porAba[nome]) return;
        var sh = ss_().getSheetByName(nome);
        if (!sh || sh.getLastRow() < 2) return;
        var n = sh.getLastRow();
        var atuais = sh.getRange(2, 1, n - 1, COLS_NOTA.length).getValues();
        var ficam = atuais.filter(function (r) { return !datasCtr[iso_(r[1]) + '|' + r[8]]; }).map(function (r) {
          var a = r.slice(); a[0] = "'" + texto_(a[0]); a[1] = "'" + iso_(a[1]); return a;
        });
        removidas += atuais.length - ficam.length;
        if (ficam.length) sh.getRange(2, 1, ficam.length, COLS_NOTA.length).setValues(ficam);
        sh.getRange(ficam.length + 2, 1, n - 1 - ficam.length, COLS_NOTA.length).clearContent();
      });
    }
    novas -= movidas;
    atualizadas += movidas;
    var c = config_(), m = { versao_dados: String(Number(c.versao_dados || 1) + 1) };
    if (dMin && (!c.data_min || dMin < c.data_min)) m.data_min = dMin;
    if (dMax && (!c.data_max || dMax > c.data_max)) m.data_max = dMax;
    salvarConfig_(m);
    return { novas: novas, atualizadas: atualizadas, ignoradas: ignoradas, removidas: removidas, de: dMin, ate: dMax };
  } finally {
    lock.releaseLock();
  }
}

function acaoExcluirNotasPeriodo_(u, p) {
  var de = iso_(p.de), ate = iso_(p.ate);
  if (!de || !ate) throw Erro_('Informe o período.', 'VALIDACAO');
  var contratos = (p.contratos && p.contratos.length ? p.contratos : CONTRATOS).map(contratoValido_);
  var removidas = 0;
  abasDoPeriodo_(de, ate).forEach(function (nome) {
    var sh = ss_().getSheetByName(nome);
    if (!sh || sh.getLastRow() < 2) return;
    var n = sh.getLastRow();
    var atuais = sh.getRange(2, 1, n - 1, COLS_NOTA.length).getValues();
    var ficam = atuais.filter(function (r) { var d = iso_(r[1]); return !(d >= de && d <= ate && contratos.indexOf(String(r[8])) >= 0); }).map(function (r) {
      var a = r.slice(); a[0] = "'" + texto_(a[0]); a[1] = "'" + iso_(a[1]); return a;
    });
    removidas += atuais.length - ficam.length;
    if (ficam.length) sh.getRange(2, 1, ficam.length, COLS_NOTA.length).setValues(ficam);
    if (n - 1 > ficam.length) sh.getRange(ficam.length + 2, 1, n - 1 - ficam.length, COLS_NOTA.length).clearContent();
  });
  novaVersaoDados_();
  registrar_(u, 'exclusão', 'Notas de ' + de + ' a ' + ate + ' (' + contratos.join(', ') + ')', removidas, 0, 0, 0, de, ate);
  return { removidas: removidas };
}

function registrar_(u, tipo, arquivo, linhas, novas, atualizadas, ignoradas, de, ate) {
  var t = lerTabela_('Importacoes', true);
  t.linhas.unshift({ id: uuid_(), data: agoraIso_(), usuario: u.nome, tipo: tipo, arquivo: arquivo, linhas: linhas, novas: novas, atualizadas: atualizadas, ignoradas: ignoradas, de: de || '', ate: ate || '' });
  t.linhas = t.linhas.slice(0, 500);
  gravarTabela_(t);
}

function acaoRegistrarImportacao_(u, p) {
  registrar_(u, p.tipo || 'notas', String(p.arquivo || ''), Number(p.linhas) || 0, Number(p.novas) || 0, Number(p.atualizadas) || 0, Number(p.ignoradas) || 0, p.de, p.ate);
  var resumo = { data: agoraIso_(), arquivo: String(p.arquivo || ''), tipo: p.tipo || 'notas', novas: Number(p.novas) || 0, atualizadas: Number(p.atualizadas) || 0, por: u.nome };
  salvarConfig_({ ultima_importacao: JSON.stringify(resumo) });
  return configPublica_();
}

function acaoImportacoes_() {
  return lerTabela_('Importacoes').linhas.map(function (r) {
    return { id: r.id, data: texto_(r.data), usuario: r.usuario, tipo: r.tipo, arquivo: r.arquivo, linhas: Number(r.linhas) || 0, novas: Number(r.novas) || 0, atualizadas: Number(r.atualizadas) || 0, ignoradas: Number(r.ignoradas) || 0, de: iso_(r.de), ate: iso_(r.ate) };
  });
}

// ---------------------------------------------------------------- custos

function custoPublico_(c) {
  return { id: c.id, gasista: c.gasista, contrato: c.contrato, inicio: iso_(c.inicio), fim: iso_(c.fim), salario: num_(c.salario), combustivel: num_(c.combustivel), pedagio: num_(c.pedagio), outras: num_(c.outras), meta: num_(c.meta), atualizado_em: texto_(c.atualizado_em), atualizado_por: c.atualizado_por || '' };
}

function acaoCustos_(u) {
  var permitidos = contratosDe_(u);
  return lerTabela_('Custos').linhas.filter(function (c) { return permitidos.indexOf(c.contrato) >= 0; }).map(custoPublico_);
}

function validarCusto_(c) {
  var r = {
    gasista: texto_(c.gasista).toUpperCase(),
    contrato: contratoValido_(c.contrato),
    inicio: iso_(c.inicio),
    fim: iso_(c.fim),
    salario: num_(c.salario), combustivel: num_(c.combustivel), pedagio: num_(c.pedagio), outras: num_(c.outras), meta: num_(c.meta),
  };
  if (!r.gasista || !r.contrato || !r.inicio || !r.fim) throw Erro_('Cada custo precisa de gasista, contrato, início e fim.', 'VALIDACAO');
  if (r.inicio > r.fim) { var x = r.inicio; r.inicio = r.fim; r.fim = x; }
  return r;
}

/** Edição pela tela de custos: { salvar: [custo], excluir: [id] } */
function acaoSalvarCustos_(u, p) {
  var t = lerTabela_('Custos', true), agora = agoraIso_();
  var excluir = {};
  (p.excluir || []).forEach(function (id) { excluir[id] = true; });
  t.linhas = t.linhas.filter(function (c) { return !excluir[c.id]; });
  (p.salvar || []).forEach(function (c) {
    var v = validarCusto_(c);
    var alvo = c.id ? t.linhas.filter(function (x) { return x.id === c.id; })[0] : null;
    if (!alvo) { alvo = { id: c.id || uuid_() }; t.linhas.push(alvo); }
    Object.keys(v).forEach(function (k) { alvo[k] = k === 'inicio' || k === 'fim' ? "'" + v[k] : v[k]; });
    alvo.atualizado_em = agora;
    alvo.atualizado_por = u.nome;
  });
  t.linhas.forEach(function (c) { c.inicio = "'" + iso_(c.inicio); c.fim = "'" + iso_(c.fim); });
  gravarTabela_(t);
  _memo['t:Custos'] = null;
  return acaoCustos_(u);
}

/** Importação de planilha de custos: substitui o lançamento com o mesmo gasista + contrato + início + fim. */
function acaoImportarCustos_(u, p) {
  var t = lerTabela_('Custos', true), agora = agoraIso_(), novas = 0, atualizadas = 0, ignoradas = 0;
  var pos = {};
  t.linhas.forEach(function (c, i) { pos[[c.gasista, c.contrato, iso_(c.inicio), iso_(c.fim)].join('|')] = i; });
  (p.linhas || []).forEach(function (c) {
    var v;
    try { v = validarCusto_(c); } catch (e) { ignoradas++; return; }
    var k = [v.gasista, v.contrato, v.inicio, v.fim].join('|');
    var alvo;
    if (pos[k] !== undefined) { alvo = t.linhas[pos[k]]; atualizadas++; }
    else { alvo = { id: uuid_() }; pos[k] = t.linhas.length; t.linhas.push(alvo); novas++; }
    Object.keys(v).forEach(function (kk) { alvo[kk] = v[kk]; });
    alvo.atualizado_em = agora;
    alvo.atualizado_por = u.nome;
  });
  t.linhas.forEach(function (c) { c.inicio = "'" + iso_(c.inicio); c.fim = "'" + iso_(c.fim); });
  gravarTabela_(t);
  return { novas: novas, atualizadas: atualizadas, ignoradas: ignoradas };
}

// ---------------------------------------------------------------- municípios (coordenadas manuais)

function acaoMunicipios_() {
  return lerTabela_('Municipios').linhas.map(function (m) {
    return { cidade: texto_(m.cidade).toUpperCase(), uf: texto_(m.uf).toUpperCase(), lat: num_(m.lat), lng: num_(m.lng) };
  });
}

function acaoSalvarMunicipios_(u, p) {
  var t = lerTabela_('Municipios', true), agora = agoraIso_();
  (p.itens || []).forEach(function (m) {
    var cidade = texto_(m.cidade).toUpperCase();
    if (!cidade) return;
    var alvo = t.linhas.filter(function (x) { return normalizar_(x.cidade) === normalizar_(cidade); })[0];
    if (m.remover) { t.linhas = t.linhas.filter(function (x) { return x !== alvo; }); return; }
    var lat = num_(m.lat), lng = num_(m.lng);
    if (!(lat >= -34 && lat <= 6 && lng >= -75 && lng <= -28)) throw Erro_('Coordenada fora do Brasil para ' + cidade + '.', 'VALIDACAO');
    if (!alvo) { alvo = { cidade: cidade }; t.linhas.push(alvo); }
    alvo.uf = texto_(m.uf || config_().uf_padrao).toUpperCase();
    alvo.lat = lat; alvo.lng = lng; alvo.atualizado_em = agora;
  });
  gravarTabela_(t);
  return acaoMunicipios_();
}

// ---------------------------------------------------------------- gasistas, fotos e anexos (Drive)

function pastaImagens_() {
  var id = config_().drive_pasta_id;
  if (id) {
    try {
      var f = DriveApp.getFolderById(id);
      if (!f.isTrashed()) return f;
    } catch (e) { /* recria abaixo */ }
  }
  var pasta = DriveApp.createFolder('Portal Produtividade Unigás – Imagens');
  salvarConfig_({ drive_pasta_id: pasta.getId() });
  return pasta;
}

function acaoGasistas_(u) {
  var permitidos = contratosDe_(u);
  var anexos = lerTabela_('Anexos').linhas;
  return lerTabela_('Gasistas').linhas
    .filter(function (g) { return !g.contrato || permitidos.indexOf(String(g.contrato)) >= 0; })
    .map(function (g) {
      var foto = '';
      if (g.foto_id) {
        var ch = 'foto:' + g.foto_id, c = CacheService.getScriptCache().get(ch);
        if (c) foto = c;
        else {
          try {
            var b = DriveApp.getFileById(String(g.foto_id)).getBlob();
            foto = 'data:' + b.getContentType() + ';base64,' + Utilities.base64Encode(b.getBytes());
            if (foto.length < 95000) CacheService.getScriptCache().put(ch, foto, 21600);
          } catch (e) { foto = ''; }
        }
      }
      return { nome: g.nome, contrato: g.contrato || '', foto: foto || undefined, observacao: g.observacao || '', anexos: anexos.filter(function (a) { return a.gasista === g.nome; }).length };
    });
}

function acaoSalvarGasista_(u, p) {
  var nome = texto_(p.nome).toUpperCase();
  if (!nome) throw Erro_('Informe o gasista.', 'VALIDACAO');
  var t = lerTabela_('Gasistas', true);
  var g = t.linhas.filter(function (x) { return x.nome === nome; })[0];
  if (!g) { g = { nome: nome }; t.linhas.push(g); }
  if (p.contrato !== undefined) g.contrato = contratoValido_(p.contrato);
  if (p.observacao !== undefined) g.observacao = String(p.observacao).slice(0, 500);
  if (p.removerFoto && g.foto_id) {
    try { DriveApp.getFileById(String(g.foto_id)).setTrashed(true); } catch (e) { /* já removida */ }
    g.foto_id = '';
  }
  if (p.fotoBase64) {
    var bytes = Utilities.base64Decode(String(p.fotoBase64));
    if (bytes.length > 400000) throw Erro_('A foto está grande demais (máx. 400 KB).', 'VALIDACAO');
    var blob = Utilities.newBlob(bytes, p.mime || 'image/jpeg', 'gasista_' + normalizar_(nome).replace(/ /g, '_') + '.jpg');
    if (g.foto_id) { try { DriveApp.getFileById(String(g.foto_id)).setTrashed(true); } catch (e) { /* ignora */ } }
    g.foto_id = pastaImagens_().createFile(blob).getId();
  }
  g.atualizado_em = agoraIso_();
  gravarTabela_(t);
  return acaoGasistas_(u);
}

function acaoAnexos_(u, p) {
  var nome = texto_(p.gasista).toUpperCase();
  return lerTabela_('Anexos').linhas
    .filter(function (a) { return !nome || a.gasista === nome; })
    .map(function (a) { return { id: a.id, gasista: a.gasista, nome: a.nome, mime: a.mime, descricao: a.descricao, criado_em: texto_(a.criado_em), criado_por: a.criado_por }; });
}

function acaoEnviarAnexo_(u, p) {
  var nome = texto_(p.gasista).toUpperCase();
  if (!nome || !p.base64) throw Erro_('Informe o gasista e o arquivo.', 'VALIDACAO');
  var mime = String(p.mime || 'application/octet-stream');
  if (!/^image\/|^application\/pdf$/.test(mime)) throw Erro_('Envie imagens ou PDF.', 'VALIDACAO');
  var bytes = Utilities.base64Decode(String(p.base64));
  if (bytes.length > 8 * 1024 * 1024) throw Erro_('Arquivo maior que 8 MB.', 'VALIDACAO');
  var arq = pastaImagens_().createFile(Utilities.newBlob(bytes, mime, String(p.nome || 'anexo')));
  var t = lerTabela_('Anexos', true);
  t.linhas.unshift({ id: uuid_(), gasista: nome, arquivo_id: arq.getId(), nome: String(p.nome || 'anexo'), mime: mime, descricao: String(p.descricao || '').slice(0, 300), criado_em: agoraIso_(), criado_por: u.nome });
  gravarTabela_(t);
  return acaoAnexos_(u, { gasista: nome });
}

function acaoAnexoBaixar_(u, p) {
  var a = lerTabela_('Anexos').linhas.filter(function (x) { return x.id === p.id; })[0];
  if (!a) throw Erro_('Anexo não encontrado.', 'NAO_ENCONTRADA');
  var b = DriveApp.getFileById(String(a.arquivo_id)).getBlob();
  return { nome: a.nome, mime: a.mime, base64: Utilities.base64Encode(b.getBytes()) };
}

function acaoExcluirAnexo_(u, p) {
  var t = lerTabela_('Anexos', true);
  var a = t.linhas.filter(function (x) { return x.id === p.id; })[0];
  if (!a) return acaoAnexos_(u, {});
  try { DriveApp.getFileById(String(a.arquivo_id)).setTrashed(true); } catch (e) { /* já removido */ }
  t.linhas = t.linhas.filter(function (x) { return x.id !== p.id; });
  gravarTabela_(t);
  return acaoAnexos_(u, { gasista: a.gasista });
}


// ---------------------------------------------------------------- tabela de preços da Comgás (por tipo de serviço)

function precoPublico_(p) {
  return { id: p.id, tipo: texto_(p.tipo).toUpperCase(), contrato: contratoValido_(p.contrato), valor: num_(p.valor), inicio: iso_(p.inicio), fim: iso_(p.fim), atualizado_em: texto_(p.atualizado_em), atualizado_por: p.atualizado_por || '', cod: texto_(p.cod), base: texto_(p.base) === 'SERVICO' ? 'SERVICO' : 'NOTA' };
}

function acaoPrecos_() {
  return lerTabela_('Precos').linhas.map(precoPublico_);
}

function validarPreco_(p) {
  var r = { tipo: texto_(p.tipo).toUpperCase(), contrato: contratoValido_(p.contrato), valor: num_(p.valor), inicio: iso_(p.inicio), fim: iso_(p.fim), cod: texto_(p.cod), base: texto_(p.base) === 'SERVICO' ? 'SERVICO' : 'NOTA' };
  if (!r.tipo) throw Erro_('Cada preço precisa do tipo de serviço.', 'VALIDACAO');
  if (!(r.valor >= 0)) throw Erro_('Valor inválido para ' + r.tipo + '.', 'VALIDACAO');
  if (r.inicio && r.fim && r.inicio > r.fim) { var x = r.inicio; r.inicio = r.fim; r.fim = x; }
  return r;
}

function gravarPrecos_(t) {
  t.linhas.forEach(function (c) {
    c.inicio = c.inicio ? "'" + iso_(c.inicio) : '';
    c.fim = c.fim ? "'" + iso_(c.fim) : '';
    c.cod = c.cod ? "'" + texto_(c.cod) : '';
  });
  gravarTabela_(t);
  _memo['t:Precos'] = null;
}

/** Edição pela tela de preços: { salvar: [preco], excluir: [id] } */
function acaoSalvarPrecos_(u, p) {
  var t = lerTabela_('Precos', true), agora = agoraIso_();
  var excluir = {};
  (p.excluir || []).forEach(function (id) { excluir[id] = true; });
  t.linhas = t.linhas.filter(function (c) { return !excluir[c.id]; });
  (p.salvar || []).forEach(function (c) {
    var v = validarPreco_(c);
    var alvo = c.id ? t.linhas.filter(function (x) { return x.id === c.id; })[0] : null;
    if (!alvo) { alvo = { id: c.id || uuid_() }; t.linhas.push(alvo); }
    Object.keys(v).forEach(function (k) { alvo[k] = v[k]; });
    alvo.atualizado_em = agora;
    alvo.atualizado_por = u.nome;
  });
  gravarPrecos_(t);
  novaVersaoDados_();
  return acaoPrecos_();
}

/** Planilha de preços: substitui o preço com o mesmo tipo + contrato + início. */
function acaoImportarPrecos_(u, p) {
  var t = lerTabela_('Precos', true), agora = agoraIso_(), novas = 0, atualizadas = 0, ignoradas = 0, pos = {};
  var baseDe = function (c) { return texto_(c.base) === 'SERVICO' ? 'SERVICO' : 'NOTA'; };
  t.linhas.forEach(function (c, i) { pos[[baseDe(c), texto_(c.tipo).toUpperCase(), contratoValido_(c.contrato), iso_(c.inicio)].join('|')] = i; });
  (p.linhas || []).forEach(function (c) {
    var v;
    try { v = validarPreco_(c); } catch (e) { ignoradas++; return; }
    var k = [v.base, v.tipo, v.contrato, v.inicio].join('|'), alvo;
    if (pos[k] !== undefined) { alvo = t.linhas[pos[k]]; atualizadas++; }
    else { alvo = { id: uuid_() }; pos[k] = t.linhas.length; t.linhas.push(alvo); novas++; }
    Object.keys(v).forEach(function (kk) { alvo[kk] = v[kk]; });
    alvo.atualizado_em = agora;
    alvo.atualizado_por = u.nome;
  });
  gravarPrecos_(t);
  novaVersaoDados_();
  return { novas: novas, atualizadas: atualizadas, ignoradas: ignoradas };
}

// ---------------------------------------------------------------- contrato de cada gasista

/**
 * { itens: [{ nome, contrato }], aplicar: true }
 * Grava o contrato no cadastro do gasista e, com "aplicar", corrige as notas
 * e os custos já importados desse gasista.
 */
function acaoSalvarContratosGasistas_(u, p) {
  var lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    var t = lerTabela_('Gasistas', true), mapa = {}, agora = agoraIso_();
    (p.itens || []).forEach(function (it) {
      var nome = texto_(it.nome).toUpperCase(), c = contratoValido_(it.contrato);
      if (!nome || !c) return;
      mapa[nome] = c;
      var g = t.linhas.filter(function (x) { return x.nome === nome; })[0];
      if (!g) { g = { nome: nome }; t.linhas.push(g); }
      g.contrato = c;
      g.atualizado_em = agora;
    });
    gravarTabela_(t);
    var notas = 0, custos = 0;
    if (p.aplicar && Object.keys(mapa).length) {
      ss_().getSheets().forEach(function (sh) {
        if (!/^N_\d{4}_\d{2}$/.test(sh.getName()) || sh.getLastRow() < 2) return;
        var n = sh.getLastRow();
        var vals = sh.getRange(2, 1, n - 1, COLS_NOTA.length).getValues(), mudou = false;
        vals = vals.map(function (r) {
          var a = r.slice(), novo = mapa[texto_(a[5]).toUpperCase()];
          if (novo && String(a[8]) !== novo) { a[8] = novo; notas++; mudou = true; }
          a[0] = "'" + texto_(a[0]);
          a[1] = "'" + iso_(a[1]);
          return a;
        });
        if (mudou) sh.getRange(2, 1, vals.length, COLS_NOTA.length).setValues(vals);
      });
      var tc = lerTabela_('Custos', true);
      tc.linhas.forEach(function (c) {
        var novo = mapa[texto_(c.gasista).toUpperCase()];
        if (novo && c.contrato !== novo) { c.contrato = novo; custos++; }
        c.inicio = "'" + iso_(c.inicio);
        c.fim = "'" + iso_(c.fim);
      });
      if (custos) gravarTabela_(tc);
      novaVersaoDados_();
      registrar_(u, 'contratos', 'Contrato de ' + Object.keys(mapa).length + ' gasistas', notas + custos, 0, notas + custos, 0, '', '');
    }
    return { gasistas: acaoGasistas_(u), notasCorrigidas: notas, custosCorrigidos: custos };
  } finally {
    lock.releaseLock();
  }
}

/* ── Placas: qual gasista estava com cada carro, por período ──────────────── */
function normPlaca_(v) { return texto_(v).toUpperCase().replace(/[^A-Z0-9]/g, ''); }

function acaoPlacas_() {
  return lerTabela_('Placas').linhas.map(function (r) {
    return { id: String(r.id), placa: normPlaca_(r.placa), gasista: texto_(r.gasista), inicio: iso_(r.inicio), fim: iso_(r.fim), obs: texto_(r.obs), atualizado_em: texto_(r.atualizado_em), atualizado_por: texto_(r.atualizado_por) };
  });
}

/**
 * { salvar: [{id?, placa, gasista, inicio, fim?, obs?}], excluir: [id] }
 * Ao lançar uma troca sem fim, o período em aberto da mesma placa é fechado no dia anterior.
 * Recusa períodos sobrepostos da mesma placa.
 */
function acaoSalvarPlacas_(u, p) {
  var t = lerTabela_('Placas', true), agora = agoraIso_();
  var excluir = {};
  (p.excluir || []).forEach(function (id) { excluir[id] = true; });
  t.linhas = t.linhas.filter(function (c) { return !excluir[c.id]; });
  t.linhas.forEach(function (c) { c.placa = normPlaca_(c.placa); c.inicio = iso_(c.inicio); c.fim = iso_(c.fim); });
  var diaAntes = function (d) { return new Date(Date.parse(d + 'T12:00:00Z') - 864e5).toISOString().slice(0, 10); };
  (p.salvar || []).forEach(function (c) {
    var v = { placa: normPlaca_(c.placa), gasista: texto_(c.gasista), inicio: iso_(c.inicio), fim: iso_(c.fim), obs: texto_(c.obs) };
    if (!v.placa) throw Erro_('Informe a placa.', 'VALIDACAO');
    if (!v.gasista) throw Erro_('Informe o gasista da placa ' + v.placa + '.', 'VALIDACAO');
    if (!v.inicio) throw Erro_('Informe a data de início da placa ' + v.placa + '.', 'VALIDACAO');
    if (v.fim && v.fim < v.inicio) throw Erro_('O fim é antes do início (placa ' + v.placa + ').', 'VALIDACAO');
    var alvo = c.id ? t.linhas.filter(function (x) { return x.id === c.id; })[0] : null;
    if (!alvo) {
      // troca de carro: fecha o período em aberto anterior da mesma placa
      t.linhas.forEach(function (x) {
        if (x.placa === v.placa && !x.fim && x.inicio < v.inicio) { x.fim = diaAntes(v.inicio); x.atualizado_em = agora; x.atualizado_por = u.nome; }
      });
      alvo = { id: c.id || uuid_() }; t.linhas.push(alvo);
    }
    Object.keys(v).forEach(function (k) { alvo[k] = v[k]; });
    alvo.atualizado_em = agora; alvo.atualizado_por = u.nome;
  });
  // sobreposição da mesma placa
  var por = {};
  t.linhas.forEach(function (x) { (por[x.placa] = por[x.placa] || []).push(x); });
  Object.keys(por).forEach(function (k) {
    var l = por[k].sort(function (a, b) { return a.inicio < b.inicio ? -1 : 1; });
    for (var i = 1; i < l.length; i++) {
      var fimAnt = l[i - 1].fim || '9999-12-31';
      if (l[i].inicio <= fimAnt) throw Erro_('A placa ' + k + ' ficaria com dois gasistas ao mesmo tempo (' + l[i - 1].gasista + ' e ' + l[i].gasista + ' a partir de ' + l[i].inicio + '). Ajuste as datas.', 'VALIDACAO');
    }
  });
  t.linhas.forEach(function (c) { c.inicio = c.inicio ? "'" + c.inicio : ''; c.fim = c.fim ? "'" + c.fim : ''; c.placa = "'" + c.placa; });
  gravarTabela_(t);
  _memo['t:Placas'] = null;
  return acaoPlacas_();
}

/* ── Frota / MOPS: km (Golfleet), pedágio, combustível e horas extras ─────── */
var TIPOS_FROTA = { KM: 1, PEDAGIO: 1, COMB: 1, HE: 1 };

/** Linhas compactas: [tipo, placa, pessoa, dia, ate, valor, valor2, valor3]. */
function acaoFrota_() {
  return lerTabela_('Frota').linhas.map(function (r) {
    return [texto_(r.tipo), texto_(r.placa), texto_(r.pessoa), iso_(r.dia), iso_(r.ate), num_(r.valor), num_(r.valor2), num_(r.valor3)];
  });
}

/**
 * { tipo, arquivo, de, ate, linhas: [{placa?, pessoa?, dia, ate?, valor, valor2?, valor3?}] }
 * Substitui o que já existia desse tipo no período (reimportar o mesmo arquivo não duplica).
 */
function acaoImportarFrota_(u, p) {
  var tipo = texto_(p.tipo).toUpperCase();
  if (!TIPOS_FROTA[tipo]) throw Erro_('Tipo de arquivo de frota desconhecido.', 'VALIDACAO');
  var de = iso_(p.de), ate = iso_(p.ate);
  if (!de || !ate) throw Erro_('Período do arquivo não identificado.', 'VALIDACAO');
  var lock = LockService.getScriptLock(); lock.waitLock(30000);
  try {
    var t = lerTabela_('Frota', true), agora = agoraIso_(), removidas = 0;
    t.linhas = t.linhas.filter(function (r) {
      var d = iso_(r.dia);
      var sai = texto_(r.tipo) === tipo && d >= de && d <= ate;
      if (sai) removidas++;
      return !sai;
    });
    var novas = 0;
    (p.linhas || []).forEach(function (l) {
      var d = iso_(l.dia);
      if (!d) return;
      var placa = texto_(l.placa).toUpperCase().replace(/[^A-Z0-9]/g, ''), pessoa = texto_(l.pessoa);
      t.linhas.push({ k: [tipo, placa || pessoa, d].join('|'), tipo: tipo, placa: placa ? "'" + placa : '', pessoa: pessoa, dia: "'" + d, ate: l.ate ? "'" + iso_(l.ate) : '', valor: num_(l.valor), valor2: num_(l.valor2), valor3: num_(l.valor3), importado_em: agora });
      novas++;
    });
    t.linhas.forEach(function (r) {
      ['dia', 'ate'].forEach(function (c) { var v = iso_(r[c]); r[c] = v ? "'" + v : ''; });
      if (r.placa && String(r.placa).charAt(0) !== "'") r.placa = "'" + r.placa;
    });
    gravarTabela_(t);
    _memo['t:Frota'] = null;
    registrar_(u, 'frota:' + tipo, String(p.arquivo || ''), novas, novas, removidas, 0, de, ate);
    return { novas: novas, substituidas: removidas };
  } finally { lock.releaseLock(); }
}
