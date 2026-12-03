import type { Component } from "svelte";
import House from "@lucide/svelte/icons/house";
import CalendarDays from "@lucide/svelte/icons/calendar-days";
import Brush from "@lucide/svelte/icons/brush";
import ChartColumn from "@lucide/svelte/icons/chart-no-axes-column";
import CircleUser from "@lucide/svelte/icons/circle-user-round";
import type { RouteName } from "../lib/router.svelte";

export interface Tab {
  id: string;
  href: string;
  label: string;
  icon: Component<any>;
  routes: RouteName[];
}

// Les cinq onglets de l'appli (libellés : clés tab.<id>).
export const TABS: Tab[] = [
  { id: "home", href: "#/", label: "tab.home", icon: House, routes: ["home", "play", "practice", "review", "end"] },
  { id: "daily", href: "#/defis", label: "tab.daily", icon: CalendarDays, routes: ["archive", "daily", "challenge"] },
  { id: "atelier", href: "#/atelier", label: "tab.atelier", icon: Brush, routes: ["atelier"] },
  { id: "stats", href: "#/stats", label: "tab.stats", icon: ChartColumn, routes: ["stats"] },
  { id: "profile", href: "#/profil", label: "tab.profile", icon: CircleUser, routes: ["profile", "help"] },
];

export function activeTab(route: RouteName): string {
  return TABS.find((tab) => tab.routes.includes(route))?.id ?? "home";
}
