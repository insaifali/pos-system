// Code checks: npm run lint
const js = require("@eslint/js");
const react = require("eslint-plugin-react");
const globals = require("globals");

module.exports = [
  { ignores: ["client/dist/**", "dist-electron/**", "node_modules/**"] },
  js.configs.recommended,
  {
    files: ["server/**/*.js", "prisma/**/*.js", "scripts/**/*.js", "electron/**/*.js", "ai/**/*.js", "tests/**/*.js", "*.config.js"],
    languageOptions: { sourceType: "commonjs", ecmaVersion: 2023, globals: { ...globals.node, ...globals.jest } },
    rules: { "no-unused-vars": ["warn", { argsIgnorePattern: "^_", varsIgnorePattern: "^_" }] },
  },
  {
    files: ["client/**/*.{js,jsx,mjs}"],
    ...react.configs.flat.recommended,
    languageOptions: {
      ...react.configs.flat.recommended.languageOptions,
      sourceType: "module",
      ecmaVersion: 2023,
      globals: { ...globals.browser },
    },
    settings: { react: { version: "detect" } },
    rules: {
      ...react.configs.flat.recommended.rules,
      ...react.configs.flat["jsx-runtime"].rules,
      "react/prop-types": "off",
      "react/no-unescaped-entities": "off",
      "no-unused-vars": ["warn", { argsIgnorePattern: "^_", varsIgnorePattern: "^_" }],
    },
  },
];
