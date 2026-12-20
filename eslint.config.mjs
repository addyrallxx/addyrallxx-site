import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // public/ holds static vendored files (the Handled deck ships a minified GSAP), not source.
  globalIgnores([".next/**", "out/**", "build/**", "next-env.d.ts", "public/**", "raw-assets/**", "assets-src/**", "scratch-preview/**"]),
]);

export default eslintConfig;
