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

export function validateFoundationCategories(categories) {
  const definition = categories?.foundation;
  const primary = /^(?:primary|basic|pry)\s*[1-6]$/i;
  if (Object.keys(categories ?? {}).length !== 1 || !definition?.classes?.length ||
      !definition.classes.every(level => primary.test(level)) ||
      definition.ageBands.length !== 1 || definition.ageBands[0] !== "child") {
    talentError(400,"Foundation requires primary roster classes and the child age band.");
  }
}

/** Explicit v2 stage policy. Unknown roster labels fail closed pending review. */
export function validateNationalCategories(categories) {
  const entries = Object.entries(categories || {});
  if (!entries.length) talentError(400,"National categories are required.");
  const secondary = /^(?:jss|sss|ss|js)\s*[1-3]$/i;
  const tertiary = /^(?:(?:nd|hnd|nce)\s*[1-3]|(?:[1-6]00)\s*(?:level)?|level\s*[1-6]00)$/i;
  for (const [category, definition] of entries) {
    validateNationalAdvancement(category);
    const pattern = category === "junior" ? secondary : tertiary;
    if (!Array.isArray(definition?.classes) || !definition.classes.length ||
        !definition.classes.every(level => typeof level === "string" && pattern.test(level.trim()))) {
      talentError(400,"National roster classes must match their approved educational pathway.");
    }
  }
  return true;
}
