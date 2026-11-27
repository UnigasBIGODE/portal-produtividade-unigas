import { useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Camera, Download, FileText, ImageIcon, Paperclip, Trash2, Upload } from 'lucide-react';
import { api, arquivoParaBase64, baixarBase64, mensagemErro } from '@/lib/api';
import { comprimirImagem } from '@/lib/imagem';
import { Avatar, prepararFotoPerfil } from './Avatar';
import { useAuth } from '@/context/AuthContext';
import { useAnexos, useGasistas } from '@/hooks/queries';
import type { Anexo, Gasista } from '@/lib/types';
import { Button, Dialog, EmptyState, Field, Input, Skeleton, Textarea } from './ui';
import { useToast } from './Toast';
import type { LinhaGasista } from '@/lib/motor';
import { fmtBRL, fmtDataHora, fmtInt, fmtP } from '@/lib/utils';

/** Ficha do gasista: foto e anexos guardados no Google Drive, observações e números do período. */
export function FichaGasista({ nome, linha, onClose }: { nome: string | null; linha?: LinhaGasista; onClose: () => void }) {
  const { isAdmin } = useAuth();
  const qc = useQueryClient();
  const toast = useToast();
  const gas = useGasistas();
  const anexos = useAnexos(nome);
  const info = gas.data?.find((g) => g.nome === nome);
  const [obs, setObs] = useState<string | null>(null);
  const [descricao, setDescricao] = useState('');
  const [enviando, setEnviando] = useState<string | null>(null);
  const foto = useRef<HTMLInputElement>(null);
  const arq = useRef<HTMLInputElement>(null);

  const salvar = async (p: Record<string, unknown>, rotulo: string) => {
    setEnviando(rotulo);
    try {
      await api<Gasista[]>('salvarGasista', { nome, ...p });
      await qc.invalidateQueries({ queryKey: ['gasistas'] });
      toast({ tipo: 'sucesso', titulo: rotulo });
    } catch (e) {
      toast({ tipo: 'erro', titulo: 'Não foi possível salvar', descricao: mensagemErro(e) });
    } finally {
      setEnviando(null);
    }
  };

  return (
    <Dialog open={!!nome} onClose={onClose} size="lg" title={nome ?? ''} description={info?.contrato ? `Contrato ${info.contrato}` : linha?.contratos}>
      {nome && (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center gap-5">
            <div className="relative">
              {gas.isLoading ? <Skeleton className="h-24 w-24 rounded-full" /> : <Avatar nome={nome} foto={info?.foto} className="h-24 w-24 text-[26px]" />}
              {isAdmin && (
                <button onClick={() => foto.current?.click()} className="absolute -bottom-1 -right-1 grid h-9 w-9 place-items-center rounded-full border border-line bg-card shadow-md hover:text-brand" aria-label="Trocar foto">
                  <Camera className="h-4 w-4" />
                </button>
              )}
              <input
                ref={foto}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={async (e) => {
                  const f = e.target.files?.[0];
                  e.target.value = '';
                  if (!f) return;
                  try {
                    const url = await prepararFotoPerfil(f);
                    await salvar({ fotoBase64: url.split(',')[1], mime: 'image/jpeg' }, 'Foto atualizada');
                  } catch (err) {
                    toast({ tipo: 'erro', titulo: 'Foto inválida', descricao: mensagemErro(err) });
                  }
                }}
              />
            </div>
            {linha && (
              <dl className="grid flex-1 grid-cols-2 gap-3 sm:grid-cols-4">
                {[
                  ['Notas', fmtInt(linha.t)],
                  ['NEXEC', `${fmtInt(linha.n)} · ${fmtP(linha.pn)}`],
                  ['Custo no período', fmtBRL(linha.tot)],
                  ['Custo por EXEC', fmtBRL(linha.cpe)],
                ].map(([k, v]) => (
                  <div key={k} className="rounded-xl border border-line bg-elevated/60 px-3 py-2">
                    <dt className="text-[11px] text-muted">{k}</dt>
                    <dd className="tabular text-[15px] font-semibold">{v}</dd>
                  </div>
                ))}
              </dl>
            )}
          </div>
          {isAdmin && info?.foto && (
            <button className="-mt-3 text-[12px] text-muted hover:text-danger" onClick={() => salvar({ removerFoto: true }, 'Foto removida')}>
              Remover foto
            </button>
          )}

          <Field label="Observações" hint={isAdmin ? 'Visível para quem acessa o portal.' : undefined}>
            {isAdmin ? (
              <div className="flex gap-2">
                <Textarea rows={2} value={obs ?? info?.observacao ?? ''} onChange={(e) => setObs(e.target.value)} placeholder="Ex.: equipe volante, cobre Piracicaba às sextas…" />
                <Button variant="secondary" disabled={obs === null} loading={enviando === 'Observação salva'} onClick={() => salvar({ observacao: obs ?? '' }, 'Observação salva').then(() => setObs(null))}>
                  Salvar
                </Button>
              </div>
            ) : (
              <p className="text-[13px] text-muted">{info?.observacao || 'Sem observações.'}</p>
            )}
          </Field>

          <section>
            <div className="mb-2 flex items-center justify-between gap-2">
              <h3 className="flex items-center gap-2 text-[14px] font-semibold"><Paperclip className="h-4 w-4 text-brand" /> Anexos no Drive</h3>
              {isAdmin && (
                <div className="flex items-center gap-2">
                  <Input className="h-8 w-48 text-[12px]" placeholder="Descrição (opcional)" value={descricao} onChange={(e) => setDescricao(e.target.value)} />
                  <Button size="sm" variant="brand" loading={enviando === 'anexo'} onClick={() => arq.current?.click()}>
                    <Upload className="h-3.5 w-3.5" /> Enviar
                  </Button>
                </div>
              )}
              <input
                ref={arq}
                type="file"
                accept="image/*,application/pdf"
                className="hidden"
                onChange={async (e) => {
                  const f0 = e.target.files?.[0];
                  e.target.value = '';
                  if (!f0) return;
                  setEnviando('anexo');
                  try {
                    const f = await comprimirImagem(f0);
                    const lista = await api<Anexo[]>('enviarAnexo', { gasista: nome, nome: f.name, mime: f.type || 'application/octet-stream', descricao, base64: await arquivoParaBase64(f) });
                    qc.setQueryData(['anexos', nome], lista);
                    void qc.invalidateQueries({ queryKey: ['gasistas'] });
                    setDescricao('');
                    toast({ tipo: 'sucesso', titulo: 'Anexo enviado ao Drive' });
                  } catch (err) {
                    toast({ tipo: 'erro', titulo: 'Falha no envio', descricao: mensagemErro(err) });
                  } finally {
                    setEnviando(null);
                  }
                }}
              />
            </div>
            {anexos.isLoading ? (
              <Skeleton className="h-16" />
            ) : !anexos.data?.length ? (
              <EmptyState className="py-6" icon={<ImageIcon className="h-5 w-5" />} title="Nenhum anexo" description="Fotos de campo, documentos ou comprovantes (imagem ou PDF, até 8 MB)." />
            ) : (
              <ul className="divide-y divide-line rounded-xl border border-line">
                {anexos.data.map((a) => (
                  <li key={a.id} className="flex items-center gap-3 px-3 py-2.5 text-[13px]">
                    {a.mime.startsWith('image/') ? <ImageIcon className="h-4 w-4 shrink-0 text-muted" /> : <FileText className="h-4 w-4 shrink-0 text-muted" />}
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-medium">{a.nome}</p>
                      <p className="truncate text-[12px] text-muted">{[a.descricao, fmtDataHora(a.criado_em), a.criado_por].filter(Boolean).join(' · ')}</p>
                    </div>
                    <Button
                      size="sm"
                      variant="ghost"
                      aria-label={`Baixar ${a.nome}`}
                      onClick={async () => {
                        try {
                          const r = await api<{ nome: string; mime: string; base64: string }>('anexoBaixar', { id: a.id });
                          baixarBase64(r.base64, r.nome, r.mime);
                        } catch (err) {
                          toast({ tipo: 'erro', titulo: 'Não foi possível baixar', descricao: mensagemErro(err) });
                        }
                      }}
                    >
                      <Download className="h-3.5 w-3.5" />
                    </Button>
                    {isAdmin && (
                      <Button
                        size="sm"
                        variant="ghost"
                        className="hover:text-danger"
                        aria-label={`Excluir ${a.nome}`}
                        onClick={async () => {
                          if (!confirm(`Excluir o anexo "${a.nome}"? Ele vai para a lixeira do Drive.`)) return;
                          const lista = await api<Anexo[]>('excluirAnexo', { id: a.id });
                          qc.setQueryData(['anexos', nome], lista);
                          void qc.invalidateQueries({ queryKey: ['gasistas'] });
                        }}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      )}
    </Dialog>
  );
}
