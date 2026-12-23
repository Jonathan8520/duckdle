import type { Component } from "svelte";
import House from "@lucide/svelte/icons/house";
import CalendarDays from "@lucide/svelte/icons/calendar-days";
import Brush from "@lucide/svelte/icons/brush";
import ChartColumn from "@lucide/svelte/icons/chart-no-axes-column";
import CircleUser from "@lucide/svelte/icons/circle-user-round";
import { href, toTop, type Route, type RouteName } from "../lib/router.svelte";
import { recall } from "../lib/ui.svelte";

export interface Tab {
  id: string;
  href: string;
  label: string;
  icon: Component<any>;
  routes: RouteName[];
}

// Les cinq onglets de l'appli (libellés : clés tab.<id>).
export const TABS: Tab[] = [
  { id: "home", href: "#/", label: "tab.home", icon: House, routes: ["home", "play", "practice", "review", "end", "challenge", "odd", "line", "title"] },
  { id: "daily", href: "#/defis", label: "tab.daily", icon: CalendarDays, routes: ["archive", "daily", "edition"] },
  { id: "atelier", href: "#/atelier", label: "tab.atelier", icon: Brush, routes: ["atelier"] },
  { id: "stats", href: "#/stats", label: "tab.stats", icon: ChartColumn, routes: ["stats"] },
  { id: "profile", href: "#/profil", label: "tab.profile", icon: CircleUser, routes: ["profile", "help"] },
];

// Onglet d'un écran. Les jeux du jour se lancent de l'accueil, ceux d'une édition passée
// de la liste des éditions ; la fin de partie reste sous l'onglet de la partie qu'elle termine.
export function activeTab(route: Pick<Route, "name" | "arg" | "from">): string {
  const shown = route.name === "end" && route.from ? route.from : route;
  if (shown.name === "daily" || shown.name === "odd" || shown.name === "line" || shown.name === "title") return /^\d/.test(shown.arg) ? "daily" : "home";
  return TABS.find((tab) => tab.routes.includes(shown.name))?.id ?? "home";
}

// Adresse d'un onglet : l'atelier rouvre le mode qu'on y regardait.
export function tabHref(tab: Tab): string {
  return tab.id === "atelier" && recall.atelier ? href("atelier", recall.atelier) : tab.href;
}

// Toucher l'onglet de l'écran affiché ramène en haut de la page, comme dans une appli. Depuis
// une page qui en dépend (Comment jouer sous Profil…), le lien mène à l'onglet lui-même.
export function onTabClick(event: MouseEvent, tab: Tab, route: Route): void {
  if (event.metaKey || event.ctrlKey || event.shiftKey || event.button !== 0) return;
  if (route.name === tab.routes[0] && activeTab(route) === tab.id) {
    event.preventDefault();
    toTop();
  }
}
