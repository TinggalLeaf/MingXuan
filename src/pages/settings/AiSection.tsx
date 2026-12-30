import AiConfigForm, { useAiConfigForm } from "@/components/ai/AiConfigForm";
import SectionCard from "./SectionCard";

export default function AiSection() {
  const form = useAiConfigForm();
  return (
    <SectionCard
      title="OpenAI 兼容接口"
      desc="统一使用 OpenAI Chat Completions 兼容接口，可连接 OpenAI、DeepSeek、Moonshot、通义千问及本地 Ollama、vLLM 等服务。保存后所有 AI 解读与问盘共用此配置。"
    >
      <AiConfigForm form={form} />
    </SectionCard>
  );
}
