import { defineConfig, configDefaults } from "vitest/config";
export default defineConfig({
  server: { proxy: { "/api": "http://127.0.0.1:3001" } },
  test: { exclude: [...configDefaults.exclude, "server/**"] },
});
