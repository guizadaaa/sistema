"use client";

import { useEffect, useState } from "react";
import { Download, Share, X } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { pedirInstalacao, useModoInstalar } from "@/lib/instalar-app";
import { cn } from "@/lib/utils";

/** Ajuda do iPhone: o Safari não tem botão de instalar — é pelo Compartilhar. */
function AjudaIphone({ aberta, aoFechar }: { aberta: boolean; aoFechar: () => void }) {
  return (
    <Dialog open={aberta} onOpenChange={(v) => !v && aoFechar()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Instalar a Aura no iPhone</DialogTitle>
          <DialogDescription>Ela abre em tela cheia, como um aplicativo.</DialogDescription>
        </DialogHeader>
        <ol className="flex flex-col gap-3 text-sm" data-testid="ajuda-iphone">
          <li className="flex items-center gap-3">
            <span className="bg-muted flex size-9 shrink-0 items-center justify-center rounded-md">
              <Share className="size-5" aria-hidden />
            </span>
            <span>
              Toque em <strong>Compartilhar</strong> (□↑), na barra do Safari.
            </span>
          </li>
          <li className="flex items-center gap-3">
            {/* eslint-disable-next-line @next/next/no-img-element -- ícone estático da Aura */}
            <img src="/icone-192.png" alt="" className="size-9 shrink-0 rounded-md" />
            <span>
              Depois, em <strong>Adicionar à Tela de Início</strong>.
            </span>
          </li>
        </ol>
      </DialogContent>
    </Dialog>
  );
}

/** "Instalar o app" — só aparece quando dá para instalar (ou no iPhone, com a ajuda). */
export function ItemInstalarApp({ className, aoInstalar }: { className?: string; aoInstalar?: () => void }) {
  const modo = useModoInstalar();
  const [ajuda, setAjuda] = useState(false);
  if (!modo) return null;
  return (
    <>
      <Button
        type="button"
        variant="ghost"
        className={cn("justify-start", className)}
        data-testid="instalar-app"
        onClick={async () => {
          if (modo === "ios") return setAjuda(true); // a gaveta fica aberta por baixo da ajuda
          await pedirInstalacao();
          aoInstalar?.();
        }}
      >
        <Download /> Instalar o app
      </Button>
      <AjudaIphone aberta={ajuda} aoFechar={() => setAjuda(false)} />
    </>
  );
}

const CHAVE_AVISO = "aura:aviso-instalar";

function avisoJaVisto(): boolean {
  try {
    return window.localStorage.getItem(CHAVE_AVISO) === "1";
  } catch {
    return true; // sem armazenamento: não insiste a cada página
  }
}

function marcarAvisoVisto() {
  try {
    window.localStorage.setItem(CHAVE_AVISO, "1");
  } catch {
    // sem armazenamento: só não lembra
  }
}

/** Aviso discreto, uma vez só, no primeiro acesso pelo celular. */
export function AvisoInstalarApp() {
  const modo = useModoInstalar();
  const [visivel, setVisivel] = useState(false);
  const [ajuda, setAjuda] = useState(false);

  useEffect(() => {
    const celular = window.matchMedia("(max-width: 1023px)").matches;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- preferência local, lida só no navegador
    setVisivel(celular && !avisoJaVisto());
  }, []);

  if (!modo) return null;

  const fechar = () => {
    marcarAvisoVisto();
    setVisivel(false);
  };

  return (
    <>
      {visivel && (
      <div
        role="region"
        aria-label="Instalar a Aura"
        data-testid="aviso-instalar"
        className="bg-card fixed inset-x-2 bottom-2 z-40 flex items-center gap-3 rounded-xl border p-3 shadow-lg lg:hidden"
      >
        {/* eslint-disable-next-line @next/next/no-img-element -- ícone estático da Aura */}
        <img src="/icone-192.png" alt="" className="size-10 shrink-0 rounded-lg" />
        <p className="min-w-0 flex-1 text-sm">Instale a Aura no seu celular para abrir em tela cheia.</p>
        <div className="flex shrink-0 flex-col gap-1">
          <Button
            type="button"
            size="sm"
            className="h-9"
            onClick={async () => {
              if (modo === "ios") setAjuda(true);
              else await pedirInstalacao();
              fechar();
            }}
          >
            Instalar
          </Button>
          <Button type="button" size="sm" variant="ghost" className="h-9" onClick={fechar}>
            Agora não
          </Button>
        </div>
        <button type="button" onClick={fechar} aria-label="Fechar aviso" className="sr-only">
          <X />
        </button>
      </div>
      )}
      <AjudaIphone aberta={ajuda} aoFechar={() => setAjuda(false)} />
    </>
  );
}
