/**
 * MODO DEMONSTRAÇÃO — executa o backend real (apps-script/*.gs, embutido no
 * build pelo plugin "gas-backend" do vite.config.ts) dentro do navegador.
 */
// @ts-expect-error módulo virtual gerado no build
import * as gas from 'virtual:gas-backend';
import { apagarEstado, emails, estaVazio, salvarEstado } from './gasMock';

/** Logins da demonstração: o administrador + os gestores do seed (apps-script/90_setup.gs). */
export function loginsDemo() {
  const seed: { nome: string; email: string; contratos: string; rotulo?: string }[] = gas.USUARIOS_SEED ?? [];
  return [
    { perfil: 'Administrador', email: 'admin@unigas.demo', senha: 'Admin1234' },
    ...seed.map((u) => ({ perfil: u.rotulo ?? `${u.nome} – só ${u.contratos}`, email: u.email, senha: 'Demo1234' })),
  ];
}

function inicializar() {
  if (!estaVazio()) return;
  gas.setup();
  gas.resetMemo();
  if (import.meta.env.VITE_DEMO_SEM_EXEMPLO !== '1') gas.gerarDadosExemplo(3);
  gas.resetMemo();
  gas.definirSenhaPorEmail_('admin@unigas.demo', 'Admin1234');
  loginsDemo().slice(1).forEach((l) => {
    gas.resetMemo();
    gas.definirSenhaPorEmail_(l.email, 'Demo1234');
  });
  gas.resetMemo();
  salvarEstado();
}

let pronto = false;

export async function chamarDemo(action: string, payload: unknown, token: string | null) {
  if (!pronto) {
    inicializar();
    pronto = true;
  }
  const extra = Number((() => { try { return localStorage.getItem('demo_latencia'); } catch { return 0; } })() || 0);
  await new Promise((r) => setTimeout(r, 120 + Math.random() * 180 + extra));
  const out = gas.doPost({ postData: { contents: JSON.stringify({ action, payload, token }) } });
  salvarEstado();
  return JSON.parse(out.getContent());
}

export function restaurarDemo() {
  apagarEstado();
  try {
    localStorage.removeItem('unigasprod_token');
  } catch {
    /* ignora */
  }
  window.location.reload();
}

export { emails as emailsDemo };
