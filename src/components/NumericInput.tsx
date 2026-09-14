"use client";

import {
  forwardRef,
  useCallback,
  type ChangeEvent,
  type ClipboardEvent,
  type InputHTMLAttributes,
  type KeyboardEvent,
} from "react";

type Props = Omit<InputHTMLAttributes<HTMLInputElement>, "type" | "inputMode"> & {
  /** Permite punto o coma decimal (por defecto solo enteros). */
  decimal?: boolean;
};

function sanitizeInteger(value: string) {
  return value.replace(/\D+/g, "");
}

function sanitizeDecimal(value: string) {
  const normalized = value.replace(/,/g, ".");
  let out = "";
  let seenDot = false;
  for (const ch of normalized) {
    if (ch >= "0" && ch <= "9") {
      out += ch;
      continue;
    }
    if (ch === "." && !seenDot) {
      out += ".";
      seenDot = true;
    }
  }
  return out;
}

/** Campo numérico: solo dígitos (y opcionalmente un decimal). */
export const NumericInput = forwardRef<HTMLInputElement, Props>(function NumericInput(
  { decimal = false, className = "input", onChange, onKeyDown, onPaste, value, ...props },
  ref,
) {
  const sanitize = decimal ? sanitizeDecimal : sanitizeInteger;

  const handleChange = useCallback(
    (e: ChangeEvent<HTMLInputElement>) => {
      const cleaned = sanitize(e.target.value);
      if (cleaned === e.target.value) {
        onChange?.(e);
        return;
      }
      const next = {
        ...e,
        target: { ...e.target, value: cleaned },
        currentTarget: { ...e.currentTarget, value: cleaned },
      } as ChangeEvent<HTMLInputElement>;
      onChange?.(next);
    },
    [onChange, sanitize],
  );

  const handleKeyDown = useCallback(
    (e: KeyboardEvent<HTMLInputElement>) => {
      onKeyDown?.(e);
      if (e.defaultPrevented) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const allowedKeys = [
        "Backspace",
        "Delete",
        "Tab",
        "Escape",
        "Enter",
        "ArrowLeft",
        "ArrowRight",
        "ArrowUp",
        "ArrowDown",
        "Home",
        "End",
      ];
      if (allowedKeys.includes(e.key)) return;
      if (e.key >= "0" && e.key <= "9") return;
      if (decimal && (e.key === "." || e.key === ",") && !String(value ?? "").includes(".") && !String(value ?? "").includes(",")) {
        return;
      }
      e.preventDefault();
    },
    [decimal, onKeyDown, value],
  );

  const handlePaste = useCallback(
    (e: ClipboardEvent<HTMLInputElement>) => {
      onPaste?.(e);
      if (e.defaultPrevented) return;
      e.preventDefault();
      const text = e.clipboardData.getData("text");
      const cleaned = sanitize(text);
      const input = e.currentTarget;
      const start = input.selectionStart ?? input.value.length;
      const end = input.selectionEnd ?? input.value.length;
      const nextValue = sanitize(
        `${input.value.slice(0, start)}${cleaned}${input.value.slice(end)}`,
      );
      const nativeInputValueSetter = Object.getOwnPropertyDescriptor(
        HTMLInputElement.prototype,
        "value",
      )?.set;
      nativeInputValueSetter?.call(input, nextValue);
      input.dispatchEvent(new Event("input", { bubbles: true }));
      onChange?.({
        ...e,
        target: input,
        currentTarget: input,
      } as unknown as ChangeEvent<HTMLInputElement>);
    },
    [onChange, onPaste, sanitize],
  );

  return (
    <input
      ref={ref}
      type="text"
      inputMode={decimal ? "decimal" : "numeric"}
      pattern={decimal ? undefined : "[0-9]*"}
      enterKeyHint="done"
      autoComplete="off"
      className={className}
      {...props}
      value={value}
      onChange={handleChange}
      onKeyDown={handleKeyDown}
      onPaste={handlePaste}
    />
  );
});
