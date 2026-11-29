// React 挂载入口：渲染根组件并加载全局样式。
import { createRoot } from "react-dom/client";
import App from "./App";
import "./index.css";

// 非空断言表示 root 节点由 index.html 保证存在。
createRoot(document.getElementById("root")!).render(<App />);