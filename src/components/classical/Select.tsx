import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";

interface ParsedOption {
  value: string;
  label: React.ReactNode;
  disabled?: boolean;
  style?: React.CSSProperties;
}

export interface SelectChangeEvent {
  target: { value: string };
  currentTarget: { value: string };
}

export interface SelectProps {
  value?: string | number | null;
  defaultValue?: string | number | null;
  onChange?: (event: SelectChangeEvent) => void;
  children?: React.ReactNode;
  className?: string;
  disabled?: boolean;
  id?: string;
  name?: string;
  title?: string;
  placeholder?: string;
  style?: React.CSSProperties;
  "aria-label"?: string;
}

function parseOptions(children: React.ReactNode): ParsedOption[] {
  const out: ParsedOption[] = [];
  React.Children.forEach(children, (child) => {
    if (!React.isValidElement(child)) return;
    const el = child as React.ReactElement<{ children?: React.ReactNode; value?: string | number; disabled?: boolean; style?: React.CSSProperties }>;
    if (el.type === React.Fragment) {
      out.push(...parseOptions(el.props.children));
      return;
    }
    const p = el.props;
    if (String(el.type) === "optgroup") {
      out.push(...parseOptions(p.children));
      return;
    }
    const rawVal = p.value !== undefined ? p.value : (typeof p.children === "string" || typeof p.children === "number" ? p.children : "");
    out.push({
      value: String(rawVal),
      label: p.children,
      disabled: Boolean(p.disabled),
      style: p.style,
    });
  });
  return out;
}

function Chevron({ open }: { open: boolean }) {
  return (
    <svg
      viewBox="0 0 16 16"
      aria-hidden="true"
      className={`xuan-select-chevron h-3.5 w-3.5 shrink-0 transition-transform duration-200 ${open ? "rotate-180" : ""}`}
    >
      <path d="M3.2 5.8L8 10.2l4.8-4.4" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M2 3.6h12" fill="none" stroke="currentColor" strokeWidth="0.8" strokeOpacity="0.35" />
    </svg>
  );
}

export default function Select(props: SelectProps) {
  const { value, defaultValue, onChange, children, className = "", disabled, id, title, style, placeholder, name } = props;
  const ariaLabel = props["aria-label"];
  const options = useMemo(() => parseOptions(children), [children]);
  const isControlled = value !== undefined;
  const [innerValue, setInnerValue] = useState(() => String(defaultValue ?? ""));
  const currentValue = isControlled ? String(value ?? "") : innerValue;

  const selected = options.find((o) => o.value === currentValue);
  const selectedLabel = selected ? selected.label : (currentValue || placeholder || "请选择");

  const [open, setOpen] = useState(false);
  const [highlight, setHighlight] = useState(0);
  const [pos, setPos] = useState<{ left: number; width: number; top?: number; bottom?: number; maxHeight: number } | null>(null);

  const wrapRef = useRef<HTMLDivElement>(null);
  const btnRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const itemRefs = useRef<Array<HTMLDivElement | null>>([]);
  const listboxId = React.useId();

  const updatePos = useCallback(() => {
    const btn = btnRef.current;
    if (!btn) return;
    const rect = btn.getBoundingClientRect();
    const gap = 6;
    const desiredMax = 296;
    const spaceBelow = window.innerHeight - rect.bottom - gap - 12;
    const spaceAbove = rect.top - gap - 12;
    const up = spaceBelow < 200 && spaceAbove > spaceBelow;
    const avail = Math.min(desiredMax, Math.max(140, up ? spaceAbove : spaceBelow));
    const width = Math.min(Math.max(rect.width, 132), window.innerWidth - 24);
    let left = rect.left;
    if (left + width > window.innerWidth - 12) left = window.innerWidth - width - 12;
    if (left < 12) left = 12;
    if (up) {
      setPos({ left, width, bottom: window.innerHeight - rect.top + gap, maxHeight: avail });
    } else {
      setPos({ left, width, top: rect.bottom + gap, maxHeight: avail });
    }
  }, []);

  const scrollHighlightIntoMenu = useCallback((idx: number) => {
    const menu = menuRef.current;
    const item = itemRefs.current[idx];
    if (!menu || !item) return;
    const m = menu.getBoundingClientRect();
    const r = item.getBoundingClientRect();
    if (r.top < m.top + 8) menu.scrollTop -= m.top - r.top + 8;
    else if (r.bottom > m.bottom - 8) menu.scrollTop += r.bottom - m.bottom + 8;
  }, []);

  const openList = useCallback((focusFirst = false) => {
    if (disabled) return;
    updatePos();
    const selIdx = options.findIndex((o) => o.value === currentValue && !o.disabled);
    let initIdx = selIdx >= 0 ? selIdx : options.findIndex((o) => !o.disabled);
    if (initIdx < 0) initIdx = 0;
    if (focusFirst) {
      initIdx = options.findIndex((o) => !o.disabled);
      if (initIdx < 0) initIdx = 0;
    }
    setHighlight(initIdx);
    setOpen(true);
  }, [disabled, options, currentValue, updatePos]);

  const closeList = useCallback((restoreFocus = false) => {
    setOpen(false);
    if (restoreFocus) btnRef.current?.focus();
  }, []);

  const commit = useCallback((val: string, idx: number) => {
    const opt = options[idx];
    if (opt?.disabled) return;
    if (!isControlled) setInnerValue(val);
    onChange?.({ target: { value: val }, currentTarget: { value: val } });
    closeList(true);
  }, [options, isControlled, onChange, closeList]);

  const moveHighlight = useCallback((delta: number) => {
    if (!options.length) return;
    let next = highlight;
    for (let step = 0; step < options.length; step++) {
      next = (next + delta + options.length) % options.length;
      if (!options[next]?.disabled) break;
    }
    setHighlight(next);
    requestAnimationFrame(() => scrollHighlightIntoMenu(next));
  }, [highlight, options, scrollHighlightIntoMenu]);

  useEffect(() => {
    if (!open) return;
    updatePos();
    const raf = requestAnimationFrame(() => scrollHighlightIntoMenu(highlight));
    const onDocDown = (e: Event) => {
      const t = e.target as Node | null;
      if (!t) return;
      if (wrapRef.current?.contains(t) || menuRef.current?.contains(t)) return;
      setOpen(false);
    };
    const onScroll = (e: Event) => {
      if (menuRef.current && menuRef.current.contains(e.target as Node)) return;
      updatePos();
    };
    const onResize = () => updatePos();
    document.addEventListener("mousedown", onDocDown, true);
    window.addEventListener("scroll", onScroll, true);
    window.addEventListener("resize", onResize);
    return () => {
      cancelAnimationFrame(raf);
      document.removeEventListener("mousedown", onDocDown, true);
      window.removeEventListener("scroll", onScroll, true);
      window.removeEventListener("resize", onResize);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, updatePos]);

  function onTriggerKeyDown(e: React.KeyboardEvent<HTMLButtonElement>) {
    if (disabled) return;
    if (!open) {
      if (e.key === "ArrowDown" || e.key === "ArrowUp" || e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        openList();
      }
      return;
    }
    switch (e.key) {
      case "ArrowDown":
        e.preventDefault();
        moveHighlight(1);
        break;
      case "ArrowUp":
        e.preventDefault();
        moveHighlight(-1);
        break;
      case "Home": {
        e.preventDefault();
        const first = options.findIndex((o) => !o.disabled);
        if (first >= 0) { setHighlight(first); requestAnimationFrame(() => scrollHighlightIntoMenu(first)); }
        break;
      }
      case "End": {
        e.preventDefault();
        for (let i = options.length - 1; i >= 0; i--) {
          if (!options[i].disabled) { setHighlight(i); requestAnimationFrame(() => scrollHighlightIntoMenu(i)); break; }
        }
        break;
      }
      case "Enter":
      case " ": {
        e.preventDefault();
        const opt = options[highlight];
        if (opt) commit(opt.value, highlight);
        break;
      }
      case "Escape":
        e.preventDefault();
        closeList(true);
        break;
      case "Tab":
        setOpen(false);
        break;
    }
  }

  return (
    <div ref={wrapRef} className={`xuan-select relative ${className.includes("w-full") ? "w-full" : ""}`}>
      {name ? <input type="hidden" name={name} value={currentValue} /> : null}
      <button
        ref={btnRef}
        type="button"
        id={id}
        title={title}
        style={style}
        disabled={disabled}
        aria-label={ariaLabel}
        role="combobox"
        aria-expanded={open}
        aria-controls={listboxId}
        aria-haspopup="listbox"
        aria-activedescendant={open && options[highlight] ? `${listboxId}-opt-${highlight}` : undefined}
        className={`xuan-select-trigger input-xuan ${className} ${open ? "is-open" : ""}`}
        onClick={() => (open ? closeList() : openList())}
        onKeyDown={onTriggerKeyDown}
      >
        <span className="xuan-select-label">{selectedLabel}</span>
        <Chevron open={open} />
      </button>

      {open && pos && typeof document !== "undefined"
        ? createPortal(
            <div
              ref={menuRef}
              id={listboxId}
              role="listbox"
              aria-label={ariaLabel || title || "下拉选择"}
              tabIndex={-1}
              className="xuan-select-menu"
              style={{
                position: "fixed",
                left: pos.left,
                width: pos.width,
                top: pos.top,
                bottom: pos.bottom,
                maxHeight: pos.maxHeight,
                zIndex: 1000,
              }}
            >
              {options.length === 0 ? (
                <div className="px-3 py-3 text-center font-song text-xs text-paper-500">暂无可选项</div>
              ) : (
                options.map((opt, i) => {
                  const isSel = opt.value === currentValue;
                  const isHi = i === highlight;
                  return (
                    <div
                      key={`${opt.value}-${i}`}
                      id={`${listboxId}-opt-${i}`}
                      ref={(el) => { itemRefs.current[i] = el; }}
                      role="option"
                      aria-selected={isSel}
                      aria-disabled={opt.disabled || undefined}
                      style={opt.style}
                      className={`xuan-select-option ${isSel ? "is-selected" : ""} ${isHi ? "is-highlighted" : ""} ${opt.disabled ? "is-disabled" : ""}`}
                      onMouseEnter={() => { if (!opt.disabled) setHighlight(i); }}
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => commit(opt.value, i)}
                    >
                      <span className="flex min-w-0 items-center gap-2">
                        <span className={`xuan-select-mark ${isSel ? "is-on" : ""}`} aria-hidden="true" />
                        <span className="truncate">{opt.label}</span>
                      </span>
                      {isSel && <span className="xuan-select-diamond" aria-hidden="true">◆</span>}
                    </div>
                  );
                })
              )}
            </div>,
            document.body,
          )
        : null}
    </div>
  );
}
