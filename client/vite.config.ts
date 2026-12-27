import { defineConfig } from "vite";

// The window opens the page as a local file, where browsers refuse module scripts.
export default defineConfig({
  base: "./",
  build: {
    modulePreload: false,
    assetsInlineLimit: 200_000, // Ember's picture has to be inside the page: the graphics card refuses a local file.
    rollupOptions: { output: { format: "iife" } },
  },
  plugins: [
    {
      name: "plain-script",
      enforce: "post",
      transformIndexHtml: html => html.replace(/type="module" crossorigin/g, "defer").replace(/ crossorigin/g, ""),
    },
  ],
});
