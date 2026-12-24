import type { Component } from "svelte";
import House from "@lucide/svelte/icons/house";
import CalendarDays from "@lucide/svelte/icons/calendar-days";
import Brush from "@lucide/svelte/icons/brush";
import CircleUser from "@lucide/svelte/icons/circle-user-round";
import { toTop, type Route, type RouteName } from "../lib/router.svelte";

export interface Tab {
  id: string;
  href: string;
  label: string;
  icon: Component<any>;
  routes: RouteName[];
}

// Les quatre onglets de l'appli (libellés : clés tab.<id>).
export const TABS: Tab[] = [
  { id: "home", href: "#/", label: "tab.home", icon: House, routes: ["home", "odd", "line", "title", "artist"] },
  { id: "archive", href: "#/editions", label: "tab.archive", icon: CalendarDays, routes: ["archive", "edition"] },
  { id: "atelier", href: "#/atelier", label: "tab.atelier", icon: Brush, routes: ["atelier"] },
  { id: "me", href: "#/moi", label: "tab.me", icon: CircleUser, routes: ["me", "help"] },
];

// Onglet d'un écran. Les jeux du jour se lancent de l'accueil, ceux d'une édition passée de la
// liste des éditions.
export function activeTab({ name, arg }: Pick<Route, "name" | "arg">): string {
  const tab = TABS.find((tab) => tab.routes.includes(name))?.id ?? "home";
  return tab === "home" && /^\d/.test(arg) ? "archive" : tab;
}

// Toucher l'onglet de l'écran affiché ramène en haut de la page, comme dans une appli. Depuis
// une page qui en dépend (Comment jouer sous Moi…), le lien mène à l'onglet lui-même.
export function onTabClick(event: MouseEvent, tab: Tab, route: Route): void {
  if (event.metaKey || event.ctrlKey || event.shiftKey || event.button !== 0) return;
  if (route.name === tab.routes[0] && activeTab(route) === tab.id) {
    event.preventDefault();
    toTop();
  }
}
