"use client";

import { cn } from "@/lib/utils";
import { useId, useRef, useState } from "react";

export interface FloatInputProps {
  className?: string;
  defaultValue?: string;
  disabled?: boolean;
  icon?: React.ReactNode;
  inputClassName?: string;
  label: string;
  labelClassName?: string;
  onChange?: (value: string) => void;
  placeholder?: string;
  value?: string;
}

export default function FloatInput({
  value,
  defaultValue = "",
  onChange,
  label,
  placeholder = "",
  disabled = false,
  className = "",
  inputClassName = "",
  labelClassName = "",
  icon,
}: FloatInputProps) {
  const [internalValue, setInternalValue] = useState(defaultValue);
  const isControlled = value !== undefined;
  const val = isControlled ? value : internalValue;
  const inputRef = useRef<HTMLInputElement>(null);
  const [isFocused, setIsFocused] = useState(false);
  const isFloating = !!val || isFocused;
  const reactId = useId();
  const inputId = `float-input-${reactId.replace(/:/g, "")}`;

  return (
    <div className={cn("relative flex items-center", className)}>
      {icon ? (
        <span
          aria-hidden="true"
          className="absolute top-1/2 left-3 -translate-y-1/2"
        >
          {icon}
        </span>
      ) : null}
      <input
        aria-label={label}
        className={cn(
          "peer w-full rounded-sm border bg-background px-3 py-2 text-base outline-none transition focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 md:text-sm",
          icon ? "pl-10" : "",
          inputClassName
        )}
        disabled={disabled}
        id={inputId}
        onBlur={() => setIsFocused(false)}
        onChange={(e) => {
          if (!isControlled) {
            setInternalValue(e.target.value);
          }
          onChange?.(e.target.value);
        }}
        onFocus={() => setIsFocused(true)}
        placeholder={isFloating ? placeholder : ""}
        ref={inputRef}
        type="text"
        value={val}
      />
      <label
        className={cn(
          "pointer-events-none absolute top-1/2 origin-left -translate-y-1/2 rounded-sm border bg-background px-1 transition-[transform,color,border-color] duration-200 ease-out motion-reduce:transition-none",
          isFloating ? "border-primary text-primary" : "border-transparent text-muted-foreground",
          icon ? "left-9" : "left-3",
          labelClassName
        )}
        htmlFor={inputId}
        style={{
          zIndex: 2,
          transform: isFloating ? "translateY(-24px) scale(0.85)" : "translateY(0) scale(1)",
        }}
      >
        {label}
      </label>
    </div>
  );
}
