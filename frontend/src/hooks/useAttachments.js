import { useCallback, useState } from "react";
import { fileProblem } from "../utils/chat";

/** Files waiting to be sent, whether picked from the dialog or dropped on the chat. */
export function useAttachments() {
  const [items, setItems] = useState([]);
  const [error, setError] = useState("");

  const add = useCallback((fileList) => {
    const problems = [];
    const accepted = [];
    for (const file of Array.from(fileList || [])) {
      const problem = fileProblem(file);
      if (problem) problems.push(`${file.name}: ${problem}`);
      else {
        accepted.push({
          id: `${file.name}-${file.size}-${Math.random().toString(36).slice(2)}`,
          file,
          preview: file.type.startsWith("image/") ? URL.createObjectURL(file) : undefined,
        });
      }
    }
    setError(problems.join(" | "));
    if (accepted.length) setItems((prev) => [...prev, ...accepted]);
  }, []);

  const remove = useCallback((id) => setItems((prev) => prev.filter((item) => item.id !== id)), []);
  const clear = useCallback(() => {
    setItems([]);
    setError("");
  }, []);
  const clearError = useCallback(() => setError(""), []);

  return { items, error, add, remove, clear, clearError };
}
