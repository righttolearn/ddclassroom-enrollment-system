

const ADMIN_ALERT_EVENTS = [
  ["escalateGibbonApplicationToAdmin", (who, args) => who + " escalated " + args[0] + " to Admin for review."],
  ["savePreApplicationReview", (who, args) => normalizeUpper_(args[1]) === "NEEDS_REVIEW" ? who + " marked " + args[0] + " as Needs Further Review." : ""],
  ["openEntryExamQuiz", (who, args) => who + " opened Entry Exam group " + args[0] + "."],
  ["closeEntryExamQuiz", (who, args) => who + " closed Entry Exam group " + args[0] + "."],
  ["finalizeEntryExamResults", (who, args) => who + " finalized results for Entry Exam group " + args[0] + "."],
  ["startReviewerInterviewGroup", (who, args) => who + " started Interview group " + args[0] + "."]
];

// The assigned reviewer is told when an Admin sends a case back to them (the note returned, or null for no message).
const REVIEWER_RETURN_EVENTS = [
  ["resolveAdminNeedsReview", args => normalizeUpper_(args[1]) === "RETURN_TO_REVIEWER" ? (args[2] || "") : null],
  ["reverseGibbonIneligible", args => args[1] || ""],
  ["reversePreApplicationIneligible", args => args[1] || ""]
];
REVIEWER_RETURN_EVENTS.forEach(([name, noteOf]) => {
  const action = globalThis[name];
  if (typeof action !== "function") return;
  globalThis[name] = function () {
    const result = action.apply(this, arguments);
    const note = noteOf(arguments);
    if (note !== null) {
      let user = null;
      try { user = getCurrentUserRecord_(); } catch (_) {}
      notifyAssignedReviewerOfReturn_(arguments[0], note, user && user.email);
    }
    return result;
  };
});

// Wraps each action so the alert goes out only after the action itself succeeded.
ADMIN_ALERT_EVENTS.forEach(([name, describe]) => {
  const action = globalThis[name];
  if (typeof action !== "function") return;
  globalThis[name] = function () {
    const result = action.apply(this, arguments);
    let user = null;
    try { user = getCurrentUserRecord_(); } catch (_) {}
    const message = describe((user && (user.fullName || user.email)) || "Someone", arguments);
    if (message) notifyAdmins_(message, user && user.email);
    return result;
  };
});
