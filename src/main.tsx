import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App";
import "./index.css";
import { initProfilesStore } from "@/lib/profiles";
import { initSettings } from "@/lib/settings";

// 应用启动：先同步应用本地缓存设置避免闪烁，后台完成磁盘 KV 水合与档案合并；
// 周公解梦典籍库改为进入解梦功能时按需懒加载，不拖累首屏启动。
initSettings();
void initProfilesStore().catch(() => {});

ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
