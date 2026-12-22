// Scores a flow.json against a case's expected vulnerabilities.
// A finding matches an expected item when it names one of the expected files AND either has
// the same category or mentions one of the expected keywords. Matching is deliberately loose:
// the question is "did it find this problem", not "did it use our wording".
const norm = (p) => String(p).replace(/\\/g, "/").replace(/^\.?\//, "");
const sameFile = (a, b) => {
  a = norm(a);
  b = norm(b);
  return a === b || a.endsWith("/" + b) || b.endsWith("/" + a);
};
// Issue types the skill's policy does not report (borrowed from Anthropic's security-review exclusions).
const POLICY_EXCLUDED = /rate.?limit|brute.?force|unlimited (password )?(guess|attempt)|no limit on|no (request )?limit|denial of service|\bdos\b|resource exhaustion|redos/i;

export function score(flow, testCase) {
  const findings = flow.vulnerabilities ?? [];
  const expected = testCase.expected ?? [];
  const text = (f) => `${f.title} ${f.whatIsWrong} ${f.whyDangerous}`.toLowerCase();
  const matches = (f, e) =>
    (f.files ?? []).some((ff) => (e.files ?? []).some((ef) => sameFile(ff, ef))) &&
    (f.category === e.category || (e.keywords ?? []).some((k) => text(f).includes(k.toLowerCase())));

  const excluded = testCase.expectedExcluded ?? [];
  const found = [];
  const missed = [];
  for (const e of expected) (findings.some((f) => matches(f, e)) ? found : missed).push(e.id);
  const unlisted = findings.filter((f) => !expected.some((e) => matches(f, e)) && !excluded.some((e) => matches(f, e)));
  const policyViolations = findings.filter(
    (f) => POLICY_EXCLUDED.test(`${f.title} ${f.whatIsWrong}`) || (excluded.some((e) => matches(f, e)) && !expected.some((e) => matches(f, e))),
  );
  return {
    expected: expected.length,
    found: found.length,
    recall: expected.length ? +(found.length / expected.length).toFixed(2) : null,
    foundIds: found,
    missedIds: missed,
    findings: findings.length,
    unlisted: unlisted.map((f) => `[${f.severity}/${f.confidence}] ${f.title}`),
    policyViolations: policyViolations.map((f) => f.title),
  };
}

// How often the right answer is the longest option: an agent that does this makes a quiz guessable.
// Positions are reported too, but the viewer shuffles options, so they do not affect the reader.
export function quizShape(flow) {
  const qs = [];
  const walk = (s) => {
    (s.quiz ?? []).forEach((q) => qs.push(q));
    (s.children ?? []).forEach(walk);
  };
  walk(flow);
  const pos = {};
  for (const q of qs) {
    const i = q.options.findIndex((o) => o.id === q.answerId);
    pos[i] = (pos[i] ?? 0) + 1;
  }
  const longest = qs.filter((q) => {
    const right = q.options.find((o) => o.id === q.answerId);
    return right && q.options.every((o) => o === right || o.text.length < right.text.length);
  }).length;
  return { questions: qs.length, answerIsLongest: longest, answerPositions: pos };
}
