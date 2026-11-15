"use client";
import { useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent } from "react";
import { Icon } from "./icon";

/** A select-only combobox whose scrollable menu always starts below its trigger. */
export function DownSelect({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: string;
  options: { value: string; label: string; disabled?: boolean }[];
  onChange: (value: string) => void;
}) {
  const id = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const search = useRef({ text: "", at: 0 });
  const selected = options.findIndex((option) => option.value === value);
  function show() {
    setActive(selected >= 0 ? selected : options.findIndex((option) => !option.disabled));
    setOpen(true);
  }
  useLayoutEffect(() => {
    if (!open || !menu.current || !trigger.current) return;
    const panel = menu.current;
    // Popover top layer escapes both the native dialog and its scroll container.
    panel.showPopover();
    function position() {
      const rect = trigger.current!.getBoundingClientRect();
      const viewportBottom = window.visualViewport
        ? window.visualViewport.offsetTop + window.visualViewport.height
        : window.innerHeight;
      Object.assign(panel.style, {
        top: `${rect.bottom + 6}px`,
        left: `${rect.left}px`,
        width: `${rect.width}px`,
        maxHeight: `${Math.max(0, Math.min(280, viewportBottom - rect.bottom - 18))}px`,
      });
    }
    position();
    window.addEventListener("resize", position);
    window.addEventListener("scroll", position, true);
    window.visualViewport?.addEventListener("resize", position);
    return () => {
      panel.hidePopover();
      window.removeEventListener("resize", position);
      window.removeEventListener("scroll", position, true);
      window.visualViewport?.removeEventListener("resize", position);
    };
  }, [open]);
  useEffect(() => {
    if (!open) return;
    function outside(event: PointerEvent) {
      const target = event.target as Node;
      if (!menu.current?.contains(target) && !trigger.current?.contains(target)) setOpen(false);
    }
    document.addEventListener("pointerdown", outside, true);
    return () => document.removeEventListener("pointerdown", outside, true);
  }, [open]);
  useEffect(() => {
    if (open)
      menu.current?.querySelector(`[data-index="${active}"]`)?.scrollIntoView({ block: "nearest" });
  }, [open, active]);
  function choose(index: number) {
    if (options[index] && !options[index].disabled) onChange(options[index].value);
    setOpen(false);
  }
  function keyDown(event: KeyboardEvent<HTMLButtonElement>) {
    if (event.key === "Tab") {
      setOpen(false);
      return;
    }
    if (event.key === "Escape" && open) {
      event.preventDefault();
      event.stopPropagation();
      setOpen(false);
      return;
    }
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      if (open) choose(active);
      else show();
      return;
    }
    if (["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) {
      event.preventDefault();
      const enabled = options.flatMap((option, index) => (option.disabled ? [] : [index]));
      if (!enabled.length) return;
      const index = enabled.indexOf(open ? active : selected);
      const next =
        event.key === "Home"
          ? enabled[0]
          : event.key === "End"
            ? enabled.at(-1)!
            : enabled[
                (index + (event.key === "ArrowDown" ? 1 : -1) + enabled.length) % enabled.length
              ];
      setActive(next);
      setOpen(true);
      return;
    }
    if (event.key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey) {
      const now = Date.now();
      const text = (now - search.current.at < 700 ? search.current.text : "") + event.key;
      search.current = { text, at: now };
      const match = options.findIndex(
        (option) =>
          !option.disabled && option.label.toLocaleLowerCase().startsWith(text.toLocaleLowerCase()),
      );
      if (match >= 0) {
        event.preventDefault();
        setActive(match);
        setOpen(true);
      }
    }
  }
  return (
    <div className="down-select">
      <button
        ref={trigger}
        type="button"
        role="combobox"
        aria-label={label}
        aria-expanded={open}
        aria-controls={id}
        aria-haspopup="listbox"
        aria-activedescendant={open ? `${id}-${active}` : undefined}
        className="down-select-trigger"
        onClick={() => (open ? setOpen(false) : show())}
        onKeyDown={keyDown}
        onBlur={() => setOpen(false)}
      >
        <span>{options[selected]?.label ?? "—"}</span>
        <Icon name="down" size={16} />
      </button>
      <div
        ref={menu}
        id={id}
        popover="manual"
        role="listbox"
        aria-label={label}
        className="down-select-menu"
      >
        {options.map((option, index) => (
          <div
            key={option.value}
            id={`${id}-${index}`}
            data-index={index}
            role="option"
            aria-selected={value === option.value}
            aria-disabled={option.disabled || undefined}
            className={active === index ? "active" : undefined}
            onPointerDown={(event) => event.preventDefault()}
            onPointerMove={() => !option.disabled && setActive(index)}
            onClick={(event) => {
              event.preventDefault();
              if (!option.disabled) choose(index);
            }}
          >
            <span>{option.label}</span>
            {value === option.value && <Icon name="check" size={14} />}
          </div>
        ))}
      </div>
    </div>
  );
}
