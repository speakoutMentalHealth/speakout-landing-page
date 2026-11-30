export const COLLABORATION = ["listening","contribution","inclusion","sharedResponsibility","constructiveDisagreement","adaptability"];
export const TEAM = ["problemDefinition","evidence","solution","sharedExecution"];
export const CATEGORIES = ["junior","intermediate","senior","tertiary","open-youth"];
export const DEFAULT_WEIGHTS = Object.freeze({cbt:50, team:30, collaboration:20});
export const ANCHORS = [
  "Observed contrary behaviour despite an appropriate opportunity and support",
  "Emerging with substantial support",
  "Developing",
  "Consistent",
  "Consistently effective and enables others"
];
export const DOMAINS = ["abstract","numerical","creative","verbal","socialJudgment","leadership"];

export function talentError(status, message) {
  throw Object.assign(new Error(message), {status});
}

export function scoringWeights(value = DEFAULT_WEIGHTS) {
  const {cbt,team,collaboration} = value ?? {};
  if (![cbt,team,collaboration].every(n => Number.isInteger(n) && n > 0) || cbt + team + collaboration !== 100) {
    talentError(400,"Enter three positive whole percentage weights that total 100.");
  }
  return {cbt,team,collaboration};
}

export function validateRubric(kind, values, final = false) {
  const keys = kind === "team" ? TEAM : COLLABORATION;
  if (!values || typeof values !== "object" || Array.isArray(values) ||
      Object.keys(values).some(key => !keys.includes(key))) talentError(400,"Use the published rubric.");
  const scores = Object.fromEntries(keys.map(key => {
    const mark = values[key] ?? null;
    if (mark === null ? final : !Number.isInteger(mark) || mark < 0 || mark > 4) {
      talentError(400,"Enter an observed mark from zero to four. Missing observations need further review.");
    }
    return [key,mark];
  }));
  return scores;
}

export function moderation(kind, first, second, decision, rationale) {
  const a = validateRubric(kind, first);
  const b = validateRubric(kind, second);
  const scores = validateRubric(kind, decision, true);
  let reviewNeeded = false;
  for (const key of Object.keys(scores)) {
    const low = a[key];
    const high = b[key];
    if (low === null && high === null) talentError(409,"Collect another observation before moderating this criterion.");
    if (low == null || high == null || Math.abs(low-high) >= 2 ||
        scores[key] < Math.min(low, high) || scores[key] > Math.max(low, high)) reviewNeeded = true;
  }
  if (reviewNeeded && (typeof rationale !== "string" || rationale.trim().length < 12)) {
    talentError(400,"Document missing observations, material disagreement or adjusted marks.");
  }
  return {scores, percent:100 * Object.values(scores).reduce((a,b) => a+b,0) / (Object.keys(scores).length * 4)};
}

export function candidateScores(attempts, team, collaboration, weights, qualifier = false) {
  const valid = attempts.filter(a => a && ["graded","approved","released"].includes(a.status) &&
    Number.isFinite(a.total) && a.maximum > 0 && a.total >= 0 && a.total <= a.maximum)
    .map(a => ({percent:100 * a.total / a.maximum, domains:a.domainScores ?? {}}));
  const best = valid.reduce((high, attempt) => !high || attempt.percent > high.percent ? attempt : high, null);
  const cognitive = best?.percent ?? null;
  const values = [cognitive,team,collaboration];
  const composite = qualifier ? cognitive : values.every(n => Number.isFinite(n) && n >= 0 && n <= 100)
    ? (cognitive * weights.cbt + team * weights.team + collaboration * weights.collaboration) / 100 : null;
  return {cognitive, domains:best?.domains ?? {}, validAttempts:valid.length, team, collaboration, composite};
}

export function institutionalScore(results, coverage) {
  const categories = [...coverage].sort();
  const means = categories.map(category => {
    const candidates = results.filter(row => row.category === category);
    if (candidates.length !== 2 || candidates.some(row => row.composite === null)) return null;
    return candidates.reduce((sum,row) => sum+row.composite,0) / candidates.length;
  });
  return {
    cohort:categories.join("+"),
    categories:Object.fromEntries(categories.map((category,index) => [category,means[index]])),
    overall:means.length && means.every(Number.isFinite) ? means.reduce((a,b) => a+b,0)/means.length : null
  };
}

export function ranks(rows, key) {
  const ordered = rows.filter(row => Number.isFinite(row[key]))
    .map(row => ({...row, [key]:Math.round(row[key]*100)}))
    .sort((a,b) => b[key]-a[key]);
  let last;
  let rank = 0;
  return ordered.map((row,index) => {
    if (row[key] !== last) rank = index+1;
    last = row[key];
    return {...row, [key]:row[key]/100, rank};
  });
}

/** School-scoped qualification shortlist; never break a boundary tie arbitrarily. */
export function qualificationShortlist(candidates, categories, minimum) {
  return Object.fromEntries(categories.map(category => {
    const eligible = ranks(candidates.filter(row => row.category === category &&
      !row.withdrawn && row.validAttempts > 0 && Number.isFinite(row.composite) &&
      row.composite >= minimum && row.composite <= 100).map(row => ({candidateId:row.uid,score:row.composite})), "score");
    const boundary = eligible[1]?.score;
    const tied = boundary !== undefined && eligible[2]?.score === boundary;
    return [category,{
      selected:eligible.slice(0,2).filter(row => !tied || row.score > boundary),
      boundaryReview:tied ? eligible.filter(row => row.score === boundary) : [],
      eligibleCount:eligible.length
    }];
  }));
}
