/**
 * Guarda no aparelho (IndexedDB) a OS em preenchimento, a fila de envio e o pacote de obras do campo,
 * para funcionar sem sinal (subsolos). Cada OS tem um id gerado no celular: reenviar não duplica.
 */
import { api, ApiError } from '@/lib/api';
import type { ChaveMidia, PacoteCampo, Visita } from './adequacao';

const DB = 'unigas-campo';
function abrir(): Promise<IDBDatabase> {
  return new Promise((ok, erro) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore('kv');
    r.onsuccess = () => ok(r.result);
    r.onerror = () => erro(r.error);
  });
}
export async function ler<T>(k: string): Promise<T | undefined> {
  const db = await abrir();
  return new Promise((ok, erro) => {
    const r = db.transaction('kv').objectStore('kv').get(k);
    r.onsuccess = () => ok(r.result as T | undefined);
    r.onerror = () => erro(r.error);
  });
}
export async function gravar(k: string, v: unknown): Promise<void> {
  const db = await abrir();
  return new Promise((ok, erro) => {
    const t = db.transaction('kv', 'readwrite');
    if (v === undefined) t.objectStore('kv').delete(k);
    else t.objectStore('kv').put(v, k);
    t.oncomplete = () => ok();
    t.onerror = () => erro(t.error);
  });
}

export interface ItemFila {
  visita: Omit<Visita, 'instalador' | 'enviadoEm' | 'midias' | 'complementos'>;
  midias: Partial<Record<ChaveMidia, string>>;
  rotulo: string;
  criadoEm: string;
  erro?: string;
}

const chaveUsuario = (uid: string) => `fila:${uid}`;
export const lerFila = async (uid: string) => (await ler<ItemFila[]>(chaveUsuario(uid))) ?? [];
export async function porNaFila(uid: string, item: ItemFila) {
  const f = await lerFila(uid);
  await gravar(chaveUsuario(uid), [...f.filter((x) => x.visita.id !== item.visita.id), item]);
  window.dispatchEvent(new Event('unigas:fila'));
}

let enviando = false;
/** Envia o que estiver na fila. Para no primeiro erro de rede (sem sinal); erro de validação fica marcado no item. */
export async function enviarFila(uid: string): Promise<{ enviados: number; restantes: number; semRede: boolean }> {
  if (enviando) return { enviados: 0, restantes: (await lerFila(uid)).length, semRede: false };
  enviando = true;
  let enviados = 0;
  let semRede = false;
  try {
    for (const item of await lerFila(uid)) {
      try {
        await api('habRegistrarVisita', { visita: item.visita, midias: item.midias });
        const f = await lerFila(uid);
        await gravar(chaveUsuario(uid), f.filter((x) => x.visita.id !== item.visita.id));
        enviados++;
      } catch (e) {
        const msg = e instanceof Error ? e.message : String(e);
        const code = e instanceof ApiError ? e.code : '';
        // sem sinal, resposta cortada ou sessão vencida: o item fica na fila para a próxima tentativa
        const rede = !navigator.onLine || ['REDE', 'RESPOSTA', 'SESSAO_INVALIDA', 'CONFIG'].includes(code) || (!code && /fetch|network/i.test(msg));
        if (rede) {
          semRede = true;
          break;
        }
        const f = await lerFila(uid);
        await gravar(chaveUsuario(uid), f.map((x) => (x.visita.id === item.visita.id ? { ...x, erro: msg } : x)));
      }
    }
  } finally {
    enviando = false;
    window.dispatchEvent(new Event('unigas:fila'));
  }
  return { enviados, restantes: (await lerFila(uid)).length, semRede };
}

export const lerPacote = (uid: string) => ler<PacoteCampo>(`pacote:${uid}`);
export const gravarPacote = (uid: string, p: PacoteCampo) => gravar(`pacote:${uid}`, p);
export const lerRascunho = <T,>(uid: string) => ler<T>(`rascunho:${uid}`);
export const gravarRascunho = (uid: string, r: unknown) => gravar(`rascunho:${uid}`, r);

/** Reduz a foto no próprio celular (lado maior 1600 px, JPEG ~70%). */
export async function reduzirFoto(f: File, max = 1600): Promise<string> {
  const url = URL.createObjectURL(f);
  try {
    const img = await new Promise<HTMLImageElement>((ok, erro) => {
      const i = new Image();
      i.onload = () => ok(i);
      i.onerror = erro;
      i.src = url;
    });
    const k = Math.min(1, max / Math.max(img.width, img.height));
    const c = document.createElement('canvas');
    c.width = Math.round(img.width * k);
    c.height = Math.round(img.height * k);
    c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
    return c.toDataURL('image/jpeg', 0.7);
  } finally {
    URL.revokeObjectURL(url);
  }
}
