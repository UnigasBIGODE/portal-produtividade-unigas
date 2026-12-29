/**
 * Roteador do Web App. O site envia POST (text/plain) com { action, payload, token }.
 * Resposta: { ok: true, data } ou { ok: false, error, code }.
 */

var ACOES = {
  // públicas
  login: { publica: true, fn: acaoLogin_ },
  // usuário logado
  me: { fn: function (u) { return sessao_(u); } },
  logout: { fn: acaoLogout_ },
  trocarSenha: { fn: acaoTrocarSenha_ },
  salvarFotoPerfil: { fn: acaoSalvarFotoPerfil_ },
  dados: { area: 'PRODUTIVIDADE', fn: acaoDados_ },
  gasistas: { area: 'PRODUTIVIDADE', fn: acaoGasistas_ },
  anexos: { area: 'PRODUTIVIDADE', fn: acaoAnexos_ },
  anexoBaixar: { area: 'PRODUTIVIDADE', fn: acaoAnexoBaixar_ },
  municipios: { area: 'PRODUTIVIDADE', fn: acaoMunicipios_ },
  // administração
  importarNotas: { admin: true, area: 'PRODUTIVIDADE', fn: acaoImportarNotas_ },
  importarCustos: { admin: true, area: 'PRODUTIVIDADE', fn: acaoImportarCustos_ },
  registrarImportacao: { admin: true, area: 'PRODUTIVIDADE', fn: acaoRegistrarImportacao_ },
  importacoes: { admin: true, area: 'PRODUTIVIDADE', fn: acaoImportacoes_ },
  excluirNotasPeriodo: { admin: true, area: 'PRODUTIVIDADE', fn: acaoExcluirNotasPeriodo_ },
  custos: { area: 'PRODUTIVIDADE', fn: acaoCustos_ },
  salvarCustos: { admin: true, area: 'PRODUTIVIDADE', fn: acaoSalvarCustos_ },
  salvarMunicipios: { admin: true, area: 'PRODUTIVIDADE', fn: acaoSalvarMunicipios_ },
  salvarGasista: { admin: true, area: 'PRODUTIVIDADE', fn: acaoSalvarGasista_ },
  enviarAnexo: { admin: true, area: 'PRODUTIVIDADE', fn: acaoEnviarAnexo_ },
  excluirAnexo: { admin: true, area: 'PRODUTIVIDADE', fn: acaoExcluirAnexo_ },
  usuarios: { super: true, fn: acaoUsuarios_ },
  salvarUsuario: { super: true, fn: acaoSalvarUsuario_ },
  salvarConfig: { admin: true, area: 'PRODUTIVIDADE', fn: acaoSalvarConfig_ },
  precos: { area: 'PRODUTIVIDADE', fn: acaoPrecos_ },
  placas: { area: 'PRODUTIVIDADE', fn: acaoPlacas_ },
  frota: { admin: true, area: 'PRODUTIVIDADE', fn: acaoFrota_ },
  importarFrota: { admin: true, area: 'PRODUTIVIDADE', fn: acaoImportarFrota_ },
  salvarPlacas: { admin: true, area: 'PRODUTIVIDADE', fn: acaoSalvarPlacas_ },
  salvarPrecos: { admin: true, area: 'PRODUTIVIDADE', fn: acaoSalvarPrecos_ },
  importarPrecos: { admin: true, area: 'PRODUTIVIDADE', fn: acaoImportarPrecos_ },
  salvarContratosGasistas: { admin: true, area: 'PRODUTIVIDADE', fn: acaoSalvarContratosGasistas_ },
  // Habitado (perfil checado em podeHab_)
  habDados: { hab: 'ver', fn: acaoHabDados_ },
  habImportar: { hab: ['ADMIN'], fn: acaoHabImportar_ },
  habSalvarObra: { hab: ['ADMIN', 'SUPERVISOR'], fn: acaoHabSalvarObra_ },
  habSalvarEtapa: { hab: ['ADMIN', 'SUPERVISOR', 'ADMINISTRATIVO'], fn: acaoHabSalvarEtapa_ },
  habSalvarBM: { hab: ['ADMIN', 'SUPERVISOR'], fn: acaoHabSalvarBM_ },
  habLancarAvanco: { hab: ['ADMIN', 'SUPERVISOR', 'ENCARREGADO', 'LIGACAO'], fn: acaoHabLancarAvanco_ },
  habRevisarAvanco: { hab: ['ADMIN', 'SUPERVISOR'], fn: acaoHabRevisarAvanco_ },
  habSalvarLigacao: { hab: ['ADMIN', 'SUPERVISOR', 'LIGACAO'], fn: acaoHabSalvarLigacao_ },
  habResolverPendencia: { hab: ['ADMIN', 'SUPERVISOR'], fn: acaoHabResolverPendencia_ },
  habSalvarConfig: { hab: ['ADMIN'], fn: acaoHabSalvarConfig_ },
  // Adequações por apartamento (perfil e obra conferidos dentro de cada ação)
  habApartamentos: { hab: 'ver', fn: acaoHabApartamentos_ },
  habCampo: { hab: 'ver', fn: acaoHabCampo_ },
  habSalvarCadastro: { hab: ['ADMIN', 'ADMINISTRATIVO', 'SUPERVISOR'], fn: acaoHabSalvarCadastro_ },
  habRegistrarVisita: { hab: ['ADMIN', 'SUPERVISOR', 'ENCARREGADO', 'INSTALADOR'], fn: acaoHabRegistrarVisita_ },
  habComplementar: { hab: 'ver', fn: acaoHabComplementar_ },
  habMidia: { hab: 'ver', fn: acaoHabMidia_ },
  habSalvarRamal: { hab: ['ADMIN', 'SUPERVISOR', 'ENCARREGADO', 'INSTALADOR', 'ADMINISTRATIVO'], fn: acaoHabSalvarRamal_ },
  habRamalEnviado: { hab: ['ADMIN', 'ADMINISTRATIVO', 'SUPERVISOR'], fn: acaoHabRamalEnviado_ },
  habGerarDossie: { hab: ['ADMIN', 'ADMINISTRATIVO', 'SUPERVISOR'], fn: acaoHabGerarDossie_ },
  // Comércio (perfil checado em podeCom_). Chamadas indiretas: se faltar colar o 32_comercio.gs, só o Comércio para.
  comDados: { com: 'ver', fn: function (u, p) { return acaoComDados_(u, p); } },
  comImportar: { com: ['ADMIN'], fn: function (u, p) { return acaoComImportar_(u, p); } },
  comSalvarObra: { com: ['ADMIN', 'SUPERVISOR', 'ADMINISTRATIVO'], fn: function (u, p) { return acaoComSalvarObra_(u, p); } },
  comSalvarEtapa: { com: ['ADMIN', 'SUPERVISOR', 'ADMINISTRATIVO'], fn: function (u, p) { return acaoComSalvarEtapa_(u, p); } },
  comSalvarCodigos: { com: ['ADMIN'], fn: function (u, p) { return acaoComSalvarCodigos_(u, p); } },
  // Casas/Ramal: só a equipe de medição (área marcada no cadastro) e os admins gerais
  casDados: { cas: true, fn: function (u, p) { return acaoCasDados_(u, p); } },
  casImportar: { cas: true, fn: function (u, p) { return acaoCasImportar_(u, p); } },
  casSalvar: { cas: true, fn: function (u, p) { return acaoCasSalvar_(u, p); } },
  casResolver: { cas: true, fn: function (u, p) { return acaoCasResolver_(u, p); } },
  comResolverPendencia: { com: ['ADMIN', 'SUPERVISOR'], fn: function (u, p) { return acaoComResolverPendencia_(u, p); } },
};

function doPost(e) {
  _memo = {};
  var req;
  try {
    req = JSON.parse((e && e.postData && e.postData.contents) || '{}');
  } catch (err) {
    return json_({ ok: false, error: 'Requisição inválida.', code: 'REQUISICAO' });
  }
  var acao = ACOES[req.action];
  if (!acao) return json_({ ok: false, error: 'Ação desconhecida: ' + req.action, code: 'ACAO' });
  try {
    var usuario = null;
    if (!acao.publica) {
      usuario = usuarioDoToken_(req.token);
      if (!usuario) return json_({ ok: false, error: 'Sua sessão expirou. Entre novamente.', code: 'SESSAO_INVALIDA' });
      if (acao.super && !ehSuper_(usuario)) return json_({ ok: false, error: 'Apenas o administrador geral pode fazer isso.', code: 'SEM_PERMISSAO' });
      if (acao.admin && usuario.perfil !== 'ADMIN' && !ehSuper_(usuario)) return json_({ ok: false, error: 'Apenas administradores podem fazer isso.', code: 'SEM_PERMISSAO' });
      if (acao.area && areasDe_(usuario).indexOf(acao.area) < 0) return json_({ ok: false, error: 'Seu acesso não inclui esta área do portal.', code: 'SEM_PERMISSAO' });
      if (acao.hab && !podeHab_(usuario, acao.hab)) return json_({ ok: false, error: 'Seu perfil no Habitado não permite fazer isso.', code: 'SEM_PERMISSAO' });
      if (acao.com && !podeCom_(usuario, acao.com)) return json_({ ok: false, error: 'Seu perfil no Comércio não permite fazer isso.', code: 'SEM_PERMISSAO' });
      if (acao.cas && areasDe_(usuario).indexOf('CASAS') < 0) return json_({ ok: false, error: 'Só a equipe de medição acessa Casas/Ramal.', code: 'SEM_PERMISSAO' });
    }
    var data = acao.fn(usuario, req.payload || {}, req.token);
    return json_({ ok: true, data: data });
  } catch (err) {
    if (!err.code) console.error(err && err.stack ? err.stack : err);
    return json_({ ok: false, error: err.message || String(err), code: err.code || 'ERRO' });
  }
}

function doGet() {
  return json_({ ok: true, servico: 'Portal de Produtividade e Custos · Unigás', hora: agoraIso_() });
}

// ---------------------------------------------------------------- autenticação

function hash_(senha, salt) {
  var bytes = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, salt + '|' + senha, Utilities.Charset.UTF_8);
  return bytes.map(function (b) { return ('0' + (b & 0xff).toString(16)).slice(-2); }).join('');
}

function usuarioPublico_(u) {
  return {
    id: u.id,
    nome: u.nome,
    email: u.email,
    perfil: u.perfil === 'ADMIN' || ehSuper_(u) ? 'ADMIN' : 'USUARIO',
    super: ehSuper_(u) || undefined,
    contratos: contratosDe_(u),
    foto: u.foto || undefined,
    areas: areasDe_(u),
    perfilHab: perfilHabDe_(u),
    perfilCom: perfilComDe_(u),
    casas: areasDe_(u).indexOf('CASAS') >= 0 || undefined,
    encarregado: String(u.encarregado || '').trim().toUpperCase() || undefined,
  };
}

/**
 * Administradores gerais: os e-mails de SUPER_ADMINS (e o dono da planilha). Vê todas as áreas e é o único que
 * gerencia usuários. Os demais administradores só administram as áreas marcadas no cadastro.
 */
var SUPER_ADMINS = ['unigasbigode@gmail.com', 'kaique.ramos@portoservico.com.br'];
var SUPER_ADMIN = SUPER_ADMINS[0];
function ehSuper_(u) {
  var e = String((u && u.email) || '').trim().toLowerCase();
  if (!e) return false;
  if (SUPER_ADMINS.indexOf(e) >= 0) return true;
  try { return e === String(Session.getEffectiveUser().getEmail() || '').toLowerCase(); } catch (err) { return false; }
}

/** Áreas que o usuário acessa. Admin geral acessa todas; vazio = só Produtividade (usuários antigos). */
function areasDe_(u) {
  if (ehSuper_(u)) return AREAS.slice();
  var a = String(u.areas || '').toUpperCase().split(/[,;\s]+/).filter(function (x) { return AREAS.indexOf(x) >= 0; });
  return a.length ? a : ['PRODUTIVIDADE'];
}

/** Perfil no Habitado (null se não acessa a área). Admin geral sem perfil definido = ADMIN. */
function perfilHabDe_(u) {
  if (areasDe_(u).indexOf('HABITADO') < 0) return null;
  var p = String(u.perfil_hab || '').toUpperCase();
  if (PERFIS_HAB.indexOf(p) >= 0) return p;
  return u.perfil === 'ADMIN' || ehSuper_(u) ? 'ADMIN' : 'ENCARREGADO';
}

/** regra: 'ver' (qualquer perfil do Habitado), 'valores' (admin, coordenação, supervisor) ou lista de perfis. */
function podeHab_(u, regra) {
  var p = perfilHabDe_(u);
  if (!p) return false;
  if (regra === 'ver') return true;
  if (regra === 'valores') return ['ADMIN', 'COORDENACAO', 'SUPERVISOR'].indexOf(p) >= 0;
  return regra.indexOf(p) >= 0;
}

/**
 * Perfil no Comércio: o mesmo cadastrado para o Habitado, com a área liberada à parte.
 * Sem perfil escolhido, só o admin geral entra. O Instalador ainda não tem telas no Comércio.
 */
function perfilComDe_(u) {
  if (areasDe_(u).indexOf('COMERCIO') < 0) return null;
  var p = String(u.perfil_hab || '').toUpperCase();
  if (PERFIS_HAB.indexOf(p) >= 0) return p === 'INSTALADOR' ? null : p;
  return ehSuper_(u) ? 'ADMIN' : null;
}

/** regra: 'ver', 'valores', 'telefone', 'documentos' (CPF/CNPJ) ou lista de perfis. */
function podeCom_(u, regra) {
  var p = perfilComDe_(u);
  if (!p) return false;
  if (regra === 'ver') return true;
  if (regra === 'valores') return ['ADMIN', 'COORDENACAO', 'SUPERVISOR'].indexOf(p) >= 0;
  if (regra === 'telefone') return ['ADMIN', 'COORDENACAO', 'ADMINISTRATIVO', 'SUPERVISOR'].indexOf(p) >= 0;
  if (regra === 'documentos') return ['ADMIN', 'COORDENACAO', 'ADMINISTRATIVO'].indexOf(p) >= 0;
  return regra.indexOf(p) >= 0;
}

function contratosDe_(u) {
  var c = String(u.contratos || '').split(/[,;]/).map(function (x) { return contratoValido_(x); }).filter(Boolean);
  return c.length ? c : CONTRATOS.slice();
}

function sessao_(u, token) {
  var s = { usuario: usuarioPublico_(u), config: configPublica_() };
  if (token) s.token = token;
  return s;
}

function acaoLogin_(_, p) {
  var email = String(p.email || '').trim().toLowerCase();
  var senha = String(p.senha || '');
  if (!email || !senha) throw Erro_('Informe e-mail e senha.', 'LOGIN');
  var t = lerTabela_('Usuarios', true);
  var u = t.linhas.filter(function (x) { return String(x.email).toLowerCase() === email; })[0];
  if (!u || String(u.ativo) === 'false' || u.ativo === false || !u.hash || hash_(senha, u.salt) !== u.hash) {
    Utilities.sleep(400);
    throw Erro_('E-mail ou senha incorretos.', 'LOGIN');
  }
  u.ultimo_acesso = agoraIso_();
  gravarTabela_(t);
  var token = Utilities.getUuid() + Utilities.getUuid().slice(0, 8);
  var expira = new Date(Date.now() + 30 * 24 * 3600 * 1000);
  var s = lerTabela_('Sessoes', true);
  var agora = new Date();
  s.linhas = s.linhas.filter(function (x) { return new Date(x.expira_em) > agora; });
  s.linhas.push({ token: token, usuario_id: u.id, criado_em: agoraIso_(), expira_em: Utilities.formatDate(expira, TZ, "yyyy-MM-dd'T'HH:mm:ss") });
  gravarTabela_(s);
  CacheService.getScriptCache().put('tk:' + token, u.id, 21600);
  return sessao_(u, token);
}

function usuarioDoToken_(token) {
  if (!token) return null;
  var cache = CacheService.getScriptCache();
  var id = cache.get('tk:' + token);
  if (!id) {
    var s = lerTabela_('Sessoes').linhas.filter(function (x) { return x.token === token; })[0];
    if (!s || new Date(s.expira_em) < new Date()) return null;
    id = s.usuario_id;
    cache.put('tk:' + token, id, 21600);
  }
  var u = lerTabela_('Usuarios').linhas.filter(function (x) { return x.id === id; })[0];
  if (!u || String(u.ativo) === 'false' || u.ativo === false) return null;
  return u;
}

function acaoLogout_(u, p, token) {
  CacheService.getScriptCache().remove('tk:' + token);
  var s = lerTabela_('Sessoes', true);
  s.linhas = s.linhas.filter(function (x) { return x.token !== token; });
  gravarTabela_(s);
  return true;
}

function acaoTrocarSenha_(u, p) {
  if (!p.atual || hash_(String(p.atual), u.salt) !== u.hash) throw Erro_('A senha atual não confere.', 'SENHA');
  validarSenha_(p.nova);
  definirSenha_(u.id, String(p.nova));
  return true;
}

function validarSenha_(s) {
  s = String(s || '');
  if (s.length < 8 || !/[A-Za-z]/.test(s) || !/\d/.test(s)) throw Erro_('A senha precisa ter pelo menos 8 caracteres, com letras e números.', 'SENHA');
}

function definirSenha_(id, senha) {
  var t = lerTabela_('Usuarios', true);
  var u = t.linhas.filter(function (x) { return x.id === id; })[0];
  if (!u) throw Erro_('Usuário não encontrado.', 'NAO_ENCONTRADA');
  u.salt = uuid_();
  u.hash = hash_(senha, u.salt);
  gravarTabela_(t);
}

function definirSenhaPorEmail_(email, senha) {
  var u = lerTabela_('Usuarios', true).linhas.filter(function (x) { return String(x.email).toLowerCase() === email.toLowerCase(); })[0];
  if (u) definirSenha_(u.id, senha);
}

function acaoSalvarFotoPerfil_(u, p) {
  var foto = String(p.foto || '');
  if (foto && (foto.indexOf('data:image/') !== 0 || foto.length > 60000)) throw Erro_('Foto inválida ou grande demais.', 'FOTO');
  var t = lerTabela_('Usuarios', true);
  var x = t.linhas.filter(function (r) { return r.id === u.id; })[0];
  x.foto = foto;
  gravarTabela_(t);
  return sessao_(x);
}

// ---------------------------------------------------------------- usuários (admin)

function acaoUsuarios_() {
  return lerTabela_('Usuarios').linhas.map(function (u) {
    var p = usuarioPublico_(u);
    p.contratosBrutos = String(u.contratos || '');
    p.areasBrutas = String(u.areas || '');
    p.ativo = !(String(u.ativo) === 'false' || u.ativo === false);
    p.temSenha = !!u.hash;
    p.criado_em = u.criado_em || null;
    p.ultimo_acesso = u.ultimo_acesso || null;
    return p;
  });
}

function acaoSalvarUsuario_(admin, p) {
  var t = lerTabela_('Usuarios', true);
  var email = String(p.email || '').trim().toLowerCase();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw Erro_('E-mail inválido.', 'VALIDACAO');
  if (!String(p.nome || '').trim()) throw Erro_('Informe o nome.', 'VALIDACAO');
  var u = p.id ? t.linhas.filter(function (x) { return x.id === p.id; })[0] : null;
  var dup = t.linhas.filter(function (x) { return String(x.email).toLowerCase() === email && (!u || x.id !== u.id); })[0];
  if (dup) throw Erro_('Já existe um usuário com este e-mail.', 'VALIDACAO');
  if (!u) {
    if (!p.senha) throw Erro_('Defina uma senha provisória para o novo usuário.', 'VALIDACAO');
    u = { id: uuid_(), criado_em: agoraIso_(), ativo: true };
    t.linhas.push(u);
  }
  if (u.id === admin.id && p.perfil !== 'ADMIN') throw Erro_('Você não pode remover o seu próprio acesso de administrador.', 'VALIDACAO');
  if (ehSuper_({ email: email }) && p.ativo === false) throw Erro_('O administrador geral não pode ser bloqueado.', 'VALIDACAO');
  u.nome = String(p.nome).trim();
  u.email = email;
  u.perfil = p.perfil === 'ADMIN' ? 'ADMIN' : 'USUARIO';
  u.contratos = (p.contratos || []).map(contratoValido_).filter(Boolean).join(',');
  if (p.areas && p.areas.indexOf('COMERCIO') >= 0 && !ehSuper_({ email: email })) {
    if (PERFIS_HAB.indexOf(p.perfilHab) < 0) throw Erro_('Escolha o perfil da pessoa no Comércio.', 'VALIDACAO');
    if (p.perfilHab === 'INSTALADOR') throw Erro_('O perfil Instalador ainda não tem telas no Comércio.', 'VALIDACAO');
  }
  if (p.areas) u.areas = p.areas.filter(function (x) { return AREAS.indexOf(x) >= 0; }).join(',');
  if (p.perfilHab !== undefined) u.perfil_hab = PERFIS_HAB.indexOf(p.perfilHab) >= 0 ? p.perfilHab : '';
  if (p.encarregado !== undefined) u.encarregado = String(p.encarregado || '').trim().toUpperCase().slice(0, 4);
  u.ativo = p.ativo !== false;
  if (p.senha) {
    validarSenha_(p.senha);
    u.salt = uuid_();
    u.hash = hash_(String(p.senha), u.salt);
  }
  gravarTabela_(t);
  return acaoUsuarios_();
}

function acaoSalvarConfig_(u, p) {
  var permitidas = ['nome_portal', 'ciclo_dia', 'uf_padrao', 'email_suporte', 'meta_nexec_pct'];
  var m = {};
  permitidas.forEach(function (k) { if (p[k] !== undefined) m[k] = String(p[k]); });
  if (m.ciclo_dia && !(Number(m.ciclo_dia) >= 1 && Number(m.ciclo_dia) <= 28)) throw Erro_('O dia de início do ciclo deve estar entre 1 e 28.', 'VALIDACAO');
  salvarConfig_(m);
  return configPublica_();
}
