/**
 * Mapa (Leaflet + OpenStreetMap, sem chave de API) com uma bolha por município
 * — tamanho pelo volume, cor pela taxa NEXEC — e uma camada de calor opcional.
 */
import { useEffect, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import 'leaflet.heat';
import { fmtInt, fmtP } from '@/lib/utils';

export interface PontoMapa {
  cidade: string;
  lat: number;
  lng: number;
  t: number;
  e: number;
  n: number;
  pn: number;
}

export type ModoMapa = 'bolhas' | 'calor' | 'ambos';
export type PesoCalor = 'nexec' | 'total' | 'exec';

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

/** Verde (EXEC) → âmbar → vermelho Unigás conforme a taxa NEXEC. */
function corTaxa(pn: number, limite: number) {
  if (pn <= limite * 0.6) return '#16A34A';
  if (pn <= limite) return '#D97706';
  if (pn <= limite * 1.6) return '#E30613';
  return '#8F0410';
}

export function MapaMunicipios({
  pontos,
  modo,
  peso,
  escuro,
  limite,
  selecionada,
  destacada,
  onClick,
  altura = 520,
}: {
  pontos: PontoMapa[];
  modo: ModoMapa;
  peso: PesoCalor;
  escuro: boolean;
  limite: number;
  selecionada: string | null;
  destacada: string | null;
  onClick?: (cidade: string) => void;
  altura?: number;
}) {
  const el = useRef<HTMLDivElement>(null);
  const mapa = useRef<L.Map | null>(null);
  const base = useRef<L.TileLayer | null>(null);
  const camadaBolhas = useRef<L.LayerGroup | null>(null);
  const renderBolhas = useRef<L.Renderer | null>(null);
  const camadaCalor = useRef<L.Layer | null>(null);
  const marcadores = useRef<Map<string, L.CircleMarker>>(new Map());
  const enquadrado = useRef('');
  const clique = useRef(onClick);
  clique.current = onClick;

  // cria o mapa uma vez
  useEffect(() => {
    if (!el.current || mapa.current) return;
    const m = L.map(el.current, { zoomControl: true, attributionControl: true, scrollWheelZoom: false, preferCanvas: true }).setView([-22.9, -46.9], 8);
    m.on('focus', () => m.scrollWheelZoom.enable());
    m.on('blur', () => m.scrollWheelZoom.disable());
    mapa.current = m;
    // bolhas numa camada própria, acima do calor, para receber mouse e clique em qualquer modo
    m.createPane('bolhas').style.zIndex = '450';
    renderBolhas.current = L.canvas({ pane: 'bolhas', padding: 0.3 });
    camadaBolhas.current = L.layerGroup().addTo(m);
    const ro = new ResizeObserver(() => m.invalidateSize());
    ro.observe(el.current);
    return () => {
      ro.disconnect();
      m.remove();
      mapa.current = null;
    };
  }, []);

  // base clara/escura
  useEffect(() => {
    const m = mapa.current;
    if (!m) return;
    base.current?.remove();
    // OpenStreetMap (sem chave de API). As cores neutras/escuras vêm de filtros CSS (.mapa-base no index.css).
    base.current = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
      maxZoom: 18,
      className: escuro ? 'mapa-base mapa-base-escura' : 'mapa-base',
    }).addTo(m);
    base.current.bringToBack();
  }, [escuro]);

  // bolhas e calor
  useEffect(() => {
    const m = mapa.current, g = camadaBolhas.current;
    if (!m || !g) return;
    g.clearLayers();
    marcadores.current.clear();
    camadaCalor.current?.remove();
    camadaCalor.current = null;
    if (!pontos.length) return;
    const max = Math.max(...pontos.map((p) => p.t), 1);
    if (modo !== 'calor') {
      [...pontos]
        .sort((a, b) => b.t - a.t)
        .forEach((p) => {
          const r = 6 + Math.sqrt(p.t / max) * 26;
          const cor = corTaxa(p.pn, limite);
          const c = L.circleMarker([p.lat, p.lng], { pane: 'bolhas', renderer: renderBolhas.current ?? undefined, radius: r, color: '#ffffff', weight: 1.5, fillColor: cor, fillOpacity: modo === 'ambos' ? 0.6 : 0.78 })
            .bindTooltip(
              `<b>${esc(p.cidade)}</b><br>${fmtInt(p.t)} notas · <span style="color:#16A34A">EXEC ${fmtInt(p.e)}</span> · <span style="color:#E30613">NEXEC ${fmtInt(p.n)}</span><br>Taxa NEXEC <b>${fmtP(p.pn)}</b>`,
              { direction: 'top', offset: [0, -r + 2], className: 'mapa-dica' },
            )
            .on('click', () => clique.current?.(p.cidade));
          c.addTo(g);
          marcadores.current.set(p.cidade, c);
        });
    }
    if (modo !== 'bolhas') {
      const valor = (p: PontoMapa) => (peso === 'nexec' ? p.n : peso === 'exec' ? p.e : p.t);
      const maxV = Math.max(...pontos.map(valor), 1);
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const heat = (L as any).heatLayer(
        pontos.map((p) => [p.lat, p.lng, valor(p) / maxV]),
        {
          radius: 38,
          blur: 30,
          maxZoom: 11,
          minOpacity: 0.25,
          gradient: peso === 'exec' ? { 0.2: '#bbf7d0', 0.5: '#4ade80', 0.8: '#16A34A', 1: '#14532d' } : { 0.2: '#fde68a', 0.45: '#f59e0b', 0.7: '#E30613', 1: '#7A0610' },
        },
      );
      heat.addTo(m);
      camadaCalor.current = heat;
    }
    // enquadra quando o conjunto de cidades muda
    const assinatura = pontos.map((p) => p.cidade).sort().join('|');
    if (assinatura !== enquadrado.current) {
      enquadrado.current = assinatura;
      const b = L.latLngBounds(pontos.map((p) => [p.lat, p.lng] as [number, number]));
      m.fitBounds(b.pad(0.25), { maxZoom: 11, animate: !window.matchMedia('(prefers-reduced-motion: reduce)').matches });
    }
  }, [pontos, modo, peso, limite]);

  // destaque da cidade selecionada / sob o mouse na tabela
  useEffect(() => {
    marcadores.current.forEach((c, cidade) => {
      const ativo = cidade === selecionada || cidade === destacada;
      c.setStyle({ weight: ativo ? 3.5 : 1.5, color: ativo ? '#111318' : '#ffffff' });
      if (cidade === destacada) {
        c.bringToFront();
        c.openTooltip();
      } else if (cidade !== selecionada) c.closeTooltip();
    });
  }, [selecionada, destacada, pontos]);

  return <div ref={el} className="mapa-unigas z-0 w-full overflow-hidden rounded-2xl" style={{ height: altura }} role="region" aria-label="Mapa dos municípios com notas EXEC e NEXEC" tabIndex={0} />;
}
