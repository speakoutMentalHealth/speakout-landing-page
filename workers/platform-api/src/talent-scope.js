import {talentError} from "./talent-scoring.js";

// New programme policy. Historical category identifiers must not be inferred
// from their names; migration requires reviewed educational-level mappings.
export const COMPETITION_SCOPES = Object.freeze({
  foundation: "school",
  junior: "national",
  senior: "national",
  adult: "independent"
});

export function validateCompetitionScope(pathway, scope) {
  if (!Object.hasOwn(COMPETITION_SCOPES, pathway) ||
      COMPETITION_SCOPES[pathway] !== scope) {
    talentError(403, "This competition pathway is not eligible for the requested scope.");
  }
  return true;
}

export function validateNationalAdvancement(pathway) {
  return validateCompetitionScope(pathway, "national");
}

export function validateFoundationSchool(candidateSchool, competitionSchool) {
  if (typeof candidateSchool !== "string" || !candidateSchool.trim() ||
      candidateSchool !== competitionSchool) {
    talentError(403, "Foundation participation is restricted to the candidate's own school.");
  }
  return true;
}
