// Petits réglages retenus sur l'appareil.
const MODE_KEY = "duckdle:mode";

export function savedMode(): string {
  try {
    return localStorage.getItem(MODE_KEY) || "debutant";
  } catch {
    return "debutant";
  }
}

export function saveMode(id: string): void {
  try {
    localStorage.setItem(MODE_KEY, id);
  } catch {
    /* choix non retenu */
  }
}
