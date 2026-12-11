/**
 * Habitado – Adequações por apartamento: cadastro de unidades (checklist da Comgás), OS de campo (F-132),
 * visitas sem execução, teste do ramal (F-010) e dossiê final.
 *
 * Fotos e assinaturas (dados pessoais – LGPD): ficam numa pasta própria do Drive, NÃO compartilhada,
 * com uma subpasta por obra. Nenhum arquivo tem link público; o portal só entrega o arquivo pelo
 * Apps Script, a quem pode ver aquela obra, e registra cada acesso em HabAcessos.
 * Nada é apagado: depois de enviada a OS trava; correções entram como complemento datado.
 */

HAB.HabFichas = { o: 's', condominio: 's', endSocial: 's', endInstalacao: 's', cidade: 's', bairro: 's', empresa: 's', ramais: 'n', ruaRamal: 's', ruaDireita: 's', ruaEsquerda: 's', vazao: 's', pressaoRua: 's', pressaoInterna: 's', blocos: 'n', medidores: 'n', pontos: 'n', em: 's', por: 's' };
HAB.HabUnidades = { id: 's', o: 's', bloco: 's', andar: 's', ordemAndar: 'n', unidade: 's', ordem: 'n' };
HAB.HabVisitas = { id: 's', o: 's', u: 's', executada: 'b', motivo: 's', inicio: 's', fim: 's', instalador: 's', instaladorId: 's', enviadoEm: 's', dados: 'j', midias: 'j', complementos: 'j' };
HAB.HabRamais = { id: 's', o: 's', n: 'n', dados: 'j', midias: 'j', status: 's', por: 's', em: 's', enviadoEm: 's', enviadoPor: 's' };
HAB.HabAcessos = { em: 's', por: 's', arquivo: 's', o: 's', tipo: 's' };
['HabFichas', 'HabUnidades', 'HabVisitas', 'HabRamais', 'HabAcessos'].forEach(function (n) { ESQUEMA[n] = Object.keys(HAB[n]); });

var PERFIS_CADASTRO = ['ADMIN', 'ADMINISTRATIVO', 'SUPERVISOR'];
var PERFIS_CAMPO = ['ADMIN', 'SUPERVISOR', 'ENCARREGADO', 'INSTALADOR'];

// ---------------------------------------------------------------- acesso

/** Quem vê a obra: gestão vê todas; encarregado só as dele; instalador as que não estão encerradas. */
function veObraHab_(u, o) {
  var p = perfilHabDe_(u);
  if (!p) return false;
  if (['ADMIN', 'COORDENACAO', 'SUPERVISOR', 'ADMINISTRATIVO', 'LIGACAO'].indexOf(p) >= 0) return true;
  var obra = lerHab_('HabObras').filter(function (x) { return x.id === o; })[0];
  if (!obra) return false;
  if (p === 'ENCARREGADO') return obra.enc === String(u.encarregado || '').trim().toUpperCase();
  if (p === 'INSTALADOR') return obra.status !== 'ENCERRADA';
  return false;
}

function exigirObra_(u, o) {
  if (!o || !veObraHab_(u, o)) throw Erro_('Você não tem acesso a esta obra.', 'SEM_PERMISSAO');
}

// ---------------------------------------------------------------- situação

function situacaoUnidade_(visitas) {
  if (!visitas.length) return { s: 'PENDENTE', texto: 'Pendente', visitas: 0 };
  var ord = visitas.slice().sort(function (a, b) { return String(a.inicio).localeCompare(String(b.inicio)); });
  for (var i = 0; i < ord.length; i++) if (ord[i].executada) return { s: 'FEITA', texto: i === 0 ? 'Feita' : 'Feita na ' + (i + 1) + 'ª visita', visitas: ord.length };
  return { s: 'AUSENCIA', texto: 'Ausência ' + ord.length + 'x', visitas: ord.length };
}

/** Contadores por obra (unidades, feitas, ausência, pendentes, ramais) — vai junto com habDados. */
function resumoAptos_(obras) {
  var ids = {};
  obras.forEach(function (o) { ids[o.id] = true; });
  var porU = {};
  lerHab_('HabVisitas').forEach(function (v) { if (ids[v.o]) (porU[v.u] = porU[v.u] || []).push(v); });
  var res = {};
  lerHab_('HabUnidades').forEach(function (un) {
    if (!ids[un.o]) return;
    var r = res[un.o] = res[un.o] || { o: un.o, unidades: 0, feitas: 0, ausencia: 0, pendentes: 0, ramais: 0, ramaisFeitos: 0, ramaisEnviados: 0 };
    r.unidades++;
    var s = situacaoUnidade_(porU[un.id] || []).s;
    if (s === 'FEITA') r.feitas++;
    else if (s === 'AUSENCIA') r.ausencia++;
    else r.pendentes++;
  });
  var fichas = {};
  lerHab_('HabFichas').forEach(function (f) { fichas[f.o] = f; });
  Object.keys(res).forEach(function (o) { res[o].ramais = (fichas[o] && fichas[o].ramais) || 1; });
  lerHab_('HabRamais').forEach(function (r) {
    if (!res[r.o]) return;
    res[r.o].ramaisFeitos++;
    if (r.status === 'ENVIADO') res[r.o].ramaisEnviados++;
  });
  return Object.keys(res).map(function (k) { return res[k]; });
}

// ---------------------------------------------------------------- leitura

function acaoHabApartamentos_(u, p) {
  exigirObra_(u, p.o);
  return {
    ficha: lerHab_('HabFichas').filter(function (f) { return f.o === p.o; })[0] || null,
    unidades: lerHab_('HabUnidades').filter(function (x) { return x.o === p.o; }),
    visitas: lerHab_('HabVisitas').filter(function (x) { return x.o === p.o; }),
    ramais: lerHab_('HabRamais').filter(function (x) { return x.o === p.o; }),
  };
}

/** Pacote do campo: obras liberadas com unidades, situação de cada unidade e supervisores. */
function acaoHabCampo_(u) {
  var obras = lerHab_('HabObras').filter(function (o) { return veObraHab_(u, o.id) && o.status !== 'ENCERRADA'; });
  var ids = {};
  obras.forEach(function (o) { ids[o.id] = true; });
  var unidades = lerHab_('HabUnidades').filter(function (x) { return ids[x.o]; });
  var comUn = {};
  unidades.forEach(function (x) { comUn[x.o] = true; });
  var porU = {};
  lerHab_('HabVisitas').forEach(function (v) { if (ids[v.o]) (porU[v.u] = porU[v.u] || []).push(v); });
  var situacao = {};
  unidades.forEach(function (x) { situacao[x.id] = situacaoUnidade_(porU[x.id] || []); });
  var fichas = {};
  lerHab_('HabFichas').forEach(function (f) { fichas[f.o] = f; });
  var sup = lerTabela_('Usuarios').linhas
    .filter(function (x) { return (x.ativo === true || String(x.ativo).toUpperCase() === 'TRUE') && String(x.perfil_hab).toUpperCase() === 'SUPERVISOR'; })
    .map(function (x) { return String(x.nome); });
  return {
    em: agoraIso_(),
    obras: obras.filter(function (o) { return comUn[o.id]; }).map(function (o) {
      var f = fichas[o.id] || {};
      return { o: o.id, nome: o.endereco + ', ' + o.numero, municipio: o.municipio, condominio: f.condominio || o.condominio || '', endereco: f.endInstalacao || o.endereco + ', ' + o.numero, cidade: f.cidade || o.municipio, ramais: f.ramais || null };
    }),
    unidades: unidades,
    situacao: situacao,
    supervisores: sup.length ? sup : ['Wagner Andrade'],
  };
}

// ---------------------------------------------------------------- cadastro de apartamentos

function acaoHabSalvarCadastro_(u, p) {
  if (PERFIS_CADASTRO.indexOf(perfilHabDe_(u)) < 0) throw Erro_('Seu perfil não cadastra apartamentos.', 'SEM_PERMISSAO');
  obraHab_(p.o);
  var lista = (p.unidades || []).filter(function (x) { return String(x.unidade || '').trim(); });
  if (!lista.length) throw Erro_('A lista de unidades está vazia.', 'VALIDACAO');
  return travarHab_(function () {
    var todas = lerHab_('HabUnidades');
    var daObra = todas.filter(function (x) { return x.o === p.o; });
    var comVisita = {};
    lerHab_('HabVisitas').forEach(function (v) { if (v.o === p.o) comVisita[v.u] = true; });
    var manter = {};
    lista.forEach(function (x) { if (x.id) manter[x.id] = true; });
    var bloqueadas = daObra.filter(function (x) { return comVisita[x.id] && !manter[x.id]; });
    if (bloqueadas.length) throw Erro_('Estas unidades já têm visitas e não podem sair do cadastro: ' + bloqueadas.map(function (x) { return x.bloco + ' ' + x.unidade; }).join(', ') + '.', 'VALIDACAO');
    var chaves = {};
    var novas = lista.map(function (x, i) {
      var k = String(x.bloco).trim().toUpperCase() + '|' + String(x.unidade).trim().toUpperCase();
      if (chaves[k]) throw Erro_('Unidade repetida: ' + x.bloco + ' ' + x.unidade + '.', 'VALIDACAO');
      chaves[k] = true;
      return { id: x.id || uuid_(), o: p.o, bloco: String(x.bloco || 'Único').trim(), andar: String(x.andar || '').trim(), ordemAndar: Number(x.ordemAndar) || 0, unidade: String(x.unidade).trim(), ordem: x.ordem === undefined || x.ordem === null || x.ordem === '' ? i : Number(x.ordem) };
    });
    gravarHab_('HabUnidades', todas.filter(function (x) { return x.o !== p.o; }).concat(novas));
    if (p.ficha) {
      var fichas = lerHab_('HabFichas').filter(function (f) { return f.o !== p.o; });
      var f = {};
      Object.keys(HAB.HabFichas).forEach(function (k) { f[k] = p.ficha[k] === undefined ? '' : p.ficha[k]; });
      f.o = p.o;
      f.em = agoraIso_();
      f.por = u.nome;
      fichas.push(f);
      gravarHab_('HabFichas', fichas);
    }
    return acaoHabApartamentos_(u, { o: p.o });
  });
}

// ---------------------------------------------------------------- arquivos (fotos e assinaturas)

function pastaAdequacoes_(o) {
  var c = config_();
  var raiz = null;
  if (c.hab_pasta_adequacoes) {
    try {
      raiz = DriveApp.getFolderById(c.hab_pasta_adequacoes);
      if (raiz.isTrashed()) raiz = null;
    } catch (e) { raiz = null; }
  }
  if (!raiz) {
    raiz = DriveApp.createFolder('Habitado – Adequações (restrito)');
    salvarConfig_({ hab_pasta_adequacoes: raiz.getId() });
  }
  if (!o) return raiz;
  var it = raiz.getFoldersByName(o);
  return it.hasNext() ? it.next() : raiz.createFolder(o);
}

function salvarMidia_(o, nome, dataUrl) {
  var m = /^data:([^;]+);base64,(.+)$/.exec(String(dataUrl || ''));
  if (!m) throw Erro_('Arquivo de imagem inválido.', 'VALIDACAO');
  if (m[2].length > 8 * 1024 * 1024) throw Erro_('Imagem grande demais.', 'VALIDACAO');
  var ext = m[1].indexOf('png') >= 0 ? '.png' : '.jpg';
  var f = pastaAdequacoes_(o).createFile(Utilities.newBlob(Utilities.base64Decode(m[2]), m[1], nome + ext));
  return f.getId();
}

/** Entrega uma foto/assinatura a quem pode ver a obra e registra o acesso. */
function acaoHabMidia_(u, p) {
  var id = String(p.id || '');
  var dono = null;
  lerHab_('HabVisitas').concat(lerHab_('HabRamais')).some(function (x) {
    var ms = x.midias || {};
    for (var k in ms) if (ms[k] === id) { dono = x; return true; }
    return false;
  });
  if (!dono) throw Erro_('Arquivo não encontrado.', 'VALIDACAO');
  exigirObra_(u, dono.o);
  var b = DriveApp.getFileById(id).getBlob();
  var log = lerHab_('HabAcessos');
  log.push({ em: agoraIso_(), por: u.nome, arquivo: id, o: dono.o, tipo: 'ver' });
  gravarHab_('HabAcessos', log.slice(-20000));
  return { dataUrl: 'data:' + b.getContentType() + ';base64,' + Utilities.base64Encode(b.getBytes()) };
}

// ---------------------------------------------------------------- OS de campo / visita

/** Registra a visita (com ou sem execução). Idempotente pelo id gerado no celular: reenviar não duplica. */
function acaoHabRegistrarVisita_(u, p) {
  var perfil = perfilHabDe_(u);
  if (PERFIS_CAMPO.indexOf(perfil) < 0) throw Erro_('Seu perfil não registra visitas.', 'SEM_PERMISSAO');
  var v = p.visita || {};
  if (!v.id || !v.o || !v.u) throw Erro_('Visita incompleta.', 'VALIDACAO');
  exigirObra_(u, v.o);
  return travarHab_(function () {
    var lista = lerHab_('HabVisitas');
    var ja = lista.filter(function (x) { return x.id === v.id; })[0];
    if (ja) return { visita: ja, repetida: true };
    var un = lerHab_('HabUnidades').filter(function (x) { return x.id === v.u && x.o === v.o; })[0];
    if (!un) throw Erro_('Apartamento não encontrado no cadastro da obra.', 'VALIDACAO');
    var d = v.dados || {};
    var midias = p.midias || {};
    var falta = [];
    if (v.executada) {
      if (!String(d.clienteNome || '').trim()) falta.push('nome do cliente');
      if (!midias.assCliente) falta.push('assinatura do cliente');
      if (!midias.assInstalador) falta.push('sua assinatura');
    } else {
      if (!v.motivo) falta.push('motivo');
      if (!midias.porta) falta.push('foto da porta');
    }
    if (falta.length) throw Erro_('Falta: ' + falta.join(', ') + '.', 'VALIDACAO');
    var ids = {};
    Object.keys(midias).forEach(function (k) {
      if (midias[k]) ids[k] = salvarMidia_(v.o, (un.bloco + ' ' + un.unidade + ' ' + v.id.slice(0, 8) + ' ' + k).replace(/[\/\\]/g, '-'), midias[k]);
    });
    var reg = {
      id: v.id,
      o: v.o,
      u: v.u,
      executada: !!v.executada,
      motivo: v.executada ? '' : String(v.motivo),
      inicio: String(v.inicio || agoraIso_()),
      fim: String(v.fim || agoraIso_()),
      instalador: u.nome,
      instaladorId: u.id,
      enviadoEm: agoraIso_(),
      dados: d,
      midias: ids,
      complementos: [],
    };
    lista.push(reg);
    gravarHab_('HabVisitas', lista);
    return { visita: reg, repetida: false };
  });
}

/** Correção depois do envio: entra como complemento datado; nada é apagado. */
function acaoHabComplementar_(u, p) {
  var perfil = perfilHabDe_(u);
  if (['COORDENACAO', 'LIGACAO'].indexOf(perfil) >= 0) throw Erro_('Seu perfil só consulta.', 'SEM_PERMISSAO');
  var texto = String(p.texto || '').trim();
  if (!texto) throw Erro_('Escreva o complemento.', 'VALIDACAO');
  return travarHab_(function () {
    var lista = lerHab_('HabVisitas');
    var v = lista.filter(function (x) { return x.id === p.id; })[0];
    if (!v) throw Erro_('Visita não encontrada.', 'VALIDACAO');
    exigirObra_(u, v.o);
    if (perfil === 'INSTALADOR' && v.instaladorId !== u.id) throw Erro_('Só o autor da OS ou a supervisão podem complementar.', 'SEM_PERMISSAO');
    v.complementos = (v.complementos || []).concat([{ em: agoraIso_(), por: u.nome, texto: texto }]);
    gravarHab_('HabVisitas', lista);
    return v;
  });
}

// ---------------------------------------------------------------- teste do ramal (F-010)

function acaoHabSalvarRamal_(u, p) {
  var perfil = perfilHabDe_(u);
  if (['ADMIN', 'SUPERVISOR', 'ENCARREGADO', 'INSTALADOR', 'ADMINISTRATIVO'].indexOf(perfil) < 0) throw Erro_('Seu perfil não registra o teste do ramal.', 'SEM_PERMISSAO');
  var r = p.ramal || {};
  exigirObra_(u, r.o);
  var d = r.dados || {};
  var obrig = { data: 'data', inicio: 'início', termino: 'término', pressaoTrabalho: 'pressão de trabalho', unTrabalho: 'unidade da pressão de trabalho', pressaoTeste: 'pressão do teste (leitura)', unTeste: 'unidade da pressão do teste', vazamento: 'ocorrências de vazamento', manometro: 'nº do manômetro', tecnico: 'técnico que executou', responsavelNome: 'nome do responsável' };
  var falta = Object.keys(obrig).filter(function (k) { return !String(d[k] || '').trim(); }).map(function (k) { return obrig[k]; });
  if (!(p.midias || {}).assResponsavel) falta.push('assinatura do responsável');
  if (falta.length) throw Erro_('Falta: ' + falta.join(', ') + '.', 'VALIDACAO');
  return travarHab_(function () {
    var lista = lerHab_('HabRamais');
    if (r.id && lista.some(function (x) { return x.id === r.id; })) return lista.filter(function (x) { return x.id === r.id; })[0];
    var n = Number(r.n) || 1;
    if (lista.some(function (x) { return x.o === r.o && x.n === n; })) throw Erro_('O teste do ramal ' + n + ' desta obra já foi registrado.', 'VALIDACAO');
    var id = r.id || uuid_();
    var ids = { assResponsavel: salvarMidia_(r.o, 'Ramal ' + n + ' ' + id.slice(0, 8) + ' assResponsavel', p.midias.assResponsavel) };
    var reg = { id: id, o: r.o, n: n, dados: d, midias: ids, status: 'REALIZADO', por: u.nome, em: agoraIso_(), enviadoEm: '', enviadoPor: '' };
    lista.push(reg);
    gravarHab_('HabRamais', lista);
    return reg;
  });
}

function acaoHabRamalEnviado_(u, p) {
  if (['ADMIN', 'ADMINISTRATIVO', 'SUPERVISOR'].indexOf(perfilHabDe_(u)) < 0) throw Erro_('Seu perfil não marca o envio para laudo.', 'SEM_PERMISSAO');
  return travarHab_(function () {
    var lista = lerHab_('HabRamais');
    var r = lista.filter(function (x) { return x.id === p.id; })[0];
    if (!r) throw Erro_('Teste não encontrado.', 'VALIDACAO');
    r.status = 'ENVIADO';
    r.enviadoEm = agoraIso_();
    r.enviadoPor = u.nome;
    gravarHab_('HabRamais', lista);
    return r;
  });
}

// ---------------------------------------------------------------- dossiê final da obra

function esc_(s) { return String(s === null || s === undefined ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }

/** Copia fotos e assinaturas para uma pasta "Dossiê" da obra e gera o relatório em PDF. Nada é apagado. */
function acaoHabGerarDossie_(u, p) {
  if (['ADMIN', 'ADMINISTRATIVO', 'SUPERVISOR'].indexOf(perfilHabDe_(u)) < 0) throw Erro_('Seu perfil não gera o dossiê.', 'SEM_PERMISSAO');
  var a = acaoHabApartamentos_(u, { o: p.o });
  var obra = obraHab_(p.o);
  var f = a.ficha || {};
  var nome = 'Dossiê – ' + (f.condominio || obra.endereco + ', ' + obra.numero) + ' – NC ' + (obra.nc || obra.id) + ' – ' + hojeIso_();
  var pasta = pastaAdequacoes_(p.o).createFolder(nome);
  var un = {};
  a.unidades.forEach(function (x) { un[x.id] = x; });
  var porU = {};
  a.visitas.forEach(function (v) { (porU[v.u] = porU[v.u] || []).push(v); });
  var copiados = 0;
  a.visitas.forEach(function (v) {
    var x = un[v.u] || { bloco: '?', unidade: '?' };
    Object.keys(v.midias || {}).forEach(function (k) {
      try {
        DriveApp.getFileById(v.midias[k]).makeCopy(('Bloco ' + x.bloco + ' – Apto ' + x.unidade + ' – ' + String(v.inicio).slice(0, 16).replace('T', ' ') + ' – ' + k).replace(/[\/\\:]/g, '-'), pasta);
        copiados++;
      } catch (e) { /* segue */ }
    });
  });
  a.ramais.forEach(function (r) {
    Object.keys(r.midias || {}).forEach(function (k) {
      try { DriveApp.getFileById(r.midias[k]).makeCopy('Ramal ' + r.n + ' – ' + k, pasta); copiados++; } catch (e) { /* segue */ }
    });
  });
  var linhas = a.unidades.slice().sort(function (x, y) { return x.bloco.localeCompare(y.bloco) || y.ordemAndar - x.ordemAndar || x.ordem - y.ordem; }).map(function (x) {
    var vs = (porU[x.id] || []).slice().sort(function (m, n) { return String(m.inicio).localeCompare(String(n.inicio)); });
    var s = situacaoUnidade_(vs);
    var hist = vs.map(function (v, i) {
      return (i + 1) + 'ª ' + esc_(String(v.inicio).replace('T', ' ')) + ' – ' + esc_(v.instalador) + ' – ' + (v.executada ? 'Adequação executada' : 'Não executada: ' + esc_(v.motivo)) + (v.dados && v.dados.detalhes ? ' (' + esc_(v.dados.detalhes) + ')' : '') + (v.dados && v.dados.problemas ? ' · Obs.: ' + esc_(v.dados.problemas) : '') + ((v.complementos || []).length ? ' · Complementos: ' + v.complementos.map(function (c) { return esc_(c.em.slice(0, 16).replace('T', ' ') + ' ' + c.por + ': ' + c.texto); }).join(' | ') : '');
    }).join('<br>');
    return '<tr><td>' + esc_(x.bloco) + '</td><td>' + esc_(x.andar) + '</td><td>' + esc_(x.unidade) + '</td><td>' + esc_(s.texto) + '</td><td>' + (hist || '—') + '</td></tr>';
  }).join('');
  var ramais = a.ramais.map(function (r) {
    var d = r.dados || {};
    return '<tr><td>' + r.n + '</td><td>' + esc_(d.data) + '</td><td>' + esc_(d.pressaoTrabalho + ' ' + d.unTrabalho) + '</td><td>' + esc_(d.pressaoTeste + ' ' + d.unTeste) + '</td><td>' + esc_(d.vazamento) + '</td><td>' + esc_(d.manometro) + '</td><td>' + esc_(d.tecnico) + '</td><td>' + esc_(d.responsavelNome) + '</td><td>' + (r.status === 'ENVIADO' ? 'Enviado para laudo e ART' : 'Realizado') + '</td></tr>';
  }).join('');
  var html = '<html><head><meta charset="utf-8"><style>body{font-family:Arial,sans-serif;font-size:10px}h1{font-size:16px}table{border-collapse:collapse;width:100%;margin-bottom:14px}td,th{border:1px solid #999;padding:3px;vertical-align:top;text-align:left}th{background:#eee}</style></head><body>' +
    '<h1>Dossiê da obra – ' + esc_(f.condominio || '') + '</h1>' +
    '<p>' + esc_(f.endInstalacao || obra.endereco + ', ' + obra.numero) + ' · ' + esc_(f.bairro || '') + ' · ' + esc_(f.cidade || obra.municipio) + ' · NC ' + esc_(obra.nc || obra.id) + '<br>Gerado em ' + esc_(agoraIso_().replace('T', ' ').slice(0, 16)) + ' por ' + esc_(u.nome) + ' · ' + copiados + ' fotos e assinaturas copiadas nesta pasta.</p>' +
    '<h2>Teste de estanqueidade do ramal (F-010)</h2><table><tr><th>Ramal</th><th>Data</th><th>Pressão de trabalho</th><th>Pressão do teste</th><th>Vazamento</th><th>Manômetro</th><th>Técnico</th><th>Acompanhou</th><th>Situação</th></tr>' + (ramais || '<tr><td colspan="9">Nenhum teste registrado.</td></tr>') + '</table>' +
    '<h2>Apartamentos</h2><table><tr><th>Bloco</th><th>Andar</th><th>Unidade</th><th>Situação</th><th>Visitas</th></tr>' + linhas + '</table></body></html>';
  var pdf = HtmlService.createHtmlOutput(html).getAs('application/pdf').setName('Relatório da obra.pdf');
  pasta.createFile(pdf);
  return { url: pasta.getUrl(), nome: nome, arquivos: copiados + 1 };
}
