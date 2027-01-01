import { describe, expect, it } from "vitest";
import { markdownToHtmlForPdf } from "./pdf";

describe("markdownToHtmlForPdf", () => {
  it("同一无空行块内多行标题均转换为 strong", () => {
    expect(markdownToHtmlForPdf("## 第一节\n### 第二节\n正文")).toBe(
      "<p><strong>第一节</strong><br/><strong>第二节</strong><br/>正文</p>",
    );
  });
});
