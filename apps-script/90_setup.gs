/**
 * Instalação. No editor do Apps Script, rode setup() uma vez:
 *  - cria as abas da planilha e a pasta de imagens no Drive;
 *  - cria o administrador (e-mail de quem rodou) com a senha provisória "Trocar1234".
 */

var USUARIOS_SEED = [
  { nome: 'Gestor Interior', email: 'interior@unigas.demo', perfil: 'USUARIO', contratos: 'INTERIOR' },
  { nome: 'Gestor Vale', email: 'vale@unigas.demo', perfil: 'USUARIO', contratos: 'VALE' },
  { nome: 'Habitado Coordenação', email: 'coordenacao@unigas.demo', perfil: 'USUARIO', contratos: '', areas: 'HABITADO', perfil_hab: 'COORDENACAO', rotulo: 'Habitado – Coordenação' },
  { nome: 'Habitado Encarregado', email: 'encarregado@unigas.demo', perfil: 'USUARIO', contratos: '', areas: 'HABITADO', perfil_hab: 'ENCARREGADO', encarregado: 'J', rotulo: 'Habitado – Encarregado (J)' },
  { nome: 'Equipe de Medição', email: 'medicao@unigas.demo', perfil: 'USUARIO', contratos: '', areas: 'CASAS', perfil_hab: '', rotulo: 'Casas/Ramal – Medição' },
  { nome: 'Comércio Supervisor', email: 'supervisor@unigas.demo', perfil: 'USUARIO', contratos: '', areas: 'COMERCIO', perfil_hab: 'SUPERVISOR', rotulo: 'Comércio – Supervisor' },
  { nome: 'Comércio Administrativo', email: 'administrativo@unigas.demo', perfil: 'USUARIO', contratos: '', areas: 'COMERCIO', perfil_hab: 'ADMINISTRATIVO', rotulo: 'Comércio – Administrativo' },
];

/** Garante que o administrador geral (SUPER_ADMIN) exista; senha provisória Trocar1234. */
function garantirSuperAdmin() {
  var t = lerTabela_('Usuarios', true);
  var u = t.linhas.filter(function (x) { return String(x.email).toLowerCase() === SUPER_ADMIN; })[0];
  if (u) {
    u.perfil = 'ADMIN';
    u.ativo = true;
  } else {
    var salt = uuid_();
    t.linhas.push({ id: uuid_(), nome: 'Administrador geral', email: SUPER_ADMIN, perfil: 'ADMIN', contratos: '', salt: salt, hash: hash_('Trocar1234', salt), ativo: true, criado_em: agoraIso_() });
    console.log('Administrador geral criado: ' + SUPER_ADMIN + ' / senha provisória: Trocar1234');
  }
  gravarTabela_(t);
}

function setup() {
  _memo = {};
  try { ss_().setSpreadsheetTimeZone(TZ); } catch (e) { /* sem permissão: ignora */ }
  Object.keys(ESQUEMA).forEach(function (nome) { aba_(nome, ESQUEMA[nome]); });
  // Config com os valores padrão
  var t = lerTabela_('Config', true);
  Object.keys(CONFIG_PADRAO).forEach(function (k) {
    if (!t.linhas.some(function (r) { return r.chave === k; })) t.linhas.push({ chave: k, valor: CONFIG_PADRAO[k] });
  });
  gravarTabela_(t);
  _memo.config = null;
  try { pastaImagens_(); } catch (e) { /* Drive indisponível: a pasta é criada no 1º envio */ }
  // administrador
  var email = '';
  try { email = Session.getEffectiveUser().getEmail(); } catch (e) { email = ''; }
  email = String(email || 'admin@unigas.com.br').toLowerCase();
  var u = lerTabela_('Usuarios', true);
  if (!u.linhas.some(function (x) { return x.perfil === 'ADMIN'; })) {
    var salt = uuid_();
    u.linhas.push({ id: uuid_(), nome: 'Administrador', email: email, perfil: 'ADMIN', contratos: '', salt: salt, hash: hash_('Trocar1234', salt), ativo: true, criado_em: agoraIso_() });
    gravarTabela_(u);
    console.log('Administrador criado: ' + email + ' / senha provisória: Trocar1234 (troque em Configurações da conta).');
  }
  _memo = {};
  garantirSuperAdmin();
  return 'ok';
}

/** Menu na planilha (Extensões não é necessário): "Portal › Instalar". */
function onOpen() {
  try {
    SpreadsheetApp.getUi().createMenu('Portal Produtividade').addItem('Instalar / conferir abas', 'setup').addToUi();
  } catch (e) { /* aberto sem interface */ }
}

/** Dados fictícios para demonstração e testes (NÃO use na planilha de produção). */
function gerarDadosExemplo(ciclos) {
  ciclos = ciclos || 3;
  var semente = 4402;
  function R() { semente = (semente * 1103515245 + 12345) % 2147483648; return semente / 2147483648; }
  function pick(a) { return a[Math.floor(R() * a.length)]; }
  function wpick(arr) { var s = 0; arr.forEach(function (x) { s += x[1]; }); var r = R() * s; for (var i = 0; i < arr.length; i++) { r -= arr[i][1]; if (r <= 0) return arr[i][0]; } return arr[0][0]; }
  var nomes = ['ANDRÉ LUIZ SOUZA', 'BRUNO HENRIQUE LIMA', 'CARLOS EDUARDO ROCHA', 'DANIEL FERREIRA', 'EDSON MARTINS', 'FÁBIO ALVES', 'GUSTAVO PEREIRA', 'HÉLIO SANTOS', 'IGOR CARVALHO', 'JOÃO PAULO DIAS', 'MARCELO NUNES', 'NELSON BARBOSA', 'RAFAEL MOREIRA', 'SANDRO MELO'];
  var cid = {
    INTERIOR: [['CAMPINAS', 9], ['PIRACICABA', 7], ['LIMEIRA', 4], ['AMERICANA', 5], ['SUMARE', 4], ['RIO CLARO', 3], ['INDAIATUBA', 4], ['HORTOLANDIA', 3], ['PAULINIA', 2], ['SANTA BARBARA D OESTE', 2], ['MOGI-GUACU', 1], ['JUNDIAI', 4]],
    VALE: [['SÃO JOSÉ DOS CAMPOS', 10], ['TAUBATÉ', 7], ['JACAREÍ', 6], ['PINDAMONHANGABA', 4], ['CAÇAPAVA', 3], ['GUARATINGUETÁ', 2], ['LORENA', 2], ['CARAGUATATUBA', 2]],
  };
  var segs = [['TROCA', 26, 0.14, ['TROCA DE MEDIDOR', 'TROCA DE REGULADOR']], ['SENSOR', 18, 0.11, ['INSTALAÇÃO DE SENSOR', 'MANUTENÇÃO DE SENSOR']], ['CORTE', 22, 0.27, ['CORTE POR INADIMPLÊNCIA', 'RELIGAÇÃO']], ['ATM', 22, 0.08, ['ATENDIMENTO EMERGENCIAL', 'VERIFICAÇÃO DE VAZAMENTO']], ['COMERCIO', 12, 0.1, ['VISTORIA COMERCIAL', 'LIGAÇÃO COMERCIAL']]];
  var motivos = [['CLIENTE AUSENTE', 5], ['ACESSO IMPEDIDO', 3], ['ENDEREÇO NÃO LOCALIZADO', 2], ['CLIENTE RECUSOU ATENDIMENTO', 2], ['MATERIAL INDISPONÍVEL', 1], ['MEDIDOR INACESSÍVEL', 2]];
  var equipe = nomes.map(function (g, i) { return { g: g, c: i < 8 ? 'INTERIOR' : 'VALE', habil: 0.6 + R(), prod: 0.8 + R() * 0.3, sal: 7200 + R() * 2000, casa: [] }; });
  equipe.forEach(function (e) { e.casa = [wpick(cid[e.c]), wpick(cid[e.c])]; });
  var dia = Number(config_().ciclo_dia) || 16;
  var hoje = new Date(hojeIso_() + 'T12:00:00');
  var ini = new Date(hoje.getFullYear(), hoje.getMonth() - (hoje.getDate() < dia ? 1 : 0), dia, 12);
  var linhas = [], custos = [], nota = 40100000;
  for (var k = ciclos - 1; k >= 0; k--) {
    var de = new Date(ini.getFullYear(), ini.getMonth() - k, dia, 12);
    var fim = new Date(de.getFullYear(), de.getMonth() + 1, dia - 1, 12);
    var ult = fim > hoje ? hoje : fim;
    var dias = Math.round((ult - de) / 864e5) + 1, total = Math.round((fim - de) / 864e5) + 1;
    var deIso = Utilities.formatDate(de, TZ, 'yyyy-MM-dd'), fimIso = Utilities.formatDate(fim, TZ, 'yyyy-MM-dd');
    equipe.forEach(function (e) {
      var meta = e.c === 'INTERIOR' ? 150 : 160;
      var vol = Math.round(meta * e.prod * (dias / total));
      for (var i = 0; i < vol; i++) {
        var s = wpick(segs.map(function (x) { return [x, x[1]]; }));
        var nexec = R() < Math.min(0.6, s[2] * e.habil);
        var d = new Date(de.getTime() + Math.floor(R() * dias) * 864e5);
        linhas.push([String(++nota), Utilities.formatDate(d, TZ, 'yyyy-MM-dd'), nexec ? 'NEXEC' : 'EXEC', pick(s[3]), R() < 0.6 ? pick(e.casa) : wpick(cid[e.c]), e.g, s[0], nexec ? wpick(motivos) : '', e.c]);
      }
      custos.push({ gasista: e.g, contrato: e.c, inicio: deIso, fim: fimIso, salario: Math.round(e.sal * 100) / 100, combustivel: Math.round((e.c === 'INTERIOR' ? 1400 + R() * 1200 : 1100 + R() * 1000) * 100) / 100, pedagio: Math.round((e.c === 'INTERIOR' ? 250 + R() * 450 : 120 + R() * 330) * 100) / 100, outras: Math.round((300 + R() * 600) * 100) / 100, meta: meta });
    });
  }
  var admin = { id: 'setup', nome: 'Dados de exemplo', perfil: 'ADMIN' };
  for (var j = 0; j < linhas.length; j += 2000) {
    _memo = {};
    acaoImportarNotas_(admin, { lote: 'exemplo', linhas: linhas.slice(j, j + 2000) });
  }
  _memo = {};
  acaoImportarCustos_(admin, { linhas: custos });
  _memo = {};
  // preços de exemplo (LIGAÇÃO COMERCIAL fica sem preço de propósito, para mostrar o aviso)
  acaoImportarPrecos_(admin, { linhas: [
    { tipo: 'TROCA DE MEDIDOR', valor: 95 }, { tipo: 'TROCA DE REGULADOR', valor: 70 },
    { tipo: 'INSTALAÇÃO DE SENSOR', valor: 120 }, { tipo: 'MANUTENÇÃO DE SENSOR', valor: 60 },
    { tipo: 'CORTE POR INADIMPLÊNCIA', valor: 45 }, { tipo: 'RELIGAÇÃO', valor: 40 },
    { tipo: 'ATENDIMENTO EMERGENCIAL', valor: 85 }, { tipo: 'VERIFICAÇÃO DE VAZAMENTO', valor: 65 },
    { tipo: 'VERIFICAÇÃO DE VAZAMENTO', contrato: 'VALE', valor: 72 }, { tipo: 'VISTORIA COMERCIAL', valor: 110 },
  ] });
  _memo = {};
  acaoRegistrarImportacao_(admin, { tipo: 'notas', arquivo: 'dados_de_exemplo.xlsx', linhas: linhas.length, novas: linhas.length, atualizadas: 0, ignoradas: 0 });
  _memo = {};
  var u = lerTabela_('Usuarios', true);
  USUARIOS_SEED.forEach(function (s) {
    if (u.linhas.some(function (x) { return x.email === s.email; })) return;
    u.linhas.push({ id: uuid_(), nome: s.nome, email: s.email, perfil: s.perfil, contratos: s.contratos, areas: s.areas || '', perfil_hab: s.perfil_hab || '', encarregado: s.encarregado || '', ativo: true, criado_em: agoraIso_() });
  });
  gravarTabela_(u);
  return linhas.length;
}
