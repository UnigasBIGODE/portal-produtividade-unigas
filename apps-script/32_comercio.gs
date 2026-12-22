/**
 * Área COMÉRCIO (Interior): processos da Comgás (planilha "Carteira Porto – Unigás"), etapas e tradução de códigos.
 * Abas: ComCarteira, ComPortal, ComEtapas, ComHistorico, ComCodigos, ComPendencias.
 *
 *  - ComCarteira guarda SÓ o que vem da planilha da Comgás; é a única aba que a importação reescreve.
 *  - ComPortal e ComEtapas guardam o que a Unigás lança no portal; a importação nunca mexe nelas.
 *  - Nada é apagado: processo que some da planilha fica marcado com a data em que sumiu.
 *
 * LGPD: telefone, CPF/CNPJ (inclusive o que vem dentro do nome do MEI) e valores são cortados aqui, no servidor.
 */

var COM = {
  ComCarteira: { id: 's', aba: 's', notaControle: 's', or: 's', infra: 's', cliente: 's', cnpj: 's', celular: 's', telefone: 's', cep: 's', endereco: 's', numero: 's', cidade: 's', regiao: 's', regiaoDet: 's', tipo: 's', micro: 's', pacote: 's', consultor: 's', engenheiro: 's', tecnico: 's', sit: 's', sitCod: 's', sitRamal: 's', sitInfra: 's', execInfra: 'd', tecnicoInfra: 's', obsAgenda: 's', previsao: 'd', ramalAgendado: 'd', assinatura: 'd', criacao: 'd', validade: 'd', rvp: 's', sitAnterior: 's', sitDesde: 'd', primeira: 'd', ultima: 'd', sumiu: 'd' },
  ComPortal: { o: 's', tipo: 's', modalidade: 's', equipe: 's', metragem: 'n', embutido: 'n', valor: 'n', fogao: 's', localRamal: 's', obs: 's', em: 's', por: 's' },
  ComEtapas: { o: 's', e: 's', s: 's', data: 'd', resp: 's', desde: 'd', em: 's', por: 's' },
  ComHistorico: { o: 's', em: 'd', de: 's', para: 's' },
  ComCodigos: { cod: 's', descricao: 's', etapa: 's', s: 's', origem: 's' },
  ComPendencias: { tipo: 's', texto: 's', detalhe: 's', o: 's', resolvida: 'b' },
};

/** Etapas que a Unigás atualiza no portal. As demais vêm da situação da Carteira. */
var ETAPAS_COM_UNIGAS = ['ABRIGO', 'INTERNA', 'INTERLIGACAO', 'TESTE', 'CONVERSAO', 'MED_ENVIADA', 'APROVADA', 'PAGA'];
var ETAPAS_COM_COMGAS = ['CONTRATO', 'ORCAMENTO', 'DIMENSIONAMENTO', 'AUTORIZACAO', 'RAMAL', 'LIGACAO'];
var CAMPOS_COM_PORTAL = ['tipo', 'modalidade', 'equipe', 'metragem', 'embutido', 'valor', 'fogao', 'localRamal', 'obs'];
var TIPOS_COM = ['', 'COMERCIO', 'ESCOLA_MUNICIPAL', 'ESCOLA_ESTADUAL'];
var MODALIDADES_COM = ['', 'MICRO', 'PACOTE_P', 'PACOTE_M', 'PACOTE_G', 'PACOTE_GG', 'DIFERIDA'];

/** Tradução inicial (editável no portal). origem: pedido = definido pela Unigás · sugestao = a conferir. */
var COM_CODIGOS_PADRAO = [
  ['02', 'Aguardando orçamento (LECOM/SAP)', 'ORCAMENTO', 'ANDAMENTO', 'pedido'],
  ['03', 'Lecom de autorização', 'AUTORIZACAO', 'ANDAMENTO', 'sugestao'],
  ['03.00', 'Aguardando abertura de Lecom', 'DIMENSIONAMENTO', 'ANDAMENTO', 'sugestao'],
  ['03.01', 'Lecom de construção de ramal', 'DIMENSIONAMENTO', 'ANDAMENTO', 'sugestao'],
  ['03.01.01', 'Ramal já construído', 'RAMAL', 'CONCLUIDO', 'sugestao'],
  ['03.05', 'Avaliar dimensionamento do ramal', 'DIMENSIONAMENTO', 'ANDAMENTO', 'sugestao'],
  ['04', 'Viabilidade, GeoInfra e AEO', 'AUTORIZACAO', 'ANDAMENTO', 'sugestao'],
  ['05', 'Autorização em lista', 'AUTORIZACAO', 'ANDAMENTO', 'pedido'],
  ['07', 'Ramal: confirmação e agendamento', 'RAMAL', 'ANDAMENTO', 'pedido'],
  ['09', 'Ramal aguardando execução', 'RAMAL', 'ANDAMENTO', 'sugestao'],
  ['10', 'Tratativa técnica', 'FORA', 'ANDAMENTO', 'sugestao'],
  ['11', 'Gatilho de ligação', 'LIGACAO', 'ANDAMENTO', 'sugestao'],
  ['12', 'Ligação aguardando execução', 'LIGACAO', 'ANDAMENTO', 'sugestao'],
  ['17', 'Ligado', 'LIGACAO', 'CONCLUIDO', 'pedido'],
  ['18', 'Tratativa comercial', 'FORA', 'ANDAMENTO', 'sugestao'],
  ['25', 'Ligado (nota RL)', 'LIGACAO', 'CONCLUIDO', 'sugestao'],
];

/** Registra as abas do Comércio no banco. Chamada por cada ação: não depende da ordem dos arquivos no projeto. */
function iniciarCom_() {
  Object.keys(COM).forEach(function (n) { HAB[n] = COM[n]; ESQUEMA[n] = Object.keys(COM[n]); });
}

function comRegioes_() {
  var l = String(config_().com_regioes || '').split('|').filter(Boolean);
  return l.length ? l : ['INTERIOR'];
}

function comCodigos_() {
  var l = lerHab_('ComCodigos');
  if (l.length) return l;
  return COM_CODIGOS_PADRAO.map(function (x) { return { cod: x[0], descricao: x[1], etapa: x[2], s: x[3], origem: x[4] }; });
}

/** Tira CPF e raiz do CNPJ que vêm dentro do nome do cliente (MEI): "52 756 929 FULANO" e "FULANO 12345678901". */
function nomeSemDocumento_(s) {
  return String(s || '').replace(/\d[\d .\-\/]{4,}\d/g, function (m) { return m.replace(/\D/g, '').length >= 6 ? ' ' : m; }).replace(/\s+/g, ' ').trim();
}

// ---------------------------------------------------------------- leitura

function acaoComDados_(u) {
  iniciarCom_();
  var perfil = perfilComDe_(u);
  var regioes = comRegioes_();
  var portal = lerHab_('ComPortal');
  var obras = lerHab_('ComCarteira').filter(function (o) { return regioes.indexOf(o.regiao) >= 0; });
  if (perfil === 'ENCARREGADO') {
    var sigla = String(u.encarregado || '').trim().toUpperCase();
    var minhas = {};
    portal.forEach(function (x) { if (sigla && x.equipe.toUpperCase() === sigla) minhas[x.o] = true; });
    obras = obras.filter(function (o) { return minhas[o.id]; });
  }
  var ids = {};
  obras.forEach(function (o) { ids[o.id] = true; });
  var so = function (x) { return ids[x.o]; };
  var gestao = ['ADMIN', 'SUPERVISOR'].indexOf(perfil) >= 0;
  var d = {
    obras: obras,
    portal: portal.filter(so),
    etapas: lerHab_('ComEtapas').filter(so),
    historico: lerHab_('ComHistorico').filter(so),
    codigos: comCodigos_(),
    pendencias: gestao ? lerHab_('ComPendencias') : [],
    regioes: regioes,
    config: habConfig_(),
    importacao: null,
  };
  try { d.importacao = JSON.parse(config_().com_importacao || 'null'); } catch (e) { d.importacao = null; }
  if (!podeCom_(u, 'documentos')) {
    d.semDocumentos = true;
    d.obras.forEach(function (o) { o.cnpj = ''; o.rvp = ''; o.cliente = nomeSemDocumento_(o.cliente); });
  }
  if (!podeCom_(u, 'telefone')) {
    d.semTelefone = true;
    d.obras.forEach(function (o) { o.celular = ''; o.telefone = ''; });
  }
  if (!podeCom_(u, 'valores')) {
    d.semValores = true;
    d.portal.forEach(function (x) { x.valor = null; });
  }
  return d;
}

// ---------------------------------------------------------------- importação da Carteira

/**
 * { linhas: [campos da Carteira], abas: ['CARTEIRA','ESCOLA_MICRO','ESCOLA_INCENTIVADA'], regioes: ['INTERIOR'],
 *   faltando: { ABA: ['campo'] }, pendencias: [], arquivo }
 * Coluna que sumiu da planilha NÃO apaga o que já estava gravado.
 */
function acaoComImportar_(u, p) {
  iniciarCom_();
  var linhas = p.linhas || [], abas = p.abas || [], faltando = p.faltando || {};
  var regioes = (p.regioes || []).map(function (x) { return texto_(x).toUpperCase(); }).filter(Boolean);
  if (!linhas.length) throw Erro_('A planilha não trouxe nenhum processo das regiões escolhidas.', 'VALIDACAO');
  if (!regioes.length) throw Erro_('Escolha pelo menos uma região.', 'VALIDACAO');
  var vistos = {};
  linhas.forEach(function (l) {
    if (!/^\d+$/.test(String(l.id || ''))) throw Erro_('Há um processo sem ID válido no arquivo.', 'VALIDACAO');
    if (vistos[l.id]) throw Erro_('O processo ' + l.id + ' veio repetido no arquivo.', 'VALIDACAO');
    if (regioes.indexOf(l.regiao) < 0) throw Erro_('O processo ' + l.id + ' é de uma região não escolhida.', 'VALIDACAO');
    vistos[l.id] = true;
  });
  return travarHab_(function () {
    var hoje = hojeIso_();
    var antigas = {}, atuais = lerHab_('ComCarteira');
    atuais.forEach(function (o) { antigas[o.id] = o; });
    var campos = Object.keys(COM.ComCarteira);
    var controle = { sitAnterior: 1, sitDesde: 1, primeira: 1, ultima: 1, sumiu: 1 };
    var hist = lerHab_('ComHistorico');
    var c = { novos: 0, atualizados: 0, mudaram: 0, sumiram: 0, voltaram: 0 };
    var saida = linhas.map(function (l) {
      var a = antigas[l.id], falta = faltando[l.aba] || [], n = {};
      campos.forEach(function (k) {
        if (controle[k]) return;
        n[k] = a && falta.indexOf(k) >= 0 ? a[k] : (l[k] === undefined ? null : l[k]);
      });
      n.primeira = a ? a.primeira : hoje;
      n.ultima = hoje;
      n.sumiu = null;
      n.sitAnterior = a ? a.sitAnterior : '';
      n.sitDesde = a ? a.sitDesde : hoje;
      if (!a) c.novos++;
      else {
        c.atualizados++;
        if (a.sumiu) c.voltaram++;
        if (a.sitCod !== n.sitCod) {
          c.mudaram++;
          n.sitAnterior = a.sit;
          n.sitDesde = hoje;
          hist.push({ o: n.id, em: hoje, de: a.sit, para: n.sit });
        }
      }
      return n;
    });
    atuais.forEach(function (o) {
      if (vistos[o.id]) return;
      if (!o.sumiu && abas.indexOf(o.aba) >= 0 && regioes.indexOf(o.regiao) >= 0) { o.sumiu = hoje; c.sumiram++; }
      saida.push(o);
    });
    gravarHab_('ComCarteira', saida);
    gravarHab_('ComHistorico', hist);
    var resolvidas = {};
    lerHab_('ComPendencias').forEach(function (x) { if (x.resolvida) resolvidas[x.texto] = true; });
    gravarHab_('ComPendencias', (p.pendencias || []).map(function (x) { x.resolvida = !!resolvidas[x.texto]; return x; }));
    var info = { em: agoraIso_(), por: u.nome, arquivo: String(p.arquivo || ''), novos: c.novos, atualizados: c.atualizados, mudaram: c.mudaram, sumiram: c.sumiram, voltaram: c.voltaram };
    salvarConfig_({ com_regioes: regioes.join('|'), com_importacao: JSON.stringify(info) });
    registrar_(u, 'comercio', info.arquivo, linhas.length, c.novos, c.atualizados, 0, '', '');
    return acaoComDados_(u);
  });
}

// ---------------------------------------------------------------- edições

/** Confere se o processo existe e está numa região liberada. */
function processoCom_(id) {
  var regioes = comRegioes_();
  var o = lerHab_('ComCarteira').filter(function (x) { return x.id === String(id || '') && regioes.indexOf(x.regiao) >= 0; })[0];
  if (!o) throw Erro_('Processo não encontrado.', 'NAO_ENCONTRADA');
  return o;
}

function acaoComSalvarObra_(u, p) {
  iniciarCom_();
  var campos = p.campos || {};
  if (campos.valor !== undefined && !podeCom_(u, 'valores')) throw Erro_('Seu perfil não altera valores.', 'SEM_PERMISSAO');
  if (campos.tipo !== undefined && TIPOS_COM.indexOf(campos.tipo) < 0) throw Erro_('Tipo inválido.', 'VALIDACAO');
  if (campos.modalidade !== undefined && MODALIDADES_COM.indexOf(campos.modalidade) < 0) throw Erro_('Modalidade inválida.', 'VALIDACAO');
  ['metragem', 'embutido', 'valor'].forEach(function (k) {
    var v = campos[k];
    if (v !== undefined && v !== null && v !== '' && !(Number(v) >= 0)) throw Erro_('Use só números, sem sinal de menos.', 'VALIDACAO');
  });
  return travarHab_(function () {
    processoCom_(p.id);
    var lista = lerHab_('ComPortal');
    var x = lista.filter(function (y) { return y.o === p.id; })[0];
    if (!x) { x = { o: p.id }; lista.push(x); }
    CAMPOS_COM_PORTAL.forEach(function (k) {
      if (campos[k] === undefined) return;
      x[k] = COM.ComPortal[k] === 'n' ? (campos[k] === '' || campos[k] === null ? null : Number(campos[k])) : String(campos[k] || '').trim();
    });
    if (x.equipe) x.equipe = x.equipe.toUpperCase();
    x.em = agoraIso_();
    x.por = u.nome;
    gravarHab_('ComPortal', lista);
    var r = {};
    Object.keys(COM.ComPortal).forEach(function (k) { r[k] = x[k] === undefined ? (COM.ComPortal[k] === 'n' ? null : '') : x[k]; });
    if (!podeCom_(u, 'valores')) r.valor = null;
    return r;
  });
}

function acaoComSalvarEtapa_(u, p) {
  iniciarCom_();
  if (ETAPAS_COM_COMGAS.indexOf(p.e) >= 0) throw Erro_('Esta etapa é da Comgás: ela muda pela importação da Carteira.', 'VALIDACAO');
  if (ETAPAS_COM_UNIGAS.indexOf(p.e) < 0) throw Erro_('Etapa inválida.', 'VALIDACAO');
  if (['PENDENTE', 'ANDAMENTO', 'CONCLUIDO', 'NA'].indexOf(p.s) < 0) throw Erro_('Status inválido.', 'VALIDACAO');
  return travarHab_(function () {
    processoCom_(p.o);
    var lista = lerHab_('ComEtapas');
    var e = lista.filter(function (x) { return x.o === p.o && x.e === p.e; })[0];
    if (!e) { e = { o: p.o, e: p.e, desde: hojeIso_() }; lista.push(e); }
    if (e.s !== p.s) e.desde = hojeIso_();
    e.s = p.s;
    e.data = iso_(p.data) || (p.s === 'CONCLUIDO' ? hojeIso_() : null);
    e.resp = String(p.resp || '');
    e.em = agoraIso_();
    e.por = u.nome;
    gravarHab_('ComEtapas', lista);
    return e;
  });
}

function acaoComSalvarCodigos_(u, p) {
  iniciarCom_();
  var vistos = {};
  var lista = (p.codigos || []).map(function (x) {
    var cod = texto_(x.cod), etapa = texto_(x.etapa), s = x.s === 'CONCLUIDO' ? 'CONCLUIDO' : 'ANDAMENTO';
    if (!/^\d{2}(\.\d{2})*$/.test(cod)) throw Erro_('Código inválido: "' + cod + '". Use o formato 02 ou 03.01.01.', 'VALIDACAO');
    if (vistos[cod]) throw Erro_('O código ' + cod + ' está repetido.', 'VALIDACAO');
    if (etapa !== 'FORA' && ETAPAS_COM_COMGAS.indexOf(etapa) < 0) throw Erro_('Escolha a etapa do código ' + cod + '.', 'VALIDACAO');
    vistos[cod] = true;
    return { cod: cod, descricao: texto_(x.descricao), etapa: etapa, s: s, origem: texto_(x.origem) || 'manual' };
  });
  if (!lista.length) throw Erro_('A tabela não pode ficar vazia.', 'VALIDACAO');
  lista.sort(function (a, b) { return a.cod < b.cod ? -1 : 1; });
  return travarHab_(function () {
    gravarHab_('ComCodigos', lista);
    return lista;
  });
}

function acaoComResolverPendencia_(u, p) {
  iniciarCom_();
  return travarHab_(function () {
    var lista = lerHab_('ComPendencias');
    lista.forEach(function (x) { if (x.texto === p.texto) x.resolvida = !!p.resolvida; });
    gravarHab_('ComPendencias', lista);
    return { ok: true };
  });
}
