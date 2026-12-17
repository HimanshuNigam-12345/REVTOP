const STOP_WORDS = new Set([
  "the", "and", "for", "are", "but", "not", "you", "all", "any", "can", "had",
  "her", "was", "one", "our", "out", "has", "his", "how", "its", "may", "new",
  "now", "old", "see", "two", "way", "who", "did", "get", "let", "put", "say",
  "she", "too", "use", "with", "that", "this", "from", "have", "were", "into",
  "used", "such", "than", "then", "them", "they", "will", "when", "what", "which",
  "does", "also", "been", "being", "their", "there", "these", "those", "where"
]);

const NEGATION_WORDS = new Set([
  "not", "never", "no", "none", "neither", "nor", "cannot", "cant", "dont",
  "doesnt", "didnt", "isnt", "arent", "wasnt", "werent", "wont", "wouldnt",
  "shouldnt", "couldnt", "without", "lack", "lacks", "false", "incorrect"
]);

export function normalizeAnswerText(value) {
  return String(value ?? "")
    .toLowerCase()
    .replace(/['’]/g, "")
    .replace(/[^\w\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Lightweight Porter-inspired suffix stemmer so tense/plural forms
 * ("processes" vs "processing", "databases" vs "database") align cleanly.
 */
export function stemWord(word) {
  let w = String(word || "").toLowerCase();
  if (w.length <= 3) return w;
  if (w.endsWith("ies") && w.length > 4) w = `${w.slice(0, -3)}y`;
  else if (w.endsWith("ing") && w.length > 5) w = w.slice(0, -3);
  else if (w.endsWith("ed") && w.length > 4) w = w.slice(0, -2);
  else if (w.endsWith("es") && w.length > 4) w = w.slice(0, -2);
  else if (w.endsWith("s") && !w.endsWith("ss") && w.length > 3) w = w.slice(0, -1);
  else if (w.endsWith("ly") && w.length > 4) w = w.slice(0, -2);
  else if (w.endsWith("tion") && w.length > 6) w = `${w.slice(0, -4)}t`;
  return w;
}

export function levenshteinDistance(a, b) {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;

  const prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  const curr = new Array(b.length + 1);

  for (let i = 1; i <= a.length; i += 1) {
    curr[0] = i;
    for (let j = 1; j <= b.length; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      curr[j] = Math.min(
        prev[j] + 1,
        curr[j - 1] + 1,
        prev[j - 1] + cost
      );
    }
    for (let j = 0; j <= b.length; j += 1) prev[j] = curr[j];
  }
  return prev[b.length];
}

function tokensFuzzyMatch(a, b) {
  if (a === b) return true;
  if (stemWord(a) === stemWord(b)) return true;
  if (a.length >= 5 && b.length >= 5 && levenshteinDistance(a, b) <= 1) return true;
  if (a.length >= 8 && b.length >= 8 && levenshteinDistance(a, b) <= 2) return true;
  return false;
}

export function extractKeywords(text) {
  const words = normalizeAnswerText(text)
    .split(" ")
    .filter((w) => w.length >= 3 && !STOP_WORDS.has(w) && !NEGATION_WORDS.has(w));
  const seenStems = new Set();
  const unique = [];
  for (const w of words) {
    const stem = stemWord(w);
    if (!seenStems.has(stem)) {
      seenStems.add(stem);
      unique.push(w);
    }
  }
  if (unique.length > 0) return unique;
  return [...new Set(normalizeAnswerText(text).split(" ").filter(Boolean))];
}

function countNegations(text) {
  return normalizeAnswerText(text)
    .split(" ")
    .filter((w) => NEGATION_WORDS.has(w)).length;
}

/**
 * Return clickable choices for a fill-in-the-blank question, ensuring
 * the correct answer is always included and deterministically positioned.
 */
export function getFillBlankOptions(question) {
  const answer = String(question?.answer || "").trim();
  const rawOptions = Array.isArray(question?.options) ? question.options : [];
  const cleaned = [...new Set(rawOptions.map((o) => String(o).trim()).filter(Boolean))];
  if (answer && !cleaned.some((o) => o.toLowerCase() === answer.toLowerCase())) {
    cleaned.unshift(answer);
  }
  if (cleaned.length > 1) return cleaned;
  return answer ? [answer] : [];
}

/**
 * Deterministically shuffle right-hand matching options so pairs are not
 * trivially aligned 1-to-1 on render.
 */
export function getShuffledMatchOptions(pairs = []) {
  if (!Array.isArray(pairs) || pairs.length === 0) return [];
  const options = pairs.map((p) => p.match);
  if (options.length < 2) return options;

  const rotated = [...options.slice(1), options[0]];
  if (rotated.length >= 3) {
    const tmp = rotated[1];
    rotated[1] = rotated[2];
    rotated[2] = tmp;
  }
  return rotated;
}

export function gradeOpenAnswerLocally(question, userAnswer) {
  const trimmed = String(userAnswer ?? "").trim();
  if (!trimmed) {
    return {
      earned: 0,
      max: 1,
      isCorrect: false,
      status: "wrong",
      matchedConcepts: [],
      missingConcepts: extractKeywords(question.sampleAnswer || "").slice(0, 4),
      feedback: "No answer written. Review the sample answer below."
    };
  }

  const refText = question.sampleAnswer || "";
  const refKeywords = extractKeywords(refText);
  const userTokens = normalizeAnswerText(trimmed)
    .split(" ")
    .filter((w) => w.length >= 2 && !STOP_WORDS.has(w));

  const matchedConcepts = [];
  const missingConcepts = [];

  for (const refKw of refKeywords) {
    const hit = userTokens.some((uTok) => tokensFuzzyMatch(uTok, refKw));
    if (hit) matchedConcepts.push(refKw);
    else missingConcepts.push(refKw);
  }

  // Check negation polarity mismatch (EdTech ASAG contradiction guard)
  const refNegations = countNegations(refText);
  const userNegations = countNegations(trimmed);
  const polarityMismatch = (refNegations % 2) !== (userNegations % 2);

  // Check minimum substance for long answers (avoid rewarding 1-word buzzword drops)
  const minWordsExpected = question.type === "long_answer" ? 8 : 3;
  const isTooBrief = userTokens.length < minWordsExpected;

  const coverage =
    refKeywords.length > 0 ? matchedConcepts.length / refKeywords.length : 1;

  let earned = 0;
  let status = "wrong";

  if (polarityMismatch && matchedConcepts.length > 0) {
    earned = 0;
    status = "wrong";
    return {
      earned,
      max: 1,
      isCorrect: false,
      status,
      matchedConcepts,
      missingConcepts,
      feedback:
        "Possible contradiction detected (negation mismatch vs reference answer). Check whether your statement reverses the intended claim."
    };
  }

  if (coverage >= 0.45 && !isTooBrief) {
    earned = 1;
    status = "correct";
  } else if (coverage >= 0.25 || matchedConcepts.length >= 2) {
    earned = 0.5;
    status = "partial";
  } else if (matchedConcepts.length === 1 && !isTooBrief) {
    earned = 0.5;
    status = "partial";
  }

  const missingPreview = missingConcepts.slice(0, 3).join(", ");
  let feedback =
    refKeywords.length > 0
      ? `Covered ${matchedConcepts.length} / ${refKeywords.length} key concepts (${earned} / 1 pt).`
      : "Answer recorded.";

  if (isTooBrief && earned < 1) {
    feedback += ` Add a fuller explanation (aim for at least ${minWordsExpected} key words).`;
  }
  if (missingPreview && earned < 1) {
    feedback += ` Missing concepts: ${missingPreview}.`;
  }

  return {
    earned,
    max: 1,
    isCorrect: earned >= 0.5,
    status,
    matchedConcepts,
    missingConcepts,
    feedback
  };
}

export function gradeQuestion(question, userAnswer, aiEvaluation = null) {
  if (!question) {
    return { earned: 0, max: 1, isCorrect: false, status: "wrong", feedback: "" };
  }

  if (question.type === "mcq") {
    const answered = userAnswer !== undefined && userAnswer !== null;
    const isCorrect = answered && userAnswer === question.correctIndex;
    return {
      earned: isCorrect ? 1 : 0,
      max: 1,
      isCorrect,
      status: isCorrect ? "correct" : "wrong",
      feedback: isCorrect
        ? "Correct choice!"
        : `Correct option: ${String.fromCharCode(65 + (question.correctIndex ?? 0))}`
    };
  }

  if (question.type === "true_false") {
    const answered = typeof userAnswer === "boolean";
    const isCorrect = answered && userAnswer === question.answer;
    return {
      earned: isCorrect ? 1 : 0,
      max: 1,
      isCorrect,
      status: isCorrect ? "correct" : "wrong",
      feedback: isCorrect
        ? "Correct!"
        : `Correct answer: ${question.answer ? "True" : "False"}`
    };
  }

  if (question.type === "fill_in_the_blank") {
    const expected = normalizeAnswerText(question.answer);
    const actual = normalizeAnswerText(userAnswer);
    const isCorrect = Boolean(actual) && actual === expected;
    return {
      earned: isCorrect ? 1 : 0,
      max: 1,
      isCorrect,
      status: isCorrect ? "correct" : "wrong",
      feedback: isCorrect
        ? "Correct!"
        : `Expected answer: ${question.answer}`
    };
  }

  if (question.type === "matching") {
    const pairs = Array.isArray(question.pairs) ? question.pairs : [];
    if (pairs.length === 0) {
      return { earned: 0, max: 1, isCorrect: false, status: "wrong", feedback: "" };
    }
    const pairResults = pairs.map(
      (pair, pIdx) => (userAnswer?.[pIdx] || "") === pair.match
    );
    const matchedCount = pairResults.filter(Boolean).length;
    const ratio = matchedCount / pairs.length;
    const earned = Number(ratio.toFixed(2));
    const isCorrect = matchedCount === pairs.length;
    return {
      earned,
      max: 1,
      isCorrect,
      status: isCorrect ? "correct" : matchedCount > 0 ? "partial" : "wrong",
      pairResults,
      feedback: `Matched ${matchedCount} / ${pairs.length} pairs`
    };
  }

  if (question.type === "short_answer" || question.type === "long_answer") {
    if (aiEvaluation) {
      return {
        earned: aiEvaluation.earned,
        max: 1,
        isCorrect: aiEvaluation.earned >= 0.5,
        status: aiEvaluation.status,
        matchedConcepts: aiEvaluation.matchedConcepts || [],
        missingConcepts: aiEvaluation.missingConcepts || [],
        feedback: aiEvaluation.feedback,
        gradedByAi: true
      };
    }
    return gradeOpenAnswerLocally(question, userAnswer);
  }

  return { earned: 0, max: 1, isCorrect: false, status: "wrong", feedback: "" };
}

export function formatScoreValue(val) {
  return Number.isInteger(val) ? String(val) : String(Number(val.toFixed(2)));
}
