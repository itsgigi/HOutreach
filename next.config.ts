import type { NextConfig } from "next";

// Dashboard interna e sempre dinamica (legge Google Sheets a ogni richiesta):
// niente Cache Components, modello di rendering classico.
const nextConfig: NextConfig = {
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
