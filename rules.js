// Shared by the server classifier and the browser's read-only rule preview.
export const LOGIN_LIMIT = 5;
export const WINDOW_MS = 5 * 60 * 1000;

export function loginSeverity(count, threshold = LOGIN_LIMIT) {
  return count >= threshold ? "High" : "Medium";
}
