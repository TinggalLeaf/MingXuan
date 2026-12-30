/** 运行环境检测（前后端通用） */

export const isTauri: boolean =
  typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
