import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Pencil, Plus, ShieldCheck, UserX } from 'lucide-react';
import { api, mensagemErro } from '@/lib/api';
import { useTitulo } from '@/hooks/queries';
import { fmtDataHora } from '@/lib/utils';
import type { Contrato, UsuarioAdmin } from '@/lib/types';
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
}
const VAZIO: Form = { nome: '', email: '', perfil: 'USUARIO', contratos: ['INTERIOR', 'VALE'], ativo: true, senha: '' };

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
      const r = await api<UsuarioAdmin[]>('salvarUsuario', form);
      qc.setQueryData(['usuarios'], r);
      toast({ tipo: 'sucesso', titulo: form.id ? 'Usuário atualizado' : 'Usuário criado', descricao: form.senha ? 'Passe a senha provisória para a pessoa; ela pode trocá-la em Configurações da conta.' : undefined });
      setForm(null);
    } catch (e) {
      setErro(mensagemErro(e));
    } finally {
      setSalvando(false);
    }
  };
  const alternarContrato = (c: Contrato) => form && setForm({ ...form, contratos: form.contratos.includes(c) ? form.contratos.filter((x) => x !== c) : [...form.contratos, c] });

  return (
    <>
      <PageHeader
        eyebrow="Administração"
        title="Usuários"
        subtitle="Quem acessa o portal e quais contratos cada pessoa vê."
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
              { k: 'perfil', rotulo: 'Perfil', celula: (u) => (u.perfil === 'ADMIN' ? <Badge tom="brand"><ShieldCheck className="h-3 w-3" /> Admin</Badge> : <Badge>Usuário</Badge>) },
              { k: 'contratos', rotulo: 'Contratos', valor: (u) => u.contratos.join(','), celula: (u) => <span className="inline-flex gap-1">{u.contratos.map((c) => <Badge key={c} tom={c === 'VALE' ? 'brand' : 'neutral'}>{c}</Badge>)}</span> },
              { k: 'ativo', rotulo: 'Situação', valor: (u) => (u.ativo ? 1 : 0), celula: (u) => (u.ativo ? <Badge tom="success">Ativo</Badge> : <Badge tom="danger"><UserX className="h-3 w-3" /> Bloqueado</Badge>) },
              { k: 'ultimo_acesso', rotulo: 'Último acesso', celula: (u) => fmtDataHora(u.ultimo_acesso), esconder: 'lg' },
              { k: 'acao', rotulo: '', semOrdem: true, celula: (u) => <Button size="sm" variant="ghost" onClick={() => { setErro(null); setForm({ id: u.id, nome: u.nome, email: u.email, perfil: u.perfil, contratos: u.contratos, ativo: u.ativo, senha: '' }); }}><Pencil className="h-3.5 w-3.5" /> Editar</Button> },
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
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Perfil">
                <Select value={form.perfil} onChange={(e) => setForm({ ...form, perfil: e.target.value as Form['perfil'] })}>
                  <option value="USUARIO">Usuário (consulta)</option>
                  <option value="ADMIN">Administrador (importa e edita)</option>
                </Select>
              </Field>
              <Field label="Situação">
                <Select value={form.ativo ? '1' : '0'} onChange={(e) => setForm({ ...form, ativo: e.target.value === '1' })}>
                  <option value="1">Ativo</option>
                  <option value="0">Bloqueado</option>
                </Select>
              </Field>
            </div>
            <Field label="Contratos que pode ver" hint="Nenhum marcado = os dois.">
              <div className="flex gap-2">
                {(['INTERIOR', 'VALE'] as Contrato[]).map((c) => (
                  <label key={c} className={`flex cursor-pointer items-center gap-2 rounded-full border px-3 py-1.5 text-[13px] font-medium ${form.contratos.includes(c) ? 'border-brand/40 bg-brand/[0.07] text-brand' : 'border-line text-muted'}`}>
                    <input type="checkbox" className="h-4 w-4 accent-[#E30613]" checked={form.contratos.includes(c)} onChange={() => alternarContrato(c)} /> {c}
                  </label>
                ))}
              </div>
            </Field>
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
