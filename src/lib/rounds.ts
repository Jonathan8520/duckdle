// Une manche, quel que soit le jeu.
import type { ArtistRound, OddRound, Row, TitleRound } from "./minis";

export type Round = { kind: "odd"; data: OddRound } | { kind: "title"; data: TitleRound } | { kind: "artist"; data: ArtistRound } | { kind: "line"; card: Row };

// Planches à regarder pour répondre.
export const pagesOf = (round: Round): Row[] => (round.kind === "odd" ? round.data.items : [round.kind === "line" ? round.card : round.data.item]);

// Rang de la bonne réponse. Dans la frise, il dépend des planches déjà posées (voir rightSlots).
export const answerOf = (round: Exclude<Round, { kind: "line" }>): number => (round.kind === "odd" ? round.data.odd : round.data.answer);
