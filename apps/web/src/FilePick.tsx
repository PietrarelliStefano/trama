import { useState, type ReactNode } from "react";
import { it } from "./it";

/**
 * File chooser drawn as a button: the browser's own control speaks the browser's language
 * ("Choose File / No file chosen") and ignores the theme. The input stays in the label, visually
 * hidden but focusable, so the keyboard and `getByLabel` still reach it.
 */
export function FilePick({
  label,
  accept,
  onFile,
  showName = false,
  className = "ghost",
  disabled,
}: {
  label: ReactNode;
  accept: string;
  onFile: (file: File) => void | Promise<void>;
  /** Show the chosen file's name beside the button (when the choice is used later, e.g. by «Crea»). */
  showName?: boolean;
  className?: string;
  disabled?: boolean;
}) {
  const [name, setName] = useState("");
  return (
    <span className="file-pick">
      <label className={`button ${className}`} aria-disabled={disabled || undefined}>
        {label}
        <input
          type="file"
          accept={accept}
          disabled={disabled}
          onChange={async (e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            if (!file) return;
            setName(file.name);
            await onFile(file);
          }}
        />
      </label>
      {showName && <span className="muted file-name">{name || it.noFileChosen}</span>}
    </span>
  );
}
