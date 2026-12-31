import type { Config } from "prettier";
import type { PluginOptions } from "prettier-plugin-tailwindcss";

export default {
  tailwindStylesheet: "./app/app.css",
  plugins: ["prettier-plugin-tailwindcss"],
} satisfies Config & PluginOptions;
