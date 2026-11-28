import { TelaNaoEncontrada } from "@/components/tela-nao-encontrada";

/** Endereço que não existe (fora das páginas logadas). */
export default function NaoEncontrada() {
  return (
    <main className="flex-1 p-4">
      <TelaNaoEncontrada />
    </main>
  );
}
