/**
 * 极淡泥金流光覆盖层（替代旧扫描线）。
 *
 * 单独放在 pointer-events-none 的绝对定位覆盖层里，避免在父容器加 overflow:hidden
 * 而裁剪 TermTip 气泡、ECharts tooltip 等悬浮元素。
 *
 * 用法：父容器加 `relative`（可叠加 hud-frame 铜护角），然后把 <ScanOverlay /> 放在首位。
 */
export default function ScanOverlay() {
  return (
    <div
      aria-hidden
      className="hud-scan pointer-events-none absolute inset-0 z-10"
      style={{ position: "absolute" }}
    />
  );
}
