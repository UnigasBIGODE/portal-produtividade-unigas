/**
 * Área CASAS/RAMAL: medição dos serviços de Ramal e de Interna e Ligação (Interior e Vale).
 * Abas: CasNotas, CasItens, CasLecoms, CasPortal, CasPendencias.
 *
 *  - CasNotas junta, por nota, o que vem da programação, do SAP e do GESC.
 *  - CasItens são as linhas das planilhas de medição (serviço, valor e Lecom).
 *  - CasLecoms é o controle de Lecom (andamento e valor de cada medição).
 *  - CasPortal guarda só o que a equipe lança no portal; a importação nunca mexe nela.
 *
 * Acesso: só quem tem a área marcada em Usuários (equipe de medição) e os admins gerais.
 */
var CAS = {
  CasNotas: { nota: 's', reg: 's', endereco: 's', cidade: 's', segmento: 's', pacote: 's', lado: 's', ramal: 'd', interna: 'd', ligacao: 'd', sap: 's', sapRef: 's', id: 's', idPlan: 's', gId: 's', gStatus: 's', gTipo: 's', gPressao: 's', gDiam: 's', gRef: 's' },
  CasItens: { nota: 's', serv: 's', mes: 's', reg: 's', data: 'd', cod: 's', descr: 's', qtd: 'n', preco: 'n', total: 'n', lecom: 's', linha: 'n' },
  CasLecoms: { lecom: 's', abertura: 'd', competencia: 's', segmento: 's', servico: 's', reg: 's', etapa: 's', responsavel: 's', qtd: 'n', valor: 'n', vencimento: 'd', status: 's' },
  CasPortal: { k: 's', lecom: 's', verificado: 'b', obs: 's', em: 's', por: 's' },
  CasPendencias: { fonte: 's', tipo: 's', texto: 's', detalhe: 's', nota: 's', resolvida: 'b' },
};
var CAS_GESC = ['gId', 'gStatus', 'gTipo', 'gPressao', 'gDiam', 'gRef'];
var CAS_BASE = ['reg', 'endereco', 'cidade', 'segmento', 'pacote', 'lado', 'ramal', 'interna', 'ligacao', 'idPlan'];

/** Registra as abas no banco. Chamada por cada ação: não depende da ordem dos arquivos no projeto. */
function iniciarCas_() {
  Object.keys(CAS).forEach(function (n) { HAB[n] = CAS[n]; ESQUEMA[n] = Object.keys(CAS[n]); });
}

function acaoCasDados_() {
  iniciarCas_();
  var c = config_(), imp = [];
  try { imp = JSON.parse(c.cas_importacoes || '[]'); } catch (e) { imp = []; }
  return {
    notas: lerHab_('CasNotas'),
    itens: lerHab_('CasItens'),
    lecoms: lerHab_('CasLecoms'),
    portal: lerHab_('CasPortal'),
    pendencias: lerHab_('CasPendencias'),
    desde: iso_(c.cas_desde) || '2026-09-01',
    importacoes: imp,
  };
}

/**
 * { notas: [...], lotes: [{ mes, reg, serv, itens }], lecoms: [...], pendencias: [...], fontes: ['...'], desde, arquivos: ['...'] }
 * Campo vazio no arquivo nunca apaga o que já estava gravado; status mais antigo não substitui um mais novo.
 */
function acaoCasImportar_(u, p) {
  iniciarCas_();
  var notas = p.notas || [], lotes = p.lotes || [], lecoms = p.lecoms || [];
  if (!notas.length && !lotes.length && !lecoms.length) throw Erro_('Os arquivos não trouxeram nada para gravar.', 'VALIDACAO');
  notas.forEach(function (n) { if (!/^\d{10}$/.test(String(n.nota || ''))) throw Erro_('Nota inválida no arquivo: ' + n.nota, 'VALIDACAO'); });
  lotes.forEach(function (l) {
    if (!/^\d{4}-\d{2}$/.test(l.mes || '') || ['INTERIOR', 'VALE'].indexOf(l.reg) < 0 || ['RAMAL', 'INTERNA'].indexOf(l.serv) < 0) throw Erro_('Planilha de medição sem mês ou região.', 'VALIDACAO');
  });
  lecoms.forEach(function (l) { if (!/^\d{5,}$/.test(String(l.lecom || ''))) throw Erro_('Lecom inválido: ' + l.lecom, 'VALIDACAO'); });
  return travarHab_(function () {
    var c = { notas: 0, itens: 0, lecoms: 0 };
    if (notas.length) {
      var lista = lerHab_('CasNotas'), por = {};
      lista.forEach(function (n) { por[n.nota] = n; });
      notas.forEach(function (n) {
        var a = por[n.nota];
        if (!a) { a = { nota: n.nota }; por[n.nota] = a; lista.push(a); c.notas++; }
        CAS_BASE.forEach(function (k) { if (n[k]) a[k] = n[k]; });
        if (n.sap && String(n.sapRef || '') >= String(a.sapRef || '')) { a.sap = n.sap; a.sapRef = n.sapRef; if (n.id) a.id = n.id; }
        else if (n.id && !a.id) a.id = n.id;
        if (n.gStatus && String(n.gRef || '') >= String(a.gRef || '')) {
          var idAntes = a.gId;
          CAS_GESC.forEach(function (k) { a[k] = n[k]; });
          if (!a.gId) a.gId = idAntes;
        }
      });
      gravarHab_('CasNotas', lista);
    }
    if (lotes.length) {
      var troca = {};
      lotes.forEach(function (l) { troca[l.mes + l.reg + l.serv] = true; });
      var itens = lerHab_('CasItens').filter(function (i) { return !troca[i.mes + i.reg + i.serv]; });
      lotes.forEach(function (l) {
        (l.itens || []).forEach(function (i) { i.mes = l.mes; i.reg = l.reg; i.serv = l.serv; itens.push(i); c.itens++; });
      });
      gravarHab_('CasItens', itens);
    }
    if (lecoms.length) {
      var atuais = lerHab_('CasLecoms'), pl = {};
      atuais.forEach(function (l, i) { pl[l.lecom] = i; });
      lecoms.forEach(function (l) { if (pl[l.lecom] === undefined) { pl[l.lecom] = atuais.length; atuais.push(l); } else atuais[pl[l.lecom]] = l; c.lecoms++; });
      gravarHab_('CasLecoms', atuais);
    }
    var fontes = p.fontes || [], pend = lerHab_('CasPendencias'), resolvidas = {};
    pend.forEach(function (x) { if (x.resolvida) resolvidas[x.texto] = true; });
    pend = pend.filter(function (x) { return fontes.indexOf(x.fonte) < 0; });
    (p.pendencias || []).forEach(function (x) { x.resolvida = !!resolvidas[x.texto]; pend.push(x); });
    gravarHab_('CasPendencias', pend);
    var imp = [];
    try { imp = JSON.parse(config_().cas_importacoes || '[]'); } catch (e) { imp = []; }
    imp.unshift({ em: agoraIso_(), por: u.nome, arquivos: (p.arquivos || []).join(' · ').slice(0, 600) });
    var cfg = { cas_importacoes: JSON.stringify(imp.slice(0, 10)) };
    if (iso_(p.desde)) cfg.cas_desde = iso_(p.desde);
    salvarConfig_(cfg);
    registrar_(u, 'casas', (p.arquivos || []).join(' · ').slice(0, 300), notas.length + c.itens + c.lecoms, c.notas, notas.length - c.notas, 0, '', '');
    return acaoCasDados_();
  });
}

/** { chaves: ['7750421431|RAMAL'], campos: { lecom?, verificado?, obs? } } – vale para uma ou várias notas. */
function acaoCasSalvar_(u, p) {
  iniciarCas_();
  var chaves = p.chaves || [], campos = p.campos || {};
  if (!chaves.length) throw Erro_('Escolha pelo menos uma nota.', 'VALIDACAO');
  var lecom = campos.lecom === undefined ? undefined : String(campos.lecom || '').trim();
  if (lecom && !/^\d{5,}$/.test(lecom)) throw Erro_('O Lecom tem só números.', 'VALIDACAO');
  return travarHab_(function () {
    var existe = {};
    lerHab_('CasNotas').forEach(function (n) { existe[n.nota] = true; });
    var lista = lerHab_('CasPortal'), por = {};
    lista.forEach(function (x) { por[x.k] = x; });
    chaves.forEach(function (k) {
      var m = /^(\d{10})\|(RAMAL|INTERNA)$/.exec(k);
      if (!m || !existe[m[1]]) throw Erro_('Nota não encontrada: ' + k, 'NAO_ENCONTRADA');
      var x = por[k];
      if (!x) { x = { k: k, lecom: '', verificado: false, obs: '' }; por[k] = x; lista.push(x); }
      if (lecom !== undefined) x.lecom = lecom;
      if (campos.verificado !== undefined) x.verificado = !!campos.verificado;
      if (campos.obs !== undefined) x.obs = String(campos.obs || '').trim().slice(0, 500);
      x.em = agoraIso_();
      x.por = u.nome;
    });
    gravarHab_('CasPortal', lista);
    return lista;
  });
}

function acaoCasResolver_(u, p) {
  iniciarCas_();
  return travarHab_(function () {
    var lista = lerHab_('CasPendencias');
    lista.forEach(function (x) { if (x.texto === p.texto) x.resolvida = !!p.resolvida; });
    gravarHab_('CasPendencias', lista);
    return { ok: true };
  });
}
