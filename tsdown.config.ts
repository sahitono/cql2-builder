import { defineConfig } from "tsdown"

export default defineConfig({
  entry: {
    index: "src/index.ts",
    text: "src/text.ts",
  },
  dts: true,
  exports: true,
  publint: true,
})
