import { useEffect, useRef, useState } from 'react';
import { Camera, Eraser, ImageOff, RotateCcw, Undo2 } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { reduzirFoto } from '@/lib/habitado/offline';
import { cn } from '@/lib/utils';

type Ponto = [number, number];

/** Área para assinar ou desenhar (mouse, caneta ou toque). Devolve PNG em dataURL. */
export function PadDesenho({ valor, onChange, rotulo = 'Assine aqui', altura = 200, desfazer, erro }: { valor?: string; onChange: (v: string | undefined) => void; rotulo?: string; altura?: number; desfazer?: boolean; erro?: boolean }) {
  const cv = useRef<HTMLCanvasElement>(null);
  const tracos = useRef<Ponto[][]>([]);
  const atual = useRef<Ponto[] | null>(null);
  const [vazio, setVazio] = useState(!valor);

  const redesenhar = () => {
    const c = cv.current;
    if (!c) return;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.strokeStyle = '#111827';
    ctx.lineWidth = 2.6 * (c.width / c.clientWidth);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (const t of tracos.current) {
      ctx.beginPath();
      t.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
      if (t.length === 1) ctx.lineTo(t[0][0] + 0.1, t[0][1] + 0.1);
      ctx.stroke();
    }
  };

  useEffect(() => {
    const c = cv.current!;
    const k = window.devicePixelRatio || 1;
    c.width = c.clientWidth * k;
    c.height = altura * k;
    redesenhar();
    if (valor) {
      const img = new Image();
      img.onload = () => c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
      img.src = valor;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const pos = (e: React.PointerEvent): Ponto => {
    const r = cv.current!.getBoundingClientRect();
    const k = cv.current!.width / r.width;
    return [(e.clientX - r.left) * k, (e.clientY - r.top) * k];
  };
  const salvar = () => {
    const vaz = !tracos.current.length;
    setVazio(vaz);
    onChange(vaz ? undefined : cv.current!.toDataURL('image/png'));
  };

  return (
    <div>
      <div className={cn('relative overflow-hidden rounded-2xl border-2 bg-white', erro ? 'border-danger' : 'border-line')} style={{ height: altura }}>
        <canvas
          ref={cv}
          className="h-full w-full touch-none"
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId);
            atual.current = [pos(e)];
            tracos.current.push(atual.current);
            setVazio(false);
            redesenhar();
          }}
          onPointerMove={(e) => {
            if (!atual.current) return;
            atual.current.push(pos(e));
            redesenhar();
          }}
          onPointerUp={() => {
            atual.current = null;
            salvar();
          }}
        />
        {vazio && !valor && <span className="pointer-events-none absolute inset-0 grid place-items-center text-[19px] text-muted/70">{rotulo}</span>}
      </div>
      <div className="mt-2 flex gap-2">
        {desfazer && (
          <button type="button" className="flex min-h-[48px] items-center gap-2 rounded-xl border border-line px-4 text-[16px]" onClick={() => { tracos.current.pop(); redesenhar(); salvar(); }}>
            <Undo2 className="h-5 w-5" /> Desfazer
          </button>
        )}
        <button type="button" className="flex min-h-[48px] items-center gap-2 rounded-xl border border-line px-4 text-[16px]" onClick={() => { tracos.current = []; redesenhar(); setVazio(true); onChange(undefined); }}>
          {desfazer ? <Eraser className="h-5 w-5" /> : <RotateCcw className="h-5 w-5" />} {desfazer ? 'Apagar' : 'Limpar'}
        </button>
      </div>
    </div>
  );
}

/** Botão grande que abre a câmera; mostra a foto reduzida. */
export function CampoFoto({ valor, onChange, rotulo, erro }: { valor?: string; onChange: (v: string | undefined) => void; rotulo: string; erro?: boolean }) {
  const input = useRef<HTMLInputElement>(null);
  const [lendo, setLendo] = useState(false);
  return (
    <div>
      {valor ? (
        <div className="relative overflow-hidden rounded-2xl border border-line">
          <img src={valor} alt={rotulo} className="max-h-[360px] w-full object-contain" />
        </div>
      ) : null}
      <button
        type="button"
        onClick={() => input.current?.click()}
        className={cn('mt-2 flex min-h-[64px] w-full items-center justify-center gap-3 rounded-2xl border-2 border-dashed text-[19px] font-semibold', erro ? 'border-danger text-danger' : 'border-brand/40 text-brand')}
      >
        <Camera className="h-6 w-6" /> {lendo ? 'Preparando a foto…' : valor ? 'Tirar outra foto' : rotulo}
      </button>
      <input
        ref={input}
        type="file"
        accept="image/*"
        capture="environment"
        hidden
        onChange={async (e) => {
          const f = e.target.files?.[0];
          if (!f) return;
          setLendo(true);
          try {
            onChange(await reduzirFoto(f));
          } finally {
            setLendo(false);
            e.target.value = '';
          }
        }}
      />
    </div>
  );
}

/** Foto/assinatura guardada no Drive: só carrega pelo Apps Script (acesso conferido e registrado). */
export function Midia({ id, alt, className }: { id?: string; alt: string; className?: string }) {
  const [ver, setVer] = useState(false);
  const q = useQuery({ queryKey: ['midia', id], queryFn: () => api<{ dataUrl: string }>('habMidia', { id }), enabled: !!id && ver, staleTime: Infinity });
  if (!id) return <span className="inline-flex items-center gap-1 text-[12.5px] text-muted"><ImageOff className="h-4 w-4" /> sem imagem</span>;
  if (!ver)
    return (
      <button type="button" onClick={() => setVer(true)} className="inline-flex items-center gap-1.5 rounded-lg border border-line px-2.5 py-1.5 text-[12.5px] font-medium hover:bg-elevated">
        <Camera className="h-4 w-4" /> Ver {alt.toLowerCase()}
      </button>
    );
  if (q.isLoading) return <span className="text-[12.5px] text-muted">Carregando…</span>;
  if (q.error) return <span className="text-[12.5px] text-danger">Não foi possível abrir.</span>;
  return <img src={q.data!.dataUrl} alt={alt} className={cn('rounded-xl border border-line bg-white', className)} />;
}
