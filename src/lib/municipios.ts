/**
 * Coordenadas dos municípios: tabela do IBGE embutida no site (public/municipios-br.json,
 * fonte: github.com/kelvins/municipios-brasileiros, licença MIT) + ajustes manuais
 * cadastrados pelo administrador (aba Municipios da planilha).
 */
import type { MunicipioManual } from './types';

type Tabela = Record<string, [string, number, number][]>;
let promessa: Promise<Tabela> | null = null;

export function carregarMunicipios(): Promise<Tabela> {
  if (!promessa)
    promessa = fetch('./municipios-br.json')
      .then((r) => (r.ok ? r.json() : {}))
      .catch(() => {
        promessa = null;
        return {};
      });
  return promessa;
}

export const chaveCidade = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toUpperCase()
    .replace(/^MUNICIPIO DE\s+/, '')
    .replace(/[^A-Z0-9]+/g, ' ')
    .trim();

export interface Localizador {
  achar: (cidade: string) => { lat: number; lng: number; uf: string; manual?: boolean } | null;
}

export function criarLocalizador(tab: Tabela, ufPadrao: string, manuais: MunicipioManual[]): Localizador {
  const manual = new Map(manuais.map((m) => [chaveCidade(m.cidade), m]));
  const daUf = new Map<string, [number, number]>();
  const outras = new Map<string, { lat: number; lng: number; uf: string }[]>();
  Object.entries(tab).forEach(([uf, lista]) =>
    lista.forEach(([nome, lat, lng]) => {
      const k = chaveCidade(nome);
      if (uf === ufPadrao) daUf.set(k, [lat, lng]);
      else (outras.get(k) ?? outras.set(k, []).get(k)!).push({ lat, lng, uf });
    }),
  );
  return {
    achar(cidade) {
      const k = chaveCidade(cidade);
      const m = manual.get(k);
      if (m) return { lat: m.lat, lng: m.lng, uf: m.uf, manual: true };
      const p = daUf.get(k);
      if (p) return { lat: p[0], lng: p[1], uf: ufPadrao };
      const o = outras.get(k);
      if (o && o.length === 1) return o[0];
      return null;
    },
  };
}
