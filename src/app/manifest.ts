import type { MetadataRoute } from "next";

/**
 * Instalar a Aura como aplicativo (Android/desktop). Sem service worker nem
 * cache offline de propósito: os dados são sempre online, e guardar página
 * com dado de cliente no aparelho é risco.
 */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Aura",
    short_name: "Aura",
    description: "Sistema das lojas CVC 1710, 1714 e 1730",
    start_url: "/",
    display: "standalone",
    lang: "pt-BR",
    theme_color: "#0a0a0a",
    background_color: "#0a0a0a",
    icons: [
      { src: "/icone-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icone-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icone-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
