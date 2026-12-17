import nextCoreWebVitals from "eslint-config-next/core-web-vitals";
import nextTypescript from "eslint-config-next/typescript";
import tseslint from "typescript-eslint";

/**
 * Files that are not application source: generated output, legacy static site
 * copies, and data snapshots.
 */
const IGNORED = [
  "node_modules/**",
  ".next/**",
  "out/**",
  "build/**",
  "public/**",
  "assets/**",
  "data/**",
  "database/**",
  "next-env.d.ts",
  "**/*.tsbuildinfo",
];

export default tseslint.config(
  {
    name: "clearbot/ignores",
    ignores: IGNORED,
  },
  ...nextCoreWebVitals,
  ...nextTypescript,
  {
    name: "clearbot/typescript-type-checked",
    files: ["**/*.ts", "**/*.tsx"],
    extends: [tseslint.configs.recommendedTypeChecked],
    languageOptions: {
      parserOptions: {
        projectService: true,
        tsconfigRootDir: import.meta.dirname,
      },
    },
    rules: {
      // The public and admin API responses are hand-written JSON. Payloads are
      // narrowed at the boundary instead of being asserted into existence.
      "@typescript-eslint/no-unsafe-assignment": "error",
      "@typescript-eslint/no-unsafe-member-access": "error",
    },
  },
  {
    name: "clearbot/unused-vars",
    rules: {
      // `({ privateField, ...publicFields }) => publicFields` is the API's
      // redaction idiom; the omitted binding is deliberately unused.
      "@typescript-eslint/no-unused-vars": [
        "warn",
        { ignoreRestSiblings: true, argsIgnorePattern: "^_" },
      ],
    },
  },
  {
    // The Node API process, its modules, the test suite and one-off scripts are
    // CommonJS and are intentionally excluded from the TypeScript project, so
    // they get syntax rules only. `globals` for node/browser come from
    // `eslint-config-next`.
    name: "clearbot/node-commonjs",
    files: ["**/*.js", "**/*.cjs"],
    languageOptions: {
      sourceType: "commonjs",
    },
    rules: {
      "@typescript-eslint/no-require-imports": "off",
    },
  },
  {
    // The legacy HTML pages and the admin media manager deliberately render
    // plain `<img>` elements, and the admin redirects with
    // `window.location.href = "/admin/login"`. Neither is a bug to fix here.
    name: "clearbot/legacy-interop",
    files: ["**/*.ts", "**/*.tsx"],
    rules: {
      "@next/next/no-img-element": "off",
      "@next/next/no-location-assign-relative-destination": "off",
    },
  },
);
