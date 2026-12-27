import { resolve } from "node:path";
import { defineConfig } from "vite";
import dts from "vite-plugin-dts";

// https://vite.dev/config/
export default defineConfig({
  logLevel: "info",
  // tsconfig.json is a solution file with no sources; point at the lib config
  plugins: [dts({ tsconfigPath: "./tsconfig.app.json" })],
  server: {
    port: 5174,
  },
  build: {
    outDir: "dist",
    minify: false,
    lib: {
      // Could also be a dictionary or array of multiple entry points
      entry: resolve(import.meta.dirname, "src/index.ts"),
      name: "NEW_LIB",
      // the proper extensions will be added
      fileName: "NEW_LIB",
    },
    rolldownOptions: {
      // make sure to externalize deps that shouldn't be bundled into your library
      external: ["react", "react-dom", "react/jsx-runtime"],
      output: {
        // Provide global variables to use in the UMD build for externalized deps
        globals: {
          react: "React",
          "react-dom": "ReactDOM",
          "react/jsx-runtime": "jsxRuntime",
        },
      },
    },
  },
});
