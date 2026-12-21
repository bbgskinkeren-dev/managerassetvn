"use client";
import { Children, isValidElement, useEffect, useId, useRef, useState, type ChangeEvent, type KeyboardEvent, type ReactNode } from "react";
import { Check, ChevronDown } from "lucide-react";
import { usePopover } from "./usePopover";

type Opt = { value: string; label: string; disabled?: boolean };
type Props = {
  name?: string; value?: string; defaultValue?: string; required?: boolean; disabled?: boolean;
  className?: string; "aria-label"?: string; children: ReactNode;
  onChange?: (e: ChangeEvent<HTMLSelectElement>) => void;
};

const text = (n: ReactNode): string =>
  typeof n === "string" || typeof n === "number" ? String(n) : Array.isArray(n) ? n.map(text).join("") : "";

function readOptions(children: ReactNode): Opt[] {
  return Children.toArray(children).flatMap((c) => {
    if (!isValidElement<{ value?: string; disabled?: boolean; children?: ReactNode }>(c)) return [];
    if (c.type !== "option") return readOptions(c.props.children);
    const label = text(c.props.children);
    return [{ value: String(c.props.value ?? label), label, disabled: c.props.disabled }];
  });
}

/** Pengganti <select>: tampilan sendiri, tetapi <select> asli tetap ada (tersembunyi) untuk submit form, required, dan event change. */
export default function Dropdown({ name, value, defaultValue, required, disabled, className = "input", onChange, children, ...rest }: Props) {
  const opts = readOptions(children);
  const initial = value ?? defaultValue ?? opts[0]?.value ?? "";
  const [inner, setInner] = useState(initial);
  const current = value ?? inner;
  const [active, setActive] = useState(0);
  const [query, setQuery] = useState("");
  const [bad, setBad] = useState(false);
  const native = useRef<HTMLSelectElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const { open, setOpen, anchor, panel } = usePopover();
  const id = useId();
  const list = opts.filter((o) => !(o.disabled && o.value === "")); // placeholder tidak ikut daftar
  const searchable = list.length > 8;
  const shown = query ? list.filter((o) => o.label.toLowerCase().includes(query.toLowerCase())) : list;
  const picked = opts.find((o) => o.value === current);
  const inline = /(^|\s)!?w-auto|rounded-full/.test(className);

  useEffect(() => { if (value === undefined) setInner(initial); }, [initial]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const form = native.current?.form;
    if (!form) return;
    // React 19 me-reset form setelah server action: ikuti nilai <select> asli
    const reset = () => setTimeout(() => { setInner(native.current?.value ?? ""); setBad(false); });
    form.addEventListener("reset", reset);
    return () => form.removeEventListener("reset", reset);
  }, []);
  useEffect(() => {
    if (open) panel.current?.querySelector("[data-active]")?.scrollIntoView({ block: "nearest" });
  }, [open, active, panel]);

  const show = () => { setQuery(""); setActive(Math.max(0, list.findIndex((o) => o.value === current))); setOpen(true); };
  const close = () => { setOpen(false); button.current?.focus(); };
  const pick = (o: Opt) => {
    if (o.disabled) return;
    const el = native.current!;
    if (el.value !== o.value) {
      el.value = o.value;
      el.dispatchEvent(new Event("change", { bubbles: true }));
    }
    setBad(false);
    close();
  };
  const onKey = (e: KeyboardEvent) => {
    if (!open) {
      if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); show(); }
      return;
    }
    const last = shown.length - 1;
    const to = e.key === "ArrowDown" ? Math.min(last, active + 1) : e.key === "ArrowUp" ? Math.max(0, active - 1) : e.key === "Home" ? 0 : e.key === "End" ? last : null;
    if (to !== null) { e.preventDefault(); setActive(to); }
    else if (e.key === "Enter" || (e.key === " " && !searchable)) { e.preventDefault(); if (shown[active]) pick(shown[active]); }
    else if (e.key === "Escape") { e.preventDefault(); close(); }
    else if (e.key === "Tab") setOpen(false);
  };

  return (
    <div ref={anchor} className={`relative ${inline ? "inline-block align-middle" : "block"}`}>
      <button
        ref={button} type="button" role="combobox" aria-expanded={open} aria-controls={`${id}-list`} aria-haspopup="listbox"
        aria-activedescendant={open && !searchable ? `${id}-${active}` : undefined} aria-invalid={bad || undefined}
        aria-label={rest["aria-label"]} disabled={disabled} onClick={() => (open ? setOpen(false) : show())} onKeyDown={onKey}
        className={`${className} dd-trigger ${bad ? "dd-bad" : ""}`}
      >
        <span className={`truncate ${current === "" && picked?.disabled ? "text-slate-400" : ""}`}>{picked?.label ?? ""}</span>
        <ChevronDown aria-hidden className={`w-4 h-4 shrink-0 text-brand-muted transition-transform ${open ? "rotate-180" : ""}`} />
      </button>
      <select
        ref={native} name={name} required={required} disabled={disabled} tabIndex={-1} aria-hidden className="sr-only"
        {...(value === undefined ? { defaultValue } : { value })}
        onChange={(e) => { if (value === undefined) setInner(e.target.value); onChange?.(e); }}
        onInvalid={(e) => { e.preventDefault(); setBad(true); if (e.currentTarget.form?.querySelector(":invalid") === e.currentTarget) button.current?.focus(); }}
      >
        {children}
      </select>
      {bad && <span role="alert" className="block text-[11px] font-semibold text-rose-600 mt-1">Pilih salah satu</span>}
      {open && (
        <div ref={panel} popover="manual" className="pop" onClick={(e) => e.preventDefault()}>
          {searchable && (
            <input
              autoFocus value={query} onChange={(e) => { setQuery(e.target.value); setActive(0); }} onKeyDown={onKey}
              placeholder="Cari..." aria-label="Cari pilihan" aria-activedescendant={`${id}-${active}`} className="input mb-1.5"
            />
          )}
          <div id={`${id}-list`} role="listbox" className="max-h-60 overflow-y-auto">
            {shown.map((o, i) => (
              <button
                key={o.value} id={`${id}-${i}`} type="button" role="option" tabIndex={-1} aria-selected={o.value === current}
                disabled={o.disabled} data-active={i === active || undefined} onPointerMove={() => setActive(i)} onClick={() => pick(o)} className="pop-item"
              >
                <span>{o.label}</span>
                {o.value === current && <Check aria-hidden className="w-3.5 h-3.5 shrink-0" />}
              </button>
            ))}
            {!shown.length && <div className="px-3 py-2 text-xs text-brand-muted">Tidak ada yang cocok</div>}
          </div>
        </div>
      )}
    </div>
  );
}
