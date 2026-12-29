import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Pencil, Plus, ShieldCheck, UserX } from 'lucide-react';
import { api, mensagemErro } from '@/lib/api';
import { useTitulo } from '@/hooks/queries';
import { fmtDataHora } from '@/lib/utils';
import type { Area, Contrato, PerfilHab, UsuarioAdmin } from '@/lib/types';
import { AREAS_INFO } from '@/components/layout/navegacao';
import { ROTULO_PERFIL_HAB } from '@/components/layout/AppLayout';
import { Aviso, Badge, Button, Card, Dialog, ErrorState, Field, Input, PageHeader, Select, Skeleton } from '@/components/ui';
import { Avatar } from '@/components/Avatar';
import { TabelaDados } from '@/components/TabelaDados';
import { useToast } from '@/components/Toast';

interface Form {
  id?: string;
  nome: string;
  email: string;
  perfil: 'ADMIN' | 'USUARIO';
  contratos: Contrato[];
  ativo: boolean;
  senha: string;
  areas: Area[];
  perfilHab: PerfilHab | '';
  encarregado: string;
  super?: boolean;
}
const VAZIO: Form = { nome: '', email: '', perfil: 'USUARIO', contratos: ['INTERIOR', 'VALE'], ativo: true, senha: '', areas: [], perfilHab: '', encarregado: '' };
const TODAS_AREAS: Area[] = ['PRODUTIVIDADE', 'HABITADO', 'COMERCIO', 'CASAS'];
/** Áreas que usam o perfil do Habitado (mesmos perfis, liberação à parte). */
const usaPerfilHab = (areas: Area[]) => areas.includes('HABITADO') || areas.includes('COMERCIO');
const DESCR_PERFIL: Record<PerfilHab, string> = {
  ADMIN: 'Vê tudo, importa obras, atualiza etapas e BMs',
  COORDENACAO: 'Vê tudo, inclusive valores; não lança',
  SUPERVISOR: 'Vê tudo do Habitado; valida lançamentos e BMs',
  ADMINISTRATIVO: 'Atualiza as etapas dele (pasta, avisos, CAD, laudo, ART, envio)',
  ENCARREGADO: 'Vê só as obras dele e lança avanço pelo celular (sem valores)',
  LIGACAO: 'Vê a programação de ligações e lança programado/realizado (sem valores)',
  INSTALADOR: 'Só a OS de campo (adequações por apartamento), sem valores nem outras telas',
};

export default function Usuarios() {
  useTitulo('Usuários');
  const qc = useQueryClient();
  const toast = useToast();
  const q = useQuery({ queryKey: ['usuarios'], queryFn: () => api<UsuarioAdmin[]>('usuarios') });
  const [form, setForm] = useState<Form | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);

  const salvar = async () => {
    if (!form) return;
    setErro(null);
    setSalvando(true);
    try {
      if (!form.super && !form.areas.length) throw new Error('Marque pelo menos uma área.');
      if (usaPerfilHab(form.areas) && !form.perfilHab && !form.super) throw new Error('Escolha o perfil da pessoa.');
      const r = await api<UsuarioAdmin[]>('salvarUsuario', {
        ...form,
        perfil: form.super ? 'ADMIN' : form.areas.includes('PRODUTIVIDADE') ? form.perfil : 'USUARIO',
        areas: form.super ? TODAS_AREAS : form.areas,
        perfilHab: usaPerfilHab(form.areas) || form.super ? form.perfilHab : '',
        ativo: form.super ? true : form.ativo,
      });
      qc.setQueryData(['usuarios'], r);
      toast({ tipo: 'sucesso', titulo: form.id ? 'Usuário atualizado' : 'Usuário criado', descricao: form.senha ? 'Passe a senha provisória para a pessoa; ela pode trocá-la em Configurações da conta.' : undefined });
      setForm(null);
    } catch (e) {
      setErro(mensagemErro(e));
    } finally {
      setSalvando(false);
    }
  };
  const alternarArea = (a: Area) => form && setForm({ ...form, areas: form.areas.includes(a) ? form.areas.filter((x) => x !== a) : [...form.areas, a], perfilHab: a === 'HABITADO' && !form.areas.includes(a) && !form.perfilHab ? 'ENCARREGADO' : form.perfilHab });
  const alternarContrato = (c: Contrato) => form && setForm({ ...form, contratos: form.contratos.includes(c) ? form.contratos.filter((x) => x !== c) : [...form.contratos, c] });

  return (
    <>
      <PageHeader
        eyebrow="Administração"
        title="Usuários"
        subtitle="Você é o administrador geral. Cada pessoa — inclusive os administradores — só vê as áreas marcadas no cadastro."
        actions={<Button variant="brand" onClick={() => { setErro(null); setForm({ ...VAZIO }); }}><Plus className="h-4 w-4" /> Novo usuário</Button>}
      />
      <Card className="p-5">
        {q.isLoading ? (
          <Skeleton className="h-60" />
        ) : q.isError ? (
          <ErrorState mensagem={mensagemErro(q.error)} onRetry={() => q.refetch()} />
        ) : (
          <TabelaDados
            linhas={q.data ?? []}
            chave={(u) => u.id}
            ordemInicial={{ k: 'nome', d: 1 }}
            colunas={[
              { k: 'nome', rotulo: 'Nome', celula: (u) => <span className="flex items-center gap-2.5 font-semibold"><Avatar nome={u.nome} foto={u.foto} simples className="h-8 w-8 text-[11px]" />{u.nome}</span> },
              { k: 'email', rotulo: 'E-mail', esconder: 'md' },
              {
                k: 'perfil',
                rotulo: 'Áreas e perfil',
                valor: (u) => (u.super ? '0' : (u.areas ?? []).join(',') + u.perfil),
                celula: (u) =>
                  u.super ? (
                    <Badge tom="brand"><ShieldCheck className="h-3 w-3" /> Admin geral · todas as áreas</Badge>
                  ) : (
                    <span className="inline-flex flex-wrap gap-1">
                      {(u.areas ?? ['PRODUTIVIDADE']).map((a) => {
                        const pf = a === 'COMERCIO' ? u.perfilCom : u.perfilHab;
                        const admin = a === 'CASAS' ? false : a === 'PRODUTIVIDADE' ? u.perfil === 'ADMIN' : pf === 'ADMIN';
                        const rot = a === 'CASAS' ? 'Equipe de medição' : a === 'PRODUTIVIDADE' ? (admin ? 'Administrador' : 'Usuário') : pf ? `${ROTULO_PERFIL_HAB[pf]}${u.encarregado ? ` (${u.encarregado})` : ''}` : 'sem perfil';
                        return (
                          <Badge key={a} tom={admin ? 'brand' : 'neutral'}>
                            {admin && <ShieldCheck className="h-3 w-3" />} {AREAS_INFO[a].curto} · {rot}
                          </Badge>
                        );
                      })}
                    </span>
                  ),
              },
              { k: 'contratos', rotulo: 'Contratos', esconder: 'xl', valor: (u) => u.contratos.join(','), celula: (u) => <span className="inline-flex gap-1">{u.contratos.map((c) => <Badge key={c} tom={c === 'VALE' ? 'brand' : 'neutral'}>{c}</Badge>)}</span> },
              { k: 'ativo', rotulo: 'Situação', valor: (u) => (u.ativo ? 1 : 0), celula: (u) => (u.ativo ? <Badge tom="success">Ativo</Badge> : <Badge tom="danger"><UserX className="h-3 w-3" /> Bloqueado</Badge>) },
              { k: 'ultimo_acesso', rotulo: 'Último acesso', celula: (u) => fmtDataHora(u.ultimo_acesso), esconder: 'lg' },
              { k: 'acao', rotulo: '', semOrdem: true, celula: (u) => <Button size="sm" variant="ghost" onClick={() => { setErro(null); setForm({ id: u.id, nome: u.nome, email: u.email, perfil: u.perfil, contratos: u.contratos, ativo: u.ativo, senha: '', areas: u.super ? TODAS_AREAS : u.areasBrutas ? (u.areas ?? ['PRODUTIVIDADE']) : ['PRODUTIVIDADE'], perfilHab: u.perfilHab ?? u.perfilCom ?? '', encarregado: u.encarregado ?? '', super: u.super }); }}><Pencil className="h-3.5 w-3.5" /> Editar</Button> },
            ]}
          />
        )}
      </Card>
      <Dialog
        open={!!form}
        onClose={() => setForm(null)}
        title={form?.id ? 'Editar usuário' : 'Novo usuário'}
        footer={
          <>
            <Button variant="ghost" onClick={() => setForm(null)}>Cancelar</Button>
            <Button variant="brand" loading={salvando} onClick={salvar}>Salvar</Button>
          </>
        }
      >
        {form && (
          <div className="space-y-4">
            <Field label="Nome"><Input value={form.nome} onChange={(e) => setForm({ ...form, nome: e.target.value })} autoFocus /></Field>
            <Field label="E-mail (login)"><Input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></Field>
            <Field label="Situação">
                <Select value={form.ativo ? '1' : '0'} disabled={form.super} onChange={(e) => setForm({ ...form, ativo: e.target.value === '1' })}>
                  <option value="1">Ativo</option>
                  <option value="0">Bloqueado</option>
                </Select>
              </Field>
            <Field label="Áreas do portal" hint={form.super ? 'O administrador geral acessa todas as áreas.' : 'A pessoa só vê as áreas marcadas — inclusive os administradores.'}>
              <div className="flex flex-wrap gap-2">
                {TODAS_AREAS.map((a) => {
                  const on = !!form.super || form.areas.includes(a);
                  return (
                    <label key={a} className={`flex cursor-pointer items-center gap-2 rounded-full border px-3 py-1.5 text-[13px] font-medium ${on ? 'border-brand/40 bg-brand/[0.07] text-brand' : 'border-line text-muted'}`}>
                      <input type="checkbox" className="h-4 w-4 accent-[#E30613]" disabled={!!form.super} checked={on} onChange={() => alternarArea(a)} /> {AREAS_INFO[a].rotulo}
                    </label>
                  );
                })}
              </div>
            </Field>
            {(form.super || usaPerfilHab(form.areas)) && (
              <div className="grid gap-4 sm:grid-cols-[1fr_140px]">
                <Field label="Perfil no Habitado e no Comércio" hint={form.perfilHab ? DESCR_PERFIL[form.perfilHab] : form.super ? 'Sem perfil = Administrador.' : 'Escolha o perfil.'}>
                  <Select value={form.perfilHab} onChange={(e) => setForm({ ...form, perfilHab: e.target.value as PerfilHab | '' })}>
                    <option value="">{form.super ? 'Administrador (padrão)' : 'Escolha…'}</option>
                    {(Object.keys(ROTULO_PERFIL_HAB) as PerfilHab[]).map((p) => <option key={p} value={p}>{ROTULO_PERFIL_HAB[p]}</option>)}
                  </Select>
                </Field>
                {(form.perfilHab === 'ENCARREGADO' || form.perfilHab === 'LIGACAO') && (
                  <Field label="Sigla no cronograma" hint="Ex.: J, F, RN, T, JR">
                    <Input value={form.encarregado} maxLength={4} onChange={(e) => setForm({ ...form, encarregado: e.target.value.toUpperCase() })} />
                  </Field>
                )}
              </div>
            )}
            {(form.super || form.areas.includes('PRODUTIVIDADE')) && (
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Perfil na AT" hint={form.super ? 'Administrador geral: vê todas as áreas e gerencia usuários.' : form.perfil === 'ADMIN' ? 'Importa e edita só na AT.' : 'Só consulta.'}>
                <Select value={form.super ? 'ADMIN' : form.perfil} disabled={form.super} onChange={(e) => setForm({ ...form, perfil: e.target.value as Form['perfil'] })}>
                  <option value="USUARIO">Usuário (consulta)</option>
                  <option value="ADMIN">{form.super ? 'Administrador geral' : 'Administrador da AT'}</option>
                </Select>
              </Field>
            <Field label="Contratos que pode ver (AT)" hint="Nenhum marcado = os dois.">
              <div className="flex gap-2">
                {(['INTERIOR', 'VALE'] as Contrato[]).map((c) => (
                  <label key={c} className={`flex cursor-pointer items-center gap-2 rounded-full border px-3 py-1.5 text-[13px] font-medium ${form.contratos.includes(c) ? 'border-brand/40 bg-brand/[0.07] text-brand' : 'border-line text-muted'}`}>
                    <input type="checkbox" className="h-4 w-4 accent-[#E30613]" checked={form.contratos.includes(c)} onChange={() => alternarContrato(c)} /> {c}
                  </label>
                ))}
              </div>
            </Field>
            </div>
            )}
            <Field label={form.id ? 'Nova senha provisória (opcional)' : 'Senha provisória'} hint="Mínimo de 8 caracteres, com letras e números.">
              <Input type="text" value={form.senha} onChange={(e) => setForm({ ...form, senha: e.target.value })} autoComplete="new-password" />
            </Field>
            {erro && <Aviso>{erro}</Aviso>}
          </div>
        )}
      </Dialog>
    </>
  );
}
