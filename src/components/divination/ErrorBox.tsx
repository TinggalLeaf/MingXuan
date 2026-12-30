interface ErrorBoxProps {
  message: string;
}

export default function ErrorBox({ message }: ErrorBoxProps) {
  return (
    <div className="anim-shake flex items-start gap-3 rounded-sm border border-cinnabar-500/40 bg-cinnabar-500/[0.07] px-4 py-3.5 text-sm text-cinnabar-400 outline outline-1 outline-offset-[-4px] outline-cinnabar-500/15">
      <span aria-hidden className="seal mt-0.5 shrink-0 text-[10px]">讹</span>
      <span className="font-song leading-relaxed">{message}</span>
    </div>
  );
}
