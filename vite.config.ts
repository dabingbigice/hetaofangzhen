// Vite 构建与开发服务器配置。
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  // React 插件负责 JSX 转译和开发期刷新。
  plugins: [react()],
  server: {
    // 只监听本机地址，避免局域网设备直接访问开发服务。
    host: "127.0.0.1",
    // 开发服务器固定使用 5173 端口，便于浏览器访问。
    port: 5173,
  },
});