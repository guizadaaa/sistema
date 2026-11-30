"use client";

// "Instalar o app": guarda o evento beforeinstallprompt (Android/Chrome/Edge)
// para chamar prompt() no clique; no iPhone não existe esse evento — a tela
// mostra a ajuda "Compartilhar → Adicionar à Tela de Início". Some quando a
// Aura já está aberta como app (display-mode: standalone) ou foi instalada.

import { useSyncExternalStore } from "react";

type EventoInstalar = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: "accepted" | "dismissed" }> };

export type ModoInstalar = "prompt" | "ios" | null;

let evento: EventoInstalar | null = null;
let instalado = false;
const ouvintes = new Set<() => void>();
const avisar = () => ouvintes.forEach((f) => f());

if (typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault(); // nós mostramos o botão; o Chrome não mostra o dele
    evento = e as EventoInstalar;
    avisar();
  });
  window.addEventListener("appinstalled", () => {
    instalado = true;
    evento = null;
    avisar();
  });
}

function jaEhApp(): boolean {
  return (
    window.matchMedia?.("(display-mode: standalone)").matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

export function ehIphone(userAgent: string): boolean {
  return /iPhone|iPad|iPod/i.test(userAgent) && !/CriOS|FxiOS|EdgiOS/i.test(userAgent);
}

function modoAtual(): ModoInstalar {
  if (instalado || jaEhApp()) return null;
  if (evento) return "prompt";
  if (ehIphone(navigator.userAgent)) return "ios";
  return null;
}

const assinar = (f: () => void) => {
  ouvintes.add(f);
  return () => ouvintes.delete(f);
};

/** "prompt": dá para instalar com o diálogo do navegador; "ios": mostrar a ajuda; null: nada a oferecer. */
export function useModoInstalar(): ModoInstalar {
  return useSyncExternalStore(assinar, modoAtual, () => null);
}

/** Abre o diálogo de instalação do navegador (só no modo "prompt"). */
export async function pedirInstalacao(): Promise<boolean> {
  if (!evento) return false;
  const e = evento;
  evento = null;
  avisar();
  await e.prompt();
  const { outcome } = await e.userChoice;
  return outcome === "accepted";
}
