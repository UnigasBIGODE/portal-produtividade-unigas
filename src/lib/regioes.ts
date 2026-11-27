/**
 * Municípios da Região Metropolitana do Vale do Paraíba e Litoral Norte (IBGE, 39 cidades).
 * Usado para sugerir o contrato VALE quando a planilha não traz a coluna CONTRATO.
 */
import { chaveCidade } from './municipios';
import type { Contrato } from './types';

const VALE = [
  'Aparecida', 'Arapeí', 'Areias', 'Bananal', 'Caçapava', 'Cachoeira Paulista', 'Campos do Jordão', 'Canas', 'Caraguatatuba',
  'Cruzeiro', 'Cunha', 'Guaratinguetá', 'Igaratá', 'Ilhabela', 'Jacareí', 'Jambeiro', 'Lagoinha', 'Lavrinhas', 'Lorena',
  'Monteiro Lobato', 'Natividade da Serra', 'Paraibuna', 'Pindamonhangaba', 'Piquete', 'Potim', 'Queluz', 'Redenção da Serra',
  'Roseira', 'Santa Branca', 'Santo Antônio do Pinhal', 'São Bento do Sapucaí', 'São José do Barreiro', 'São José dos Campos',
  'São Luiz do Paraitinga', 'São Sebastião', 'Silveiras', 'Taubaté', 'Tremembé', 'Ubatuba',
].map(chaveCidade);
const CIDADES_VALE = new Set(VALE);

export const ehCidadeDoVale = (cidade: string) => CIDADES_VALE.has(chaveCidade(cidade));

/** Contrato sugerido para um gasista pela cidade onde ele mais atende. */
export function sugerirContrato(cidades: Map<string, number>): { contrato: Contrato; pct: number } | null {
  let vale = 0, total = 0;
  cidades.forEach((n, c) => {
    total += n;
    if (ehCidadeDoVale(c)) vale += n;
  });
  if (!total) return null;
  const pct = (vale / total) * 100;
  return pct >= 50 ? { contrato: 'VALE', pct } : { contrato: 'INTERIOR', pct: 100 - pct };
}
