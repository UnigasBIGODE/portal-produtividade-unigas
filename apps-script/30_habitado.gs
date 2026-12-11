/**
 * Área HABITADO (Prédios): obras do cronograma LNC, etapas, BMs, avanço em campo e ligações.
 * Abas: HabObras, HabDias, HabMetas, HabEtapas, HabBMs, HabAvancos, HabLigacoes, HabPendencias.
 * Valores em R$ só saem para Administrador, Coordenação e Supervisor do Habitado.
 */

// tipos das colunas: s texto · d data · n número · j JSON · b sim/não · a lista de números
var HAB = {
  HabObras: { id: 's', nc: 's', provisoria: 'b', endereco: 's', numero: 's', udas: 'n', tipologia: 's', aparelhos: 's', gasOn: 'd', ligacao: 'd', ramal: 's', rp: 's', mat: 's', proj: 's', docu: 's', artFinal: 's', municipio: 's', notaInfra: 's', enc: 's', regiao: 's', bloco: 's', abas: 'a', condominio: 's', tecnico: 's', status: 's', statusOrigem: 's', manual: 'j' },
  HabDias: { o: 's', d: 'd', c: 's' },
  HabMetas: { ano: 'n', regiao: 's', mes: 'n', rotulo: 's', bp: 'n', realizado: 'n', lg: 'n' },
  HabEtapas: { o: 's', e: 's', s: 's', data: 'd', resp: 's', desde: 'd', em: 's', por: 's' },
  HabBMs: { id: 's', o: 's', competencia: 's', etapa: 's', datas: 'j', resp: 's', orcado: 'n', realizado: 'n', pendente: 'n', saldo: 'n', valorAtualizado: 'n', valorPago: 'n', aCobrar: 'n', compensaObra: 's', compensaValor: 'n', obs: 's', origem: 's', enderecoOrigem: 's', vinculo: 's', desde: 'd', em: 's', por: 's' },
  HabAvancos: { id: 's', o: 's', grupos: 'j', extras: 'j', obs: 's', por: 's', em: 's', situacao: 's', revisao: 's', revisadoPor: 's' },
  HabLigacoes: { id: 's', o: 's', d: 'd', programado: 'n', realizado: 'n', motivos: 'j', obs: 's', por: 's', em: 's' },
  HabPendencias: { tipo: 's', texto: 's', detalhe: 's', o: 's', fonte: 's', resolvida: 'b' },
};
Object.keys(HAB).forEach(function (nome) { ESQUEMA[nome] = Object.keys(HAB[nome]); });

var CAMPOS_VALOR_BM = ['orcado', 'realizado', 'pendente', 'saldo', 'valorAtualizado', 'valorPago', 'aCobrar', 'compensaValor'];
var ETAPAS_HAB = ['NOTA_INFRA', 'ART_INICIO', 'CARTA', 'PASTA', 'MATERIAIS', 'AVISOS', 'ABRIGOS', 'INFRA_INI', 'INFRA_FIM', 'PASTA_DEV', 'DOC_CONF', 'CAD', 'ENVIO'];
/** Etapas que o perfil Administrativo atualiza. */
var ETAPAS_ADMINISTRATIVO = ['ART_INICIO', 'PASTA', 'MATERIAIS', 'AVISOS', 'ABRIGOS', 'DOC_CONF', 'CAD', 'ENVIO'];
var ETAPAS_BM_HAB = ['INFRA_FIM', 'DADOS', 'MONTADO', 'VALIDACAO', 'ENVIADO', 'APROVADO', 'PAGO'];
var STATUS_OBRA_HAB = ['PLANEJADA', 'AGUARDANDO_NOTA', 'EM_INFRA', 'LIGACAO', 'POS_OBRA', 'ENCERRADA'];
var CAMPOS_OBRA_EDITAVEIS = ['udas', 'tipologia', 'aparelhos', 'gasOn', 'ligacao', 'ramal', 'municipio', 'notaInfra', 'enc', 'regiao', 'condominio', 'tecnico', 'status', 'nc'];

function decodHab_(tipo, v) {
  if (tipo === 's') return texto_(v);
  if (tipo === 'd') return iso_(v) || null;
  if (tipo === 'n') return v === '' || v === null || v === undefined || isNaN(Number(v)) ? null : Number(v);
  if (tipo === 'b') return v === true || String(v).toLowerCase() === 'true';
  if (tipo === 'a') return String(v || '').replace(/^'/, '').split(/[,;\s]+/).map(Number).filter(function (x) { return x > 0; });
  if (tipo === 'j') {
    if (v === '' || v === null || v === undefined) return null;
    try { return JSON.parse(String(v)); } catch (e) { return null; }
  }
  return v;
}

function codHab_(tipo, v) {
  if (v === null || v === undefined || v === '') return '';
  if (tipo === 's' || tipo === 'd') return "'" + String(v);
  if (tipo === 'n') return isNaN(Number(v)) ? '' : Number(v);
  if (tipo === 'b') return v ? true : false;
  if (tipo === 'a') return "'" + (v || []).join(',');
  if (tipo === 'j') return JSON.stringify(v);
  return v;
}

function lerHab_(nome) {
  var tipos = HAB[nome];
  return lerTabela_(nome).linhas.map(function (r) {
    var o = {};
    Object.keys(tipos).forEach(function (k) { o[k] = decodHab_(tipos[k], r[k]); });
    return o;
  });
}

function gravarHab_(nome, lista) {
  var tipos = HAB[nome];
  var t = lerTabela_(nome, true);
  t.linhas = lista.map(function (x) {
    var r = {};
    Object.keys(tipos).forEach(function (k) { r[k] = codHab_(tipos[k], x[k]); });
    return r;
  });
  gravarTabela_(t);
}

function travarHab_(fn) {
  var lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    return fn();
  } finally {
    lock.releaseLock();
  }
}

function habConfig_() {
  var c = config_();
  return { amarelo: Number(c.hab_amarelo) || 4, vermelho: Number(c.hab_vermelho) || 8 };
}

function perfilHabVisto_(u) { return perfilHabDe_(u); }

// ---------------------------------------------------------------- leitura

function acaoHabDados_(u) {
  var perfil = perfilHabDe_(u);
  var sigla = String(u.encarregado || '').trim().toUpperCase();
  var obras = lerHab_('HabObras');
  var d = {
    obras: obras,
    dias: lerHab_('HabDias'),
    metas: lerHab_('HabMetas'),
    etapas: lerHab_('HabEtapas'),
    bms: lerHab_('HabBMs'),
    avancos: lerHab_('HabAvancos'),
    ligacoes: lerHab_('HabLigacoes'),
    pendencias: lerHab_('HabPendencias'),
    config: habConfig_(),
    importacao: null,
  };
  try { d.importacao = JSON.parse(config_().hab_importacao || 'null'); } catch (e) { d.importacao = null; }
  obras.forEach(function (o) { delete o.manual; });

  if (perfil === 'ENCARREGADO') {
    var minhas = {};
    d.obras = obras.filter(function (o) { return sigla && o.enc === sigla; });
    d.obras.forEach(function (o) { minhas[o.id] = true; });
    var so = function (x) { return minhas[x.o]; };
    d.dias = d.dias.filter(so);
    d.etapas = d.etapas.filter(so);
    d.avancos = d.avancos.filter(so);
    d.ligacoes = d.ligacoes.filter(so);
    d.metas = [];
    d.bms = [];
    d.pendencias = [];
  } else if (perfil === 'LIGACAO') {
    d.bms = [];
    d.pendencias = [];
  } else if (perfil === 'INSTALADOR') {
    // instalador: só o necessário para a OS de campo
    d.obras = obras.filter(function (o) { return o.status !== 'ENCERRADA'; });
    d.dias = [];
    d.etapas = [];
    d.bms = [];
    d.avancos = [];
    d.ligacoes = [];
    d.metas = [];
    d.pendencias = [];
  }
  d.aptos = typeof resumoAptos_ === 'function' ? resumoAptos_(d.obras) : [];
  if (!podeHab_(u, 'valores')) {
    d.semValores = true;
    d.bms.forEach(function (b) { CAMPOS_VALOR_BM.forEach(function (k) { b[k] = null; }); });
  }
  return d;
}

// ---------------------------------------------------------------- importação (cronograma, controle, BMs)

/**
 * p.partes: ['cronograma'] e/ou ['bms']. Com o cronograma vêm obras, dias, metas, etapas e os BMs do controle;
 * com a planilha de BMs vêm os BMs da planilha. O que foi editado no portal é mantido.
 */
function acaoHabImportar_(u, p) {
  return travarHab_(function () {
    var partes = p.partes || [];
    var hoje = hojeIso_();
    var resumo = [];
    if (partes.indexOf('cronograma') >= 0) {
      if (!p.obras || !p.obras.length) throw Erro_('O cronograma não trouxe nenhuma obra.', 'VALIDACAO');
      var antigas = {};
      lerTabela_('HabObras', true);
      lerHab_('HabObras').forEach(function (o) { antigas[o.id] = o; });
      var obras = p.obras.map(function (o) {
        var a = antigas[o.id];
        if (a && a.manual) {
          Object.keys(a.manual).forEach(function (k) { o[k] = a.manual[k]; });
          o.manual = a.manual;
          if (a.manual.status) o.statusOrigem = 'manual';
        }
        return o;
      });
      gravarHab_('HabObras', obras);
      gravarHab_('HabDias', p.dias || []);
      gravarHab_('HabMetas', p.metas || []);
      // etapas: o que alguém já atualizou no portal prevalece
      var editadas = {};
      lerHab_('HabEtapas').forEach(function (e) { if (e.por) editadas[e.o + '|' + e.e] = e; });
      gravarHab_('HabEtapas', (p.etapas || []).map(function (e) { return editadas[e.o + '|' + e.e] || e; }));
      // o Controle de Obras deixou de ser fonte: tira os BMs que vieram dele (os editados no portal ficam)
      gravarHab_('HabBMs', lerHab_('HabBMs').filter(function (b) { return b.origem !== 'controle' || b.por; }));
      resumo.push(obras.length + ' obras');
    }
    if (p.bms) {
      var origens = {};
      p.bms.forEach(function (b) { origens[b.origem] = true; });
      var atuais = lerHab_('HabBMs');
      var editados = {};
      atuais.forEach(function (b) { if (b.por) editados[b.id] = b; });
      var mantidos = atuais.filter(function (b) { return !origens[b.origem] || b.origem === 'manual'; });
      var novos = p.bms.map(function (b) {
        var e = editados[b.id];
        return e || b;
      });
      // BM da planilha substitui o BM do controle da mesma obra
      var comPlanilha = {};
      novos.concat(mantidos).forEach(function (b) { if (b.origem === 'planilha' && b.o) comPlanilha[b.o] = true; });
      var todos = mantidos.concat(novos).filter(function (b) { return b.origem !== 'controle' || !comPlanilha[b.o] || b.por; });
      gravarHab_('HabBMs', todos);
      resumo.push(p.bms.length + ' BMs');
    }
    if (p.pendencias) {
      var fontes = {};
      p.pendencias.forEach(function (x) { fontes[x.fonte] = true; });
      partes.forEach(function (x) { fontes[x] = true; });
      if (partes.indexOf('cronograma') >= 0) fontes.controle = true;
      var resolvidas = {};
      var atuaisP = lerHab_('HabPendencias');
      atuaisP.forEach(function (x) { if (x.resolvida) resolvidas[x.texto] = true; });
      var ficam = atuaisP.filter(function (x) { return !fontes[x.fonte]; });
      gravarHab_('HabPendencias', ficam.concat(p.pendencias.map(function (x) { x.resolvida = !!resolvidas[x.texto]; return x; })));
    }
    var info = { em: agoraIso_(), por: u.nome, arquivos: String(p.arquivos || ''), resumo: resumo.join(' · ') + (p.resumo ? ' · ' + p.resumo : '') };
    salvarConfig_({ hab_importacao: JSON.stringify(info) });
    registrar_(u, 'habitado', info.arquivos, (p.obras || []).length + (p.bms || []).length, 0, 0, 0, '', '');
    return acaoHabDados_(u);
  });
}

// ---------------------------------------------------------------- edições

function obraHab_(id) {
  var o = lerHab_('HabObras').filter(function (x) { return x.id === id; })[0];
  if (!o) throw Erro_('Obra não encontrada.', 'VALIDACAO');
  return o;
}

function acaoHabSalvarObra_(u, p) {
  return travarHab_(function () {
    var obras = lerHab_('HabObras');
    var o = obras.filter(function (x) { return x.id === p.id; })[0];
    if (!o) throw Erro_('Obra não encontrada.', 'VALIDACAO');
    o.manual = o.manual || {};
    Object.keys(p.campos || {}).forEach(function (k) {
      if (CAMPOS_OBRA_EDITAVEIS.indexOf(k) < 0) return;
      var v = p.campos[k];
      if (k === 'status' && STATUS_OBRA_HAB.indexOf(v) < 0) throw Erro_('Status inválido.', 'VALIDACAO');
      if (k === 'regiao' && ['INTERIOR', 'VALE'].indexOf(v) < 0) throw Erro_('Região inválida.', 'VALIDACAO');
      o[k] = v;
      o.manual[k] = v;
      if (k === 'status') o.statusOrigem = 'manual';
    });
    gravarHab_('HabObras', obras);
    return { ok: true };
  });
}

function acaoHabSalvarEtapa_(u, p) {
  var perfil = perfilHabDe_(u);
  if (ETAPAS_HAB.indexOf(p.e) < 0) throw Erro_('Etapa inválida.', 'VALIDACAO');
  if (perfil === 'ADMINISTRATIVO' && ETAPAS_ADMINISTRATIVO.indexOf(p.e) < 0) throw Erro_('Esta etapa não é atualizada pelo Administrativo.', 'SEM_PERMISSAO');
  if (['PENDENTE', 'ANDAMENTO', 'CONCLUIDO', 'NA'].indexOf(p.s) < 0) throw Erro_('Status inválido.', 'VALIDACAO');
  return travarHab_(function () {
    obraHab_(p.o);
    var lista = lerHab_('HabEtapas');
    var e = lista.filter(function (x) { return x.o === p.o && x.e === p.e; })[0];
    if (!e) {
      e = { o: p.o, e: p.e, desde: hojeIso_() };
      lista.push(e);
    }
    if (e.s !== p.s) e.desde = hojeIso_();
    e.s = p.s;
    e.data = p.data || (p.s === 'CONCLUIDO' ? hojeIso_() : null);
    e.resp = String(p.resp || '');
    e.em = agoraIso_();
    e.por = u.nome;
    gravarHab_('HabEtapas', lista);
    return e;
  });
}

function acaoHabSalvarBM_(u, p) {
  var b = p.bm || {};
  if (ETAPAS_BM_HAB.indexOf(b.etapa) < 0) throw Erro_('Etapa do BM inválida.', 'VALIDACAO');
  return travarHab_(function () {
    var lista = lerHab_('HabBMs');
    var atual = b.id ? lista.filter(function (x) { return x.id === b.id; })[0] : null;
    if (!atual) {
      atual = { id: b.id || 'BMM-' + uuid_().slice(0, 8), origem: 'manual', vinculo: b.o ? 'manual' : 'pendente', datas: {}, desde: hojeIso_() };
      lista.push(atual);
    }
    if (atual.etapa !== b.etapa) {
      atual.desde = hojeIso_();
      atual.datas = atual.datas || {};
      if (!atual.datas[b.etapa]) atual.datas[b.etapa] = hojeIso_();
    }
    ['o', 'competencia', 'etapa', 'resp', 'compensaObra', 'obs'].forEach(function (k) { if (b[k] !== undefined) atual[k] = b[k]; });
    if (b.datas) atual.datas = b.datas;
    CAMPOS_VALOR_BM.forEach(function (k) { if (b[k] !== undefined) atual[k] = b[k] === '' || b[k] === null ? null : Number(b[k]); });
    if (b.o && atual.vinculo === 'pendente') atual.vinculo = 'manual';
    if (b.vincular) atual.vinculo = 'manual';
    atual.em = agoraIso_();
    atual.por = u.nome;
    gravarHab_('HabBMs', lista);
    return atual;
  });
}

function acaoHabLancarAvanco_(u, p) {
  var perfil = perfilHabDe_(u);
  var o = obraHab_(p.o);
  var sigla = String(u.encarregado || '').trim().toUpperCase();
  if (perfil === 'ENCARREGADO' && o.enc !== sigla) throw Erro_('Esta obra não é sua.', 'SEM_PERMISSAO');
  var grupos = {};
  var permitidos = perfil === 'LIGACAO' ? ['LIG'] : perfil === 'ENCARREGADO' ? ['TUB', 'ABR', 'ADQ'] : ['TUB', 'ABR', 'ADQ', 'LIG'];
  Object.keys(p.grupos || {}).forEach(function (g) {
    if (permitidos.indexOf(g) < 0) return;
    var v = Number(p.grupos[g]);
    if (!(v >= 0 && v <= 100)) throw Erro_('Percentual inválido em ' + g + '.', 'VALIDACAO');
    grupos[g] = Math.round(v);
  });
  var extras = (p.extras || []).filter(function (x) { return x && String(x.item || '').trim(); }).map(function (x) {
    if (!String(x.justificativa || '').trim()) throw Erro_('Informe a justificativa do item extra "' + x.item + '".', 'VALIDACAO');
    return { item: String(x.item).trim(), justificativa: String(x.justificativa).trim() };
  });
  if (!Object.keys(grupos).length && !extras.length) throw Erro_('Nada para lançar.', 'VALIDACAO');
  return travarHab_(function () {
    var lista = lerHab_('HabAvancos');
    var a = { id: uuid_(), o: p.o, grupos: grupos, extras: extras, obs: String(p.obs || ''), por: u.nome, em: agoraIso_(), situacao: 'PENDENTE', revisao: '', revisadoPor: '' };
    lista.push(a);
    gravarHab_('HabAvancos', lista);
    return a;
  });
}

function acaoHabRevisarAvanco_(u, p) {
  if (['APROVADO', 'DEVOLVIDO'].indexOf(p.situacao) < 0) throw Erro_('Decisão inválida.', 'VALIDACAO');
  if (p.situacao === 'DEVOLVIDO' && !String(p.revisao || '').trim()) throw Erro_('Diga o motivo da devolução.', 'VALIDACAO');
  return travarHab_(function () {
    var lista = lerHab_('HabAvancos');
    var a = lista.filter(function (x) { return x.id === p.id; })[0];
    if (!a) throw Erro_('Lançamento não encontrado.', 'VALIDACAO');
    a.situacao = p.situacao;
    a.revisao = String(p.revisao || '');
    a.revisadoPor = u.nome;
    gravarHab_('HabAvancos', lista);
    return a;
  });
}

function acaoHabSalvarLigacao_(u, p) {
  obraHab_(p.o);
  var d = iso_(p.d);
  if (!d) throw Erro_('Data inválida.', 'VALIDACAO');
  var prog = Number(p.programado) || 0, real = Number(p.realizado) || 0;
  var motivos = {}, somaMot = 0;
  Object.keys(p.motivos || {}).forEach(function (k) {
    var v = Number(p.motivos[k]) || 0;
    if (v > 0) { motivos[k] = v; somaMot += v; }
  });
  if (real < prog && somaMot < prog - real) throw Erro_('Informe o motivo das ' + (prog - real - somaMot) + ' ligações não realizadas.', 'VALIDACAO');
  if (motivos.Outro && !String(p.obs || '').trim()) throw Erro_('Descreva o motivo "Outro" na observação.', 'VALIDACAO');
  return travarHab_(function () {
    var lista = lerHab_('HabLigacoes');
    var l = lista.filter(function (x) { return x.o === p.o && x.d === d; })[0];
    if (!l) {
      l = { id: uuid_(), o: p.o, d: d };
      lista.push(l);
    }
    l.programado = prog;
    l.realizado = real;
    l.motivos = motivos;
    l.obs = String(p.obs || '');
    l.por = u.nome;
    l.em = agoraIso_();
    gravarHab_('HabLigacoes', lista);
    return l;
  });
}

function acaoHabResolverPendencia_(u, p) {
  return travarHab_(function () {
    var lista = lerHab_('HabPendencias');
    lista.forEach(function (x) { if (x.texto === p.texto) x.resolvida = !!p.resolvida; });
    gravarHab_('HabPendencias', lista);
    return { ok: true };
  });
}

function acaoHabSalvarConfig_(u, p) {
  var a = Number(p.amarelo), v = Number(p.vermelho);
  if (!(a >= 1 && v > a && v <= 90)) throw Erro_('Use números como 4 (amarelo) e 8 (vermelho), com o vermelho maior.', 'VALIDACAO');
  salvarConfig_({ hab_amarelo: String(a), hab_vermelho: String(v) });
  return habConfig_();
}
