import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";
export default defineConfig(function (_a) {
    var _b;
    var mode = _a.mode;
    var env = loadEnv(mode, ".", "");
    return {
        plugins: [react()],
        server: {
            host: "0.0.0.0",
            proxy: { "/api": (_b = env.VITE_API_PROXY) !== null && _b !== void 0 ? _b : "http://localhost:8000" },
        },
    };
});
