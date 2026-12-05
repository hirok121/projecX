// Images uploaded to DeepMed are saved as paths on the API ("/files/..."). Older records hold
// full web addresses, and previews are data: or blob: addresses; those are used as they are.

export const fileUrl = (value, base) =>
  value && value.startsWith("/files/") ? `${base.replace(/\/+$/, "")}${value}` : value;

export const isExternal = (value) => /^https?:\/\//i.test(value || "");
