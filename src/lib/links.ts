// Liens vers InducksButBetter, le site frère : la même base que le jeu, à feuilleter. Chaque
// histoire vue ici a sa fiche là-bas (résumé, parutions par pays, couvertures).
export const IBB = "https://inducksbutbetter-demo.pages.dev";
const path = (code: string) => encodeURIComponent(code).replace(/%20/g, "+");
export const ibbStory = (code: string): string => `${IBB}/stories/${path(code)}`;
export const ibbArtist = (code: string): string => `${IBB}/creators/${path(code)}`;
