import { API_CONFIG } from "../config/constants";
import { fileUrl } from "./files";

/** The address to put in an <img> for a blog or example image. */
export const imageUrl = (value) => fileUrl(value, API_CONFIG.BASE_URL);
