import { describe, expect, it } from "vitest";
import { parseMarkdown } from "./markdownLite";

describe("parseMarkdown", () => {
  it("以 | 开头但不构成表格的行按段落处理且不卡死", () => {
    const blocks = parseMarkdown("| 未闭合的管道文本\n后续普通行\n| 另一行");
    expect(blocks).toEqual([
      { type: "p", content: "| 未闭合的管道文本\n后续普通行\n| 另一行" },
    ]);
  });

  it("正常表格与后续段落仍能识别", () => {
    const blocks = parseMarkdown("| A | B |\n| - | - |\n| 1 | 2 |\n\n正文");
    expect(blocks[0]).toEqual({ type: "table", meta: ["A", "B"], content: [["1", "2"]] });
    expect(blocks[1]).toEqual({ type: "p", content: "正文" });
  });
});
