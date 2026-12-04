// Pure helpers for the assistant chat. No React, so they are easy to test.

import { parseApiDate } from "./resultFormat.js";

export const ACCEPTED_FILES = ["image/jpeg", "image/png", "image/webp", "application/pdf"];
export const MAX_FILE_BYTES = 10 * 1024 * 1024;

/** Why a file can't be attached, or "" if it can. */
export function fileProblem(file) {
  if (!ACCEPTED_FILES.includes(file.type)) return "attach a JPG, PNG, WebP or PDF file";
  if (!file.size) return "the file is empty";
  if (file.size > MAX_FILE_BYTES) return "the file is larger than 10 MB";
  return "";
}

export function formatBytes(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/** Chats (already newest first) under "Today", "Yesterday" and "Earlier". */
export function groupChatsByDay(chats, now = new Date()) {
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const startOfYesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
  const groups = { Today: [], Yesterday: [], Earlier: [] };
  for (const chat of chats) {
    const date = parseApiDate(chat.last_message_at || chat.updated_at) || now;
    const title = date >= startOfToday ? "Today" : date >= startOfYesterday ? "Yesterday" : "Earlier";
    groups[title].push(chat);
  }
  return Object.entries(groups)
    .filter(([, list]) => list.length > 0)
    .map(([title, list]) => ({ title, chats: list }));
}
