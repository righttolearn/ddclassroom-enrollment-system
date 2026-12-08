// Phase 2A Step 6: private selection/reset preparation and application only.
// No existing lottery/UI entry point starts or continues this workflow.
// No public/client integration, deployment or recovery activation.
const SELECTION_JOURNAL_V1_ = Object.freeze({
  version:1, header:"Envelope V1", cellBytes:8192,
  scope:"Selection Scope State", operations:"Selection Operations",
  plan:"Selection Plan", work:"Selection Work Units"
});
// Verified immutable evidence is reused only inside one locked execution.
let SELECTION_JOURNAL_READ_MEMO_ = null;

function selectionJournalFail_(code, message) {
  const error = new Error(`Selection journal: ${message}`);
  error.code = `SJ_${code}`;
  throw error;
}

function selectionJournalCanonical_(value) {
  if (value === null || typeof value === "string" || typeof value === "boolean") return JSON.stringify(value);
  if (typeof value === "number" && Number.isFinite(value)) return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(selectionJournalCanonical_).join(",")}]`;
  if (value && typeof value === "object") {
    return `{${Object.keys(value).sort().map(key => `${JSON.stringify(key)}:${selectionJournalCanonical_(value[key])}`).join(",")}}`;
  }
  selectionJournalFail_("INVALID_CONTROL", "unsupported value in a control record.");
}

function selectionJournalHash_(value) {
  return Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, selectionJournalCanonical_(value), Utilities.Charset.UTF_8)
    .map(byte => ((byte + 256) % 256).toString(16).padStart(2,"0")).join("");
}

function selectionJournalBytes_(text) {
  let length = 0;
  for (const character of text) {
    const point = character.codePointAt(0);
    length += point < 128 ? 1 : point < 2048 ? 2 : point < 65536 ? 3 : 4;
  }
  return length;
}

function selectionJournalPack_(kind, body) {
  const text = selectionJournalCanonical_([1,kind,body,selectionJournalHash_([1,kind,body])]);
  if (selectionJournalBytes_(text) > SELECTION_JOURNAL_V1_.cellBytes) selectionJournalFail_("CAPACITY", "control record exceeds its byte budget.");
  return text;
}

function selectionJournalUnpack_(text, kind) {
  let frame;
  try { frame = JSON.parse(text); } catch (_) { selectionJournalFail_("CORRUPT_CONTROL", "control JSON is missing or damaged; preserve it for review."); }
  if (!Array.isArray(frame) || frame.length !== 4 || frame[0] !== 1 || frame[1] !== kind ||
      !frame[2] || typeof frame[2] !== "object" || Array.isArray(frame[2]) ||
      frame[3] !== selectionJournalHash_([frame[0],frame[1],frame[2]]) ||
      selectionJournalBytes_(String(text)) > SELECTION_JOURNAL_V1_.cellBytes) {
    selectionJournalFail_("CORRUPT_CONTROL", "control version, type, size or checksum does not match.");
  }
  return frame[2];
}

function selectionJournalLocked_(callback) {
  const actor = requireRole_("ADMIN");
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(1000)) selectionJournalFail_("BUSY", "another script execution holds the lock.");
  const previousMemo=SELECTION_JOURNAL_READ_MEMO_;SELECTION_JOURNAL_READ_MEMO_=previousMemo || new Map();
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    if (!ss) selectionJournalFail_("BINDING", "the admissions spreadsheet is unavailable.");
    const config = getAdmissionsConfiguration_();
    const binding = {spreadsheetId:String(ss.getId()),cycleId:String(config.cycleId || "").trim()};
    if (!binding.cycleId) selectionJournalFail_("BINDING", "the admissions cycle is missing.");
    return callback(ss,binding,actor,config);
  } finally { SELECTION_JOURNAL_READ_MEMO_=previousMemo;lock.releaseLock(); }
}

function selectionJournalNames_() {
  const v = SELECTION_JOURNAL_V1_;
  return [v.scope,v.operations,v.plan,v.work];
}

function selectionJournalHeader_(sheet) {
  if (!sheet || sheet.getLastColumn() !== 1 || sheet.getRange(1,1).getValue() !== SELECTION_JOURNAL_V1_.header || sheet.getRange(1,1).getFormulas()[0][0]) {
    selectionJournalFail_("SCHEMA", "a managed control sheet has an unexpected header; no columns were cleared.");
  }
}

function selectionJournalSchema_(ss) {
  const sheets = {};
  selectionJournalNames_().forEach(name => {
    const sheet = ss.getSheetByName(name);
    if (!sheet) selectionJournalFail_("SCHEMA_NOT_READY", "run the explicit bootstrap before claiming an operation.");
    selectionJournalHeader_(sheet);
    sheets[name] = sheet;
  });
  return sheets;
}

function selectionJournalCell_(sheet,row) {
  const range = sheet.getRange(row,1);
  if (range.getFormulas()[0][0]) selectionJournalFail_("CORRUPT_CONTROL", "formulas are not permitted in control records.");
  return range.getValue();
}

function selectionJournalWrite_(sheet,row,kind,body) {
  if(SELECTION_JOURNAL_READ_MEMO_)SELECTION_JOURNAL_READ_MEMO_.clear();
  if (sheet.getName()===SELECTION_JOURNAL_V1_.scope) SELECTION_FENCE_MEMO_=null;
  const text = selectionJournalPack_(kind,body);
  sheet.getRange(row,1).setValue(text);
  SpreadsheetApp.flush();
  const persisted = selectionJournalCell_(sheet,row);
  if (persisted !== text) selectionJournalFail_("WRITE_UNCONFIRMED", "a control write could not be verified.");
  selectionJournalUnpack_(persisted,kind);
}

function selectionJournalBinding_(actual,expected) {
  if (selectionJournalCanonical_(actual) !== selectionJournalCanonical_(expected)) selectionJournalFail_("BINDING", "spreadsheet or cycle binding changed.");
}

function selectionJournalClaimShape_(claim,binding) {
  if (!claim || !claim.intent || typeof claim.operationId !== "string" || typeof claim.seed !== "string" ||
      !/^[A-Za-z0-9_-]{1,128}$/.test(claim.seed) || typeof claim.actor !== "string" || !claim.actor.includes("@") ||
      !/^SEL-[A-Za-z0-9_-]+$/.test(claim.operationId) || !/^[A-Za-z0-9_-]{8,128}$/.test(claim.intent.requestKey) ||
      typeof claim.intent.requestKey !== "string" ||
      !Number.isSafeInteger(claim.intent.expectedRound) || claim.intent.expectedRound < 1 ||
      !Number.isSafeInteger(claim.operationRow) || claim.operationRow < 2 ||
      !Number.isSafeInteger(claim.generation) || claim.generation < 1 ||
      !/^ISD-\d+$/.test(claim.drawId) || !Number.isFinite(Date.parse(claim.createdAt)) ||
      claim.intent.ruleVersion !== "SEAT_BUFFER_ROUND_V3" || typeof claim.intent.grade !== "string" || !claim.intent.grade || claim.intent.grade.length > 64 ||
      !claim.intent.rules || !Number.isSafeInteger(claim.intent.rules.enrollmentTarget) || claim.intent.rules.enrollmentTarget < 1 ||
      !Number.isFinite(claim.intent.rules.directPercent) || claim.intent.rules.directPercent < 0 || claim.intent.rules.directPercent > 100 ||
      !Number.isFinite(claim.intent.rules.interviewInviteBufferPercent) || claim.intent.rules.interviewInviteBufferPercent < 0 || claim.intent.rules.interviewInviteBufferPercent > 300 ||
      claim.intentHash !== selectionJournalHash_(claim.intent)) {
    selectionJournalFail_("INVALID_CONTROL", "operation identity fields are inconsistent.");
  }
  selectionJournalBinding_(claim.intent.binding,binding);
  const reset=claim.intent.reset;
  if (reset && (claim.intent.type!=="RESET" || !/^SEL-[A-Za-z0-9_-]+$/.test(reset.operationId) || reset.operationId===claim.operationId ||
      !/^[a-f0-9]{64}$/.test(reset.manifestHash) || ![reset.createdAt,reset.finalizedAt].every(at=>Number.isFinite(Date.parse(at))) ||
      ![reset.actor,reset.committedBy].every(email=>typeof email==="string" && email.includes("@")))) selectionJournalFail_("INVALID_CONTROL","reset lineage is invalid.");
  if (claim.intent.type && (claim.intent.type!=="RESET" || !reset)) selectionJournalFail_("INVALID_CONTROL","operation type is invalid.");
}

function selectionJournalReadState_(sheets,binding) {
  const v = SELECTION_JOURNAL_V1_;
  const state = selectionJournalUnpack_(selectionJournalCell_(sheets[v.scope],2),"SCOPE");
  selectionJournalBinding_(state.binding,binding);
  if (!Number.isSafeInteger(state.generation) || state.generation < 0 ||
      !["IDLE","CLAIMED"].includes(state.phase) || (state.phase === "IDLE") !== (state.claim === null) ||
      (state.reservation !== null && typeof state.reservation !== "object") ||
      (state.phase === "IDLE" && state.reservation !== null)) selectionJournalFail_("INVALID_CONTROL", "scope state is inconsistent.");
  if (sheets[v.scope].getLastRow() > 2) selectionJournalFail_("DUPLICATE_CONTROL", "more than one coordinator record exists.");
  if (state.claim) {
    selectionJournalClaimShape_(state.claim,binding);
    if (state.claim.generation > state.generation || state.claim.operationRow > sheets[v.operations].getMaxRows()) selectionJournalFail_("INVALID_CONTROL", "scope generation or operation row is invalid.");
  }
  const operations = sheets[v.operations];
  const seen = new Set(), requests = new Set(), retained = [];
  if (operations.getLastRow() > 1) {
    operations.getRange(2,1,operations.getLastRow()-1,1).getValues().forEach((row,index) => {
      if (row[0] === "") return;
      const operation = selectionJournalUnpack_(row[0],"OPERATION");
      selectionJournalClaimShape_(operation.claim,binding);
      if (seen.has(operation.claim.operationId) || requests.has(operation.claim.intent.requestKey)) selectionJournalFail_("DUPLICATE_CONTROL", "duplicate operation or request identity exists.");
      if (operation.claim.operationRow!==index+2) selectionJournalFail_("CORRUPT_CONTROL","operation row identity changed.");
      seen.add(operation.claim.operationId); requests.add(operation.claim.intent.requestKey);
      if (operation.phase === "COMMITTED") {
        selectionJournalCommitShape_(operation,sheets[v.scope].getParent());
        retained.push(operation);
        if (!state.claim || operation.claim.operationId!==state.claim.operationId) return;
      }
      if (!["PREPARING","APPLYING","COMMITTED"].includes(operation.phase) || operation.claim.operationRow !== index+2 || !state.claim ||
          selectionJournalCanonical_(operation.claim) !== selectionJournalCanonical_(state.claim)) {
        selectionJournalFail_("INVALID_CONTROL", "an operation header disagrees with the durable coordinator.");
      }
      if (operation.phase!=="PREPARING" && (!state.application || selectionJournalCanonical_([operation.reservation,operation.preparation])!==selectionJournalCanonical_([state.reservation,state.preparation]))) selectionJournalFail_("CORRUPT_CONTROL","application header and coordinator disagree.");
    });
  }
  if (state.phase==="IDLE" && retained.length) selectionJournalIdleCommit_(sheets[v.scope].getParent(),state);
  if (!state.preparation && !retained.length && sheets[v.plan].getLastRow() > 1) selectionJournalFail_("UNSUPPORTED_CONTROL", "plan records have no preparation owner.");
  if (state.preparation) selectionJournalPreparationShape_(state);
  if (state.application) selectionJournalApplicationShape_(state);
  if (state.reservation) selectionJournalValidateReservation_(sheets[v.scope].getParent(),sheets,state);
  if (sheets[v.work].getLastRow() > 1) {
    const work = state.reservation && state.reservation.ranges.find(range=>range.name===v.work);
    const workRange=sheets[v.work].getRange(2,1,sheets[v.work].getLastRow()-1,1);
    if(workRange.getFormulas().some(row=>row[0]))selectionJournalFail_("CORRUPT_CONTROL","work records cannot be formulas.");
    const workValues=workRange.getValues();workValues.forEach((row,index) => {
      if (row[0] === "") return;
      if (retained.some(op=>op.claim.operationId!==state.claim?.operationId && op.reservation.ranges.some(range=>range.name===v.work && index+2>=range.start && index+2<range.start+range.count))) return;
      if (state.preparation && work && index+2 > work.start && index+2 < work.start+work.count) return;
      if (!work || index+2 !== work.start) selectionJournalFail_("CORRUPT_CONTROL", "an unowned work record exists.");
      const expected = {operationId:state.claim.operationId,reservation:state.reservation};
      if (selectionJournalCanonical_(selectionJournalUnpack_(row[0],"RESERVATION")) !== selectionJournalCanonical_(expected)) selectionJournalFail_("CORRUPT_CONTROL", "work record and coordinator disagree.");
    });
    if(SELECTION_JOURNAL_READ_MEMO_)SELECTION_JOURNAL_READ_MEMO_.set('work:'+sheets[v.work].getSheetId(),workValues);
  }
  if (state.preparation) selectionJournalReadPreparation_(sheets,state);
  return state;
}

function selectionJournalMaterializeHeader_(sheets,claim) {
  const sheet = sheets[SELECTION_JOURNAL_V1_.operations];
  const expected = {phase:"PREPARING",claim};
  const existing = selectionJournalCell_(sheet,claim.operationRow);
  if (existing === "") selectionJournalWrite_(sheet,claim.operationRow,"OPERATION",expected);
  else if (selectionJournalCanonical_(selectionJournalUnpack_(existing,"OPERATION").claim) !== selectionJournalCanonical_(claim)) {
    selectionJournalFail_("IDENTITY_CONFLICT", "the reserved operation header belongs to another identity.");
  }
}

// Explicit schema operation. Not invoked by any read or existing application route.
function selectionJournalBootstrap_(options) {
  return selectionJournalLocked_((ss,binding) => {
    const settings = options || {};
    if (Object.keys(settings).some(key => key !== "planRows")) selectionJournalFail_("INPUT", "unknown bootstrap option.");
    const planRows = settings.planRows == null ? 20000 : settings.planRows;
    if (!Number.isSafeInteger(planRows) || planRows < 1 || planRows > 100000) selectionJournalFail_("INPUT", "invalid plan capacity.");
    const names = selectionJournalNames_();
    const existing = names.map(name => ss.getSheetByName(name));
    if (existing.some(sheet => sheet && sheet.getLastRow() > 1) && existing.some(sheet => !sheet)) {
      selectionJournalFail_("SCHEMA", "control sheets are missing beside existing records; do not recreate lost history automatically.");
    }
    // Validate ALL existing sheets before creating or changing any sheet.
    existing.forEach(sheet => { if (sheet && (sheet.getLastRow() || sheet.getLastColumn())) selectionJournalHeader_(sheet); });
    if (existing.some(sheet=>sheet && sheet.getLastRow()>1)) selectionJournalReadState_(selectionJournalSchema_(ss),binding);
    names.forEach(name => {
      const sheet = ss.getSheetByName(name) || ss.insertSheet(name);
      if (!sheet.getLastRow()) {
        sheet.getRange(1,1).setValue(SELECTION_JOURNAL_V1_.header);
        SpreadsheetApp.flush(); selectionJournalHeader_(sheet);
      }
      if (name === SELECTION_JOURNAL_V1_.plan && sheet.getMaxRows() < planRows+1) {
        sheet.insertRowsAfter(sheet.getMaxRows(),planRows+1-sheet.getMaxRows());
        SpreadsheetApp.flush();
        if (sheet.getMaxRows() < planRows+1) selectionJournalFail_("WRITE_UNCONFIRMED", "plan grid expansion is unconfirmed.");
      }
    });
    const sheets = selectionJournalSchema_(ss), scope = sheets[SELECTION_JOURNAL_V1_.scope];
    if (selectionJournalCell_(scope,2) === "") {
      if (names.some(name => sheets[name].getLastRow() > 1)) selectionJournalFail_("CORRUPT_CONTROL", "a missing scope cannot replace existing journal history.");
      selectionJournalWrite_(scope,2,"SCOPE",{binding,generation:0,phase:"IDLE",claim:null,reservation:null});
    }
    const state = selectionJournalReadState_(sheets,binding);
    return {version:1,phase:state.phase,dormant:true,sheets:names};
  });
}

function selectionJournalRows_(ss,name,columns,findings,projection) {
  if(projection)return projection.rows.map(cells=>Object.fromEntries(columns.map(column=>{const value=cells[projection.columns.indexOf(column)][0];return [column,value[0]==="date"?new Date(value[1]):value[1]];})));
  const sheet = ss.getSheetByName(name);
  if (!sheet || sheet.getLastColumn() < 1) { findings("MISSING_SCHEMA",name); return []; }
  const headers = sheet.getRange(1,1,1,sheet.getLastColumn()).getDisplayValues()[0];
  if (new Set(headers.filter(Boolean)).size !== headers.filter(Boolean).length || columns.some(column => !headers.includes(column))) {
    findings("MISSING_SCHEMA",name); return [];
  }
  const count = Math.max(0,sheet.getLastRow()-1), data = {};
  if (!count) return [];
  columns.forEach(column => { data[column] = sheet.getRange(2,headers.indexOf(column)+1,count,1).getValues().map(row => row[0]); });
  return Array.from({length:count},(_,index) => Object.fromEntries(columns.map(column => [column,data[column][index]])));
}

function selectionJournalLegacyReport_(ss,binding,limit,inputs) {
  const totals = Object.create(null), samples = [];
  const finding = (code,id,reason) => { totals[code]=(totals[code]||0)+1; if (samples.length < limit) samples.push(Object.assign({code,id:String(id)},reason?{reason}:{})); };
  const apps = selectionJournalRows_(ss,SHEETS.APPLICANTS,["Applicant ID","Admissions Cycle","Entry Exam Grade","Current Stage","Final Decision","Interview Result","Enrollment Seat Status","Interview Selection Draw ID","Interview Selection Status","Interview Group","Interview Invitation Sent At","Waitlist Type","Waitlist Status","Waitlist Source ID","Waitlist Position"],finding,inputs?.apps);
  const draws = selectionJournalRows_(ss,SHEETS.INTERVIEW_SELECTION_DRAWS,["Draw ID","Draw Seed","Grade","Round","Status","Eligible Count","Direct Count","Lottery Selected Count","Reserve Count"],finding,inputs?.draws);
  const results = selectionJournalRows_(ss,SHEETS.INTERVIEW_SELECTION_RESULTS,["Selection Result ID","Draw ID","Applicant ID","Grade","Selection Method","Selection Status"],finding,inputs?.results);
  const waits = selectionJournalRows_(ss,SHEETS.WAITING_LIST,["Waitlist Record ID","Applicant ID","Waitlist Type","Grade","Source ID","Status","Position"],finding,inputs?.waits);
  const appMap = new Map(), drawMap = new Map(), resultKeys = new Set(), resultIds = new Set(), waitIds = new Set(), waitKeys = new Set();
  const resultCounts = Object.create(null), resultMap = new Map(), partitions = Object.create(null), rounds = new Set(), nextRound = Object.create(null);
  const applicantCycles = new Map(), duplicateApplicants = new Set(), drawCycles = new Map(), unresolvedDraws = new Set();
  const cycleCounts = {currentCycleApplicants:0,historicalCycleApplicants:0,ambiguousCycleApplicants:0};
  const unknownCycles = new Set(["UNKNOWN","UNSPECIFIED","UNDEFINED","NULL","NONE","N/A","NA","?"]);
  const closedDecisions = new Set([FINAL_DECISIONS.NOT_SELECTED,FINAL_DECISIONS.CLOSED,FINAL_DECISIONS.WITHDRAWN]);
  apps.forEach(app => {
    const id = String(app["Applicant ID"] || "");
    if (!id || appMap.has(id)) { finding("DUPLICATE_APPLICANT",id); duplicateApplicants.add(id); }
    appMap.set(id,app);
    const rawCycle = app["Admissions Cycle"], cycle = typeof rawCycle === "string" ? rawCycle.trim() : "";
    let reason = "";
    if (!cycle || unknownCycles.has(cycle.toUpperCase())) reason = "missing_or_ambiguous_cycle";
    else if (cycle === binding.cycleId) cycleCounts.currentCycleApplicants++;
    else {
      const stage = normalizeWorkflowStage_(app["Current Stage"]);
      const decision = normalizeUpper_(app["Final Decision"]);
      const completedDecision = !decision || decision === FINAL_DECISIONS.ACCEPTED || closedDecisions.has(decision);
      const closed = (stage === STAGES.COMPLETED && completedDecision) || (stage === STAGES.FINAL_DECISION && closedDecisions.has(decision));
      if (!closed || normalizeUpper_(app["Waitlist Status"]) === WAITLIST_STATUSES.ACTIVE) reason = "unresolved_non_current_cycle";
      else cycleCounts.historicalCycleApplicants++;
    }
    if (reason) { finding("CYCLE_PROVENANCE",id,reason); cycleCounts.ambiguousCycleApplicants++; }
    // Keep explicit labels for relationship checks, even when an old case is
    // unresolved. Never infer a cycle from dates, row order or an ID prefix.
    applicantCycles.set(id,cycle && !unknownCycles.has(cycle.toUpperCase()) ? cycle : null);
  });
  duplicateApplicants.forEach(id=>applicantCycles.set(id,null));
  const linkCycle = (drawValue,appValue,sourceId) => {
    const drawId = String(drawValue || ""), appId = String(appValue || "");
    if (!drawId) return;
    const cycle = applicantCycles.get(appId);
    if (!cycle) {
      unresolvedDraws.add(drawId);
      if (!appMap.has(appId)) finding("CYCLE_PROVENANCE",sourceId,"unlinked_applicant");
      return;
    }
    if (!drawCycles.has(drawId)) drawCycles.set(drawId,new Set());
    drawCycles.get(drawId).add(cycle);
  };
  apps.forEach(app=>linkCycle(app["Interview Selection Draw ID"],app["Applicant ID"],app["Applicant ID"]));
  results.forEach(result=>linkCycle(result["Draw ID"],result["Applicant ID"],result["Selection Result ID"]));
  waits.forEach(wait=>{if (wait["Waitlist Type"] === "INTERVIEW" || (wait["Waitlist Type"] === "ENROLLMENT" && /^ISD-/.test(String(wait["Source ID"])))) linkCycle(wait["Source ID"],wait["Applicant ID"],wait["Waitlist Record ID"]);});
  draws.forEach(draw => {
    const id = String(draw["Draw ID"] || ""); if (!id) {finding("PARTIAL_DRAW","blank");return;}
    if (drawMap.has(id)) finding("DUPLICATE_DRAW",id); drawMap.set(id,draw);
    const grade = String(draw.Grade || ""), round = Number(draw.Round), cycles = drawCycles.get(id) || new Set();
    const cycle = cycles.size === 1 && !unresolvedDraws.has(id) ? [...cycles][0] : null;
    if (cycles.size > 1) finding("MIXED_CYCLE_DRAW",id);
    else if (!cycle) finding("AMBIGUOUS_DRAW_CYCLE",id);
    if (!grade || !Number.isSafeInteger(round) || round < 1 || !["FINALIZED","RESET"].includes(draw.Status)) finding("PARTIAL_DRAW",id);
    if (cycle) {
      const key = JSON.stringify([cycle,grade,round]);
      if (rounds.has(key)) finding("DUPLICATE_ROUND",id); rounds.add(key);
      if (cycle === binding.cycleId) nextRound[grade] = Math.max(nextRound[grade] || 1,(Number.isSafeInteger(round)?round:0)+1);
    }
    if (!draw["Draw Seed"]) finding("UNVERIFIABLE_SEED",id);
  });
  apps.forEach(app => {
    const id = String(app["Applicant ID"] || "");
    const drawId = String(app["Interview Selection Draw ID"] || "");
    if (drawId && !drawMap.has(drawId)) finding("ORPHAN_APPLICANT_DRAW",id);
    if (!drawId && ["DIRECT_SELECTED","LOTTERY_SELECTED","RESERVE","PROMOTED"].includes(app["Interview Selection Status"])) finding("PARTIAL_APPLICANT",id);
  });
  results.forEach(result => {
    const id = String(result["Selection Result ID"] || ""), drawId = String(result["Draw ID"] || ""), appId = String(result["Applicant ID"] || "");
    const key = `${drawId}|${appId}`;
    if (!id || resultIds.has(id) || resultKeys.has(key)) finding("DUPLICATE_RESULT",id); resultIds.add(id); resultKeys.add(key);
    if (!drawMap.has(drawId)) finding("ORPHAN_RESULT_DRAW",id);
    else if (result.Grade !== drawMap.get(drawId).Grade) finding("RESULT_GRADE",id);
    if (!appId) finding("PARTIAL_RESULT",id);
    resultMap.set(key,result);
    if (drawMap.has(drawId) && ((drawMap.get(drawId).Status === "RESET") !== (result["Selection Status"] === "RESET"))) finding("PARTIAL_RESET",id);
    const methods = {DIRECT_SCORE:0,LOTTERY:1,LOTTERY_RESERVE:2,RESERVE_PROMOTION:2};
    const bucket = Object.prototype.hasOwnProperty.call(methods,result["Selection Method"]) ? methods[result["Selection Method"]] : null;
    if (bucket == null) finding("UNVERIFIABLE_METHOD",id);
    else {if (!partitions[drawId]) partitions[drawId]=[0,0,0];partitions[drawId][bucket]++;}
    resultCounts[drawId]=(resultCounts[drawId]||0)+1;
  });
  apps.forEach(app => {
    const drawId = String(app["Interview Selection Draw ID"] || "");
    if (drawId && !resultKeys.has(`${drawId}|${app["Applicant ID"]}`)) finding("MISSING_RESULT",app["Applicant ID"]);
    const result = resultMap.get(`${drawId}|${app["Applicant ID"]}`);
    if (result && (result["Selection Status"] !== app["Interview Selection Status"] || result.Grade !== app["Entry Exam Grade"] ||
        (["DIRECT_SELECTED","LOTTERY_SELECTED"].includes(app["Interview Selection Status"]) && app["Current Stage"] === "INTERVIEW_SELECTION"))) finding("APPLICANT_RESULT_STATE",app["Applicant ID"]);
  });
  draws.forEach(draw => {
    const n = Number(draw["Eligible Count"]), parts = [draw["Direct Count"],draw["Lottery Selected Count"],draw["Reserve Count"]].map(Number);
    if (!Number.isSafeInteger(n) || n < 1 || parts.some(x => !Number.isSafeInteger(x) || x < 0) || parts.reduce((a,b)=>a+b,0) !== n || (resultCounts[draw["Draw ID"]]||0) !== n) finding("RESULT_COUNT",draw["Draw ID"]);
    if (partitions[draw["Draw ID"]] && parts.some((value,index)=>value!==partitions[draw["Draw ID"]][index])) finding("RESULT_PARTITION",draw["Draw ID"]);
  });
  waits.forEach(wait => {
    const id = String(wait["Waitlist Record ID"] || "");
    if (!id || waitIds.has(id)) finding("DUPLICATE_WAITLIST_ID",id); waitIds.add(id);
    if (wait["Waitlist Type"] === "ENROLLMENT" && wait.Status === "ACTIVE") {
      const app = appMap.get(String(wait["Applicant ID"] || "")), key = `ENROLLMENT|${wait["Applicant ID"]}`;
      if (waitKeys.has(key)) finding("DUPLICATE_ACTIVE_WAITLIST",id); waitKeys.add(key);
      const grade = app && (normalizeEntryExamGrade_(app["Entry Exam Grade"]) || String(app["Entry Exam Grade"] || "").trim());
      const source = String(wait["Source ID"] || ""), draw = drawMap.get(source);
      const applicantDraw = app && String(app["Interview Selection Draw ID"] || "").trim();
      // The legacy allocator legitimately uses an applicant Draw ID, the active
      // grade Draw ID, or the grade itself for legacy applicants without a draw.
      if (!app || duplicateApplicants.has(String(wait["Applicant ID"])) || normalizeWorkflowStage_(app["Current Stage"]) !== STAGES.FINAL_DECISION ||
          normalizeUpper_(app["Final Decision"]) !== FINAL_DECISIONS.WAITLISTED || normalizeUpper_(app["Interview Result"]) !== INTERVIEW_RESULTS.PASSED ||
          normalizeUpper_(app["Enrollment Seat Status"]) !== ENROLLMENT_SEAT_STATUSES.WAITLISTED ||
          app["Waitlist Type"] !== "ENROLLMENT" || app["Waitlist Status"] !== "ACTIVE" || app["Waitlist Source ID"] !== wait["Source ID"] ||
          !Number.isSafeInteger(Number(wait.Position)) || Number(wait.Position) < 1 || Number(app["Waitlist Position"]) !== Number(wait.Position) ||
          wait.Grade !== grade || (applicantDraw && source !== applicantDraw) || (!draw && source !== grade) ||
          (draw && (draw.Grade !== grade || draw.Status !== "FINALIZED"))) finding("ACTIVE_ENROLLMENT_WAITLIST_STATE",id);
      return;
    }
    if (wait["Waitlist Type"] !== "INTERVIEW") return;
    const key = `${wait["Source ID"]}|${wait["Applicant ID"]}`;
    if (!drawMap.has(String(wait["Source ID"] || "")) || !resultKeys.has(key)) finding("ORPHAN_WAITLIST",id);
    if (wait.Status === "ACTIVE" && waitKeys.has(key)) finding("DUPLICATE_ACTIVE_WAITLIST",id);
    if (wait.Status === "ACTIVE") waitKeys.add(key);
    if (wait.Status === "ACTIVE") {
      const app = appMap.get(String(wait["Applicant ID"] || ""));
      if (!app || app["Waitlist Type"] !== "INTERVIEW" || app["Waitlist Status"] !== "ACTIVE" || app["Waitlist Source ID"] !== wait["Source ID"] || Number(app["Waitlist Position"]) !== Number(wait.Position)) finding("ACTIVE_WAITLIST_STATE",id);
    }
  });
  apps.forEach(app=>{
    if (app["Waitlist Type"] === "ENROLLMENT" && app["Waitlist Status"] === "ACTIVE" && !waitKeys.has(`ENROLLMENT|${app["Applicant ID"]}`)) finding("MISSING_ENROLLMENT_WAITLIST",app["Applicant ID"]);
  });
  // Progress metadata only: never read historical note bodies for this report.
  const records = selectionJournalRows_(ss,SHEETS.INTERVIEW_RECORDS,["Applicant ID"],finding);
  const recordIds = new Set(records.map(row => row["Applicant ID"]));
  let progressed = 0;
  apps.forEach(app => {if (app["Interview Selection Draw ID"] && (app["Interview Group"] || app["Interview Invitation Sent At"] || recordIds.has(app["Applicant ID"]))) progressed++;});
  return {binding,safe:!Object.keys(totals).length,counts:Object.assign({applicants:apps.length,draws:draws.length,results:results.length,waitlists:waits.length,progressed},cycleCounts),totals,findings:samples,truncated:Object.values(totals).reduce((a,b)=>a+b,0)>samples.length,nextRound};
}

function selectionJournalPreflightLegacy_(limit) {
  const maximum = limit == null ? 100 : limit;
  if (!Number.isSafeInteger(maximum) || maximum < 1 || maximum > 500) selectionJournalFail_("INPUT", "invalid preflight sample limit.");
  return selectionJournalLocked_((ss,binding) => selectionJournalLegacyReport_(ss,binding,maximum));
}

function selectionJournalMaximumId_(sheet,header,prefix) {
  if (!sheet || sheet.getLastColumn() < 1) selectionJournalFail_("SCHEMA", "an ID table has no header.");
  const columns = sheet.getRange(1,1,1,sheet.getLastColumn()).getDisplayValues()[0];
  if (!columns.includes(header) || new Set(columns.filter(Boolean)).size !== columns.filter(Boolean).length) selectionJournalFail_("SCHEMA", "an ID column is missing or duplicated.");
  const count = Math.max(0,sheet.getLastRow()-1);
  const values = count ? sheet.getRange(2,columns.indexOf(header)+1,count,1).getValues().map(row=>row[0]) : [];
  if (count && sheet.getRange(2,columns.indexOf(header)+1,count,1).getFormulas().some(row=>row[0])) selectionJournalFail_("SEQUENCE_CONFLICT", "formula-based managed IDs are not stable reservations.");
  const seen = new Set(); let maximum = 0;
  values.forEach(value => {
    if (value === "") return;
    const text = String(value), match = text.match(new RegExp(`^${prefix}(\\d+)$`));
    if (!match || !Number.isSafeInteger(Number(match[1])) || Number(match[1]) < 1 || seen.has(Number(match[1]))) selectionJournalFail_("SEQUENCE_CONFLICT", "invalid or duplicate managed IDs require review.");
    seen.add(Number(match[1])); maximum = Math.max(maximum,Number(match[1]));
  });
  if (maximum === Number.MAX_SAFE_INTEGER) selectionJournalFail_("SEQUENCE_CONFLICT", "the numeric ID range is exhausted.");
  return maximum;
}

function selectionJournalBegin_(request) {
  return selectionJournalLocked_((ss,binding,actor,config) => {
    const input = request || {};
    if (Object.keys(input).some(key => !["requestKey","expectedRound","grade"].includes(key)) ||
        typeof input.requestKey !== "string" || !/^[A-Za-z0-9_-]{8,128}$/.test(input.requestKey) || !Number.isSafeInteger(input.expectedRound) || input.expectedRound < 1) selectionJournalFail_("INPUT", "invalid request identity or unexpected caller-supplied state.");
    const grade = validateActiveGrade_(input.grade), rules = config.gradeSettings[grade];
    if (!rules || !Number.isSafeInteger(Number(rules.enrollmentTarget)) || Number(rules.enrollmentTarget)<1 ||
        !Number.isFinite(Number(rules.directPercent)) || Number(rules.directPercent)<0 || Number(rules.directPercent)>100 ||
        !Number.isFinite(Number(rules.interviewInviteBufferPercent)) || Number(rules.interviewInviteBufferPercent)<0 || Number(rules.interviewInviteBufferPercent)>300) selectionJournalFail_("INPUT", "configured selection rules are invalid.");
    const intent = {binding,requestKey:input.requestKey,expectedRound:input.expectedRound,grade,rules:{enrollmentTarget:Number(rules.enrollmentTarget),directPercent:Number(rules.directPercent),interviewInviteBufferPercent:Number(rules.interviewInviteBufferPercent)},ruleVersion:"SEAT_BUFFER_ROUND_V3"};
    const prior=selectionJournalFindOperation_(ss,op=>op.claim?.intent.binding.cycleId===binding.cycleId && op.claim.intent.requestKey===input.requestKey);
    if (prior?.claim.intent.reset) selectionJournalFail_("IDENTITY_CONFLICT","selection request key belongs to a reset.");
    if (prior?.phase==="COMMITTED") {
      if (prior.claim.intent.grade!==grade || prior.claim.intent.expectedRound!==input.expectedRound) selectionJournalFail_("IDENTITY_CONFLICT","completed request key was reused for a different round or grade.");
      return {status:"COMMITTED",dormant:true,operationId:prior.claim.operationId,summary:prior.manifest.summary};
    }
    const sheets = selectionJournalSchema_(ss), state = selectionJournalReadState_(sheets,binding);
    if (state.claim) {
      if (state.claim.intent.requestKey !== input.requestKey) return {status:"BUSY",operationId:state.claim.operationId,dormant:true};
      if (state.claim.intentHash !== selectionJournalHash_(intent)) selectionJournalFail_("IDENTITY_CONFLICT", "the request key was reused with different intent.");
      selectionJournalMaterializeHeader_(sheets,state.claim);
      return Object.assign({status:"EXISTING",dormant:true},state.claim);
    }
    const completedRound=selectionJournalFindOperation_(ss,op=>op.phase==="COMMITTED" && !op.claim.intent.reset && op.claim.intent.binding.cycleId===binding.cycleId && op.claim.intent.grade===grade && op.claim.intent.expectedRound===input.expectedRound);
    if (completedRound) return {status:"COMMITTED",dormant:true,operationId:completedRound.claim.operationId,summary:completedRound.manifest.summary};
    const preflight = selectionJournalLegacyReport_(ss,binding,100);
    if (!preflight.safe) selectionJournalFail_("LEGACY_CONFLICT", "legacy preflight found unresolved selection data; inspect it without automatic repair.");
    if (input.expectedRound !== (preflight.nextRound[grade] || 1)) selectionJournalFail_("STALE_ROUND", "the expected round differs from the recorded round history.");
    const drawNumber = selectionJournalMaximumId_(ss.getSheetByName(SHEETS.INTERVIEW_SELECTION_DRAWS),"Draw ID","ISD-")+1;
    const claim = {intent,intentHash:selectionJournalHash_(intent),operationId:`SEL-${Utilities.getUuid()}`,seed:Utilities.getUuid(),actor:actor.email,
      createdAt:new Date().toISOString(),generation:state.generation+1,operationRow:sheets[SELECTION_JOURNAL_V1_.operations].getLastRow()+1,
      drawId:`ISD-${String(drawNumber).padStart(5,"0")}`};
    selectionJournalClaimShape_(claim,binding);
    if (claim.operationRow > sheets[SELECTION_JOURNAL_V1_.operations].getMaxRows()) selectionJournalFail_("CAPACITY", "the operation journal needs explicit grid expansion.");
    const claimed = {binding,generation:claim.generation,phase:"CLAIMED",claim,reservation:null};
    selectionJournalWrite_(sheets[SELECTION_JOURNAL_V1_.scope],2,"SCOPE",claimed);
    selectionJournalMaterializeHeader_(sheets,claim);
    return Object.assign({status:"CREATED",dormant:true},claim);
  });
}

function selectionJournalValidateReservation_(ss,sheets,state) {
  const reservation = state.reservation;
  if (!reservation || reservation.operationId !== state.claim.operationId || reservation.specHash !== selectionJournalHash_(reservation.spec) ||
      !Array.isArray(reservation.ranges) || reservation.ranges.length !== 6) selectionJournalFail_("CORRUPT_CONTROL", "reservation descriptor is invalid.");
  selectionJournalReservationSpec_(reservation.spec,"CORRUPT_CONTROL");
  const expected = {
    [SHEETS.INTERVIEW_SELECTION_DRAWS]:[1,"Draw ID","ISD-"],
    [SHEETS.INTERVIEW_SELECTION_RESULTS]:[reservation.spec.results,"Selection Result ID","ISR-"],
    [SHEETS.WAITING_LIST]:[reservation.spec.waitlist,"Waitlist Record ID","WLT-"],
    [SHEETS.AUDIT_LOG]:[1,"Audit ID","AUD-"],
    [SELECTION_JOURNAL_V1_.plan]:[reservation.spec.plan,"",""],
    [SELECTION_JOURNAL_V1_.work]:[reservation.spec.workUnits+1,"",""]
  };
  const names = new Set();
  reservation.ranges.forEach(range => {
    if (!range || typeof range !== "object" || Array.isArray(range)) selectionJournalFail_("CORRUPT_CONTROL", "reservation range is not an object.");
    const sheet = ss.getSheetByName(range.name);
    const contract = Object.prototype.hasOwnProperty.call(expected,range.name) ? expected[range.name] : null;
    if (!contract || range.count !== contract[0] || range.idHeader !== contract[1] || range.prefix !== contract[2]) selectionJournalFail_("CORRUPT_CONTROL", "reservation table, count or ID schema differs from its sizing contract.");
    if (!sheet || names.has(range.name) || String(sheet.getSheetId()) !== range.sheetId ||
        !Number.isSafeInteger(range.start) || range.start < 2 || !Number.isSafeInteger(range.count) || range.count < 0 || range.start+range.count-1 > sheet.getMaxRows()) selectionJournalFail_("RESERVATION_CONFLICT", "reserved sheet, row bounds or grid capacity changed.");
    names.add(range.name);
    if (sheet.getLastColumn() < 1 || range.schemaHash !== selectionJournalHash_(sheet.getRange(1,1,1,sheet.getLastColumn()).getDisplayValues()[0])) selectionJournalFail_("RESERVATION_CONFLICT", "a reserved table's header layout changed.");
    if (!range.count) return;
    if(state.preparation && [SELECTION_JOURNAL_V1_.plan,SELECTION_JOURNAL_V1_.work].includes(range.name))return; // ReadPreparation verifies every child once.
    // Application validates operational identities globally and only hydrates
    // the current batch (or final reconciliation), not every reserved row here.
    if ((state.application || state.claim.intent.reset && range.name!==SHEETS.AUDIT_LOG) && ![SELECTION_JOURNAL_V1_.plan,SELECTION_JOURNAL_V1_.work].includes(range.name)) return;
    const values = sheet.getRange(range.start,1,range.count,sheet.getLastColumn()).getValues();
    values.forEach((row,index) => {
      if (!row.some(value => value !== "")) return;
      if (range.name === SELECTION_JOURNAL_V1_.work && index === 0) {
        const expected = {operationId:reservation.operationId,reservation};
        if (selectionJournalCanonical_(selectionJournalUnpack_(row[0],"RESERVATION")) === selectionJournalCanonical_(expected)) return;
      }
      if ((state.preparation && [SELECTION_JOURNAL_V1_.plan,SELECTION_JOURNAL_V1_.work].includes(range.name)) || state.application) return;
      selectionJournalFail_("RESERVATION_CONFLICT", "a reserved location contains data; no overwrite was attempted.");
    });
    if (sheet.getRange(range.start,1,range.count,sheet.getLastColumn()).getFormulas().some(row=>row.some(Boolean))) selectionJournalFail_("RESERVATION_CONFLICT", "a reserved location contains a formula.");
    if (range.prefix) {
      const headers = sheet.getRange(1,1,1,sheet.getLastColumn()).getDisplayValues()[0];
      const column = headers.indexOf(range.idHeader);
      if (column < 0 || !Number.isSafeInteger(range.idStart) || range.idStart < 1 || !Number.isSafeInteger(range.idStart+range.count)) selectionJournalFail_("CORRUPT_CONTROL", "reserved ID bounds are invalid.");
      if (range.name === SHEETS.INTERVIEW_SELECTION_DRAWS && `${range.prefix}${String(range.idStart).padStart(5,"0")}` !== state.claim.drawId) selectionJournalFail_("CORRUPT_CONTROL", "reserved draw ID differs from the original claim.");
      if (sheet.getLastRow() > 1) sheet.getRange(2,column+1,sheet.getLastRow()-1,1).getValues().forEach(row => {
        const match = String(row[0]).match(new RegExp(`^${range.prefix}(\\d+)$`));
        if (!state.application && match && Number(match[1]) >= range.idStart && Number(match[1]) < range.idStart+range.count) selectionJournalFail_("RESERVATION_CONFLICT", "a reserved ID was used by another writer.");
      });
    }
  });
}

function selectionJournalReservationSpec_(spec,code) {
    if (!spec || typeof spec !== "object" || Array.isArray(spec)) selectionJournalFail_(code,"invalid reservation sizing.");
    if (Object.keys(spec).sort().join(",") !== "plan,results,waitlist,workUnits" ||
        !Number.isSafeInteger(spec.results) || spec.results < 1 || spec.results > 20000 || spec.plan !== spec.results ||
        !Number.isSafeInteger(spec.waitlist) || spec.waitlist < 0 || spec.waitlist > spec.results ||
        !Number.isSafeInteger(spec.workUnits) || spec.workUnits < 1 || spec.workUnits > 1000) selectionJournalFail_(code, "invalid reservation sizing.");
}

function selectionJournalReserve_(operationId,request) {
  return selectionJournalLocked_((ss,binding) => {
    return selectionJournalReserveUnlocked_(ss,binding,operationId,request);
  });
}

function selectionJournalReserveUnlocked_(ss,binding,operationId,request) {
    const spec = request || {};
    selectionJournalReservationSpec_(spec,"INPUT");
    const sheets = selectionJournalSchema_(ss), state = selectionJournalReadState_(sheets,binding);
    if (!state.claim || state.claim.operationId !== operationId) selectionJournalFail_("IDENTITY_CONFLICT", "the operation does not own this coordinator.");
    selectionJournalMaterializeHeader_(sheets,state.claim);
    if (state.reservation) {
      if (state.reservation.specHash !== selectionJournalHash_(spec)) selectionJournalFail_("RESERVATION_CONFLICT", "the operation already reserved different sizes.");
    } else {
      const definitions = [
        [SHEETS.INTERVIEW_SELECTION_DRAWS,1,"Draw ID","ISD-"],
        [SHEETS.INTERVIEW_SELECTION_RESULTS,spec.results,"Selection Result ID","ISR-"],
        [SHEETS.WAITING_LIST,spec.waitlist,"Waitlist Record ID","WLT-"],
        [SHEETS.AUDIT_LOG,1,"Audit ID","AUD-"],
        [SELECTION_JOURNAL_V1_.plan,spec.plan,"",""],
        [SELECTION_JOURNAL_V1_.work,spec.workUnits+1,"",""]
      ];
      const ranges = definitions.map(([name,count,idHeader,prefix]) => {
        const sheet = ss.getSheetByName(name);
        if (!sheet) selectionJournalFail_("SCHEMA", "a reservation target sheet is missing.");
        const range = {name,sheetId:String(sheet.getSheetId()),start:sheet.getLastRow()+1,count,idHeader,prefix};
        if (sheet.getLastColumn() < 1) selectionJournalFail_("SCHEMA", "a reservation target has no header.");
        range.schemaHash = selectionJournalHash_(sheet.getRange(1,1,1,sheet.getLastColumn()).getDisplayValues()[0]);
        if (prefix) range.idStart = selectionJournalMaximumId_(sheet,idHeader,prefix)+1;
        if (name === SHEETS.INTERVIEW_SELECTION_DRAWS && `${prefix}${String(range.idStart).padStart(5,"0")}` !== state.claim.drawId) selectionJournalFail_("RESERVATION_CONFLICT", "the claimed draw ID was consumed while this module was dormant.");
        return range;
      });
      state.reservation = {operationId,spec,specHash:selectionJournalHash_(spec),ranges};
      selectionJournalValidateReservation_(ss,sheets,state);
      state.generation++;
      selectionJournalWrite_(sheets[SELECTION_JOURNAL_V1_.scope],2,"SCOPE",state);
    }
    selectionJournalValidateReservation_(ss,sheets,state);
    const work = state.reservation.ranges.find(range=>range.name===SELECTION_JOURNAL_V1_.work);
    if (selectionJournalCell_(sheets[SELECTION_JOURNAL_V1_.work],work.start) === "") {
      selectionJournalWrite_(sheets[SELECTION_JOURNAL_V1_.work],work.start,"RESERVATION",{operationId,reservation:state.reservation});
    }
    return {dormant:true,operationId,reservation:state.reservation};
}

// The field mask is versioned and persisted once, never inferred from columns.
const SELECTION_PREPARATION_FIELDS_ = Object.freeze([
  "Current Stage","Interview Selection Status","Interview Selection Method","Interview Selection Draw ID",
  "Interview Selection Rank","Interview Selection Lottery Order","Interview Selection At","Interview Group",
  "Interview Result","Interview Participation","Interview Participation Reason","Interview Participation Updated At",
  "Interview Participation Updated By","Interview Invitation Sent At","Interview Invitation Group","Waitlist Type",
  "Waitlist Status","Waitlist Position","Waitlist Source ID","Waitlist Entered At","Waitlist Email Sent At",
  "Waitlist Promoted At","Waitlist Exit At","Waitlist Exit Reason","Enrollment Seat Status",
  "Enrollment Seat Occupied At","Enrollment Seat Released At","Enrollment Seat Release Reason","Updated At"
]);
const SELECTION_PREPARATION_UNIT_SIZE_ = 100;

// Sheets values are typed. Dates must not become indistinguishable from strings.
function selectionJournalValue_(value) {
  if (Object.prototype.toString.call(value) === "[object Date]") {
    if (!Number.isFinite(value.getTime())) selectionJournalFail_("SOURCE_INVALID","invalid source date.");
    return ["date",value.toISOString()];
  }
  if (typeof value === "string" || typeof value === "boolean" || (typeof value === "number" && Number.isFinite(value))) return [typeof value,value];
  selectionJournalFail_("SOURCE_INVALID","unsupported source cell type.");
}

function selectionJournalValueShape_(value) {
  return Array.isArray(value) && value.length === 2 &&
    ((value[0] === "date" && typeof value[1] === "string" && Number.isFinite(Date.parse(value[1])) && new Date(value[1]).toISOString() === value[1]) ||
     (value[0] === typeof value[1] && ["string","boolean","number"].includes(value[0]) && (value[0] !== "number" || Number.isFinite(value[1]))));
}

// Project decision inputs/managed cells. Coalesce isolated column/short row
// gaps to reduce RPCs; gap cells never enter projections or fingerprints.
function selectionJournalProjection_(ss,name,columns,rowNumbers,verified) {
  const sheet = verified?.sheet || ss.getSheetByName(name);
  if (!sheet || sheet.getLastColumn() < 1) selectionJournalFail_("SCHEMA","a preparation source is missing.");
  const headers = verified?.headers || sheet.getRange(1,1,1,sheet.getLastColumn()).getDisplayValues()[0];
  if (new Set(headers.filter(Boolean)).size !== headers.filter(Boolean).length || columns.some(column=>!headers.includes(column))) selectionJournalFail_("SCHEMA","preparation source columns are missing or duplicated.");
  const count = rowNumbers?rowNumbers.length:Math.max(0,sheet.getLastRow()-1), values = [], formulas = [],runs=[];
  const numbers=rowNumbers || Array.from({length:count},(_,index)=>index+2);
  const maxRows=sheet.getMaxRows();
  numbers.forEach((row,index)=>{if(!Number.isSafeInteger(row)||row<2||row>maxRows||index&&row<=numbers[index-1])selectionJournalFail_("SOURCE_INVALID","projection row identities are invalid.");const last=runs[runs.length-1];if(last&&(row===last.end+1 || row-last.start<2048&&row-last.end<=256)){last.end=row;last.rows.push(row);}else runs.push({start:row,end:row,rows:[row]});});
  const spans=[];
  columns.map((column,index)=>({index,column:headers.indexOf(column)+1})).sort((a,b)=>a.column-b.column).forEach(item=>{
    const last=spans[spans.length-1];
    if (last && item.column<=last.end+2) {last.end=item.column;last.items.push(item);}
    else spans.push({start:item.column,end:item.column,items:[item]});
  });
  spans.forEach(span=>{
    span.items.forEach(item=>{values[item.index]=[];formulas[item.index]=[];});
    runs.forEach(run=>{const range=sheet.getRange(run.start,span.start,run.end-run.start+1,span.end-span.start+1),data=range.getValues(),forms=range.getFormulas();span.items.forEach(item=>{for(const row of run.rows){values[item.index].push(data[row-run.start][item.column-span.start]);formulas[item.index].push(forms[row-run.start][item.column-span.start]);}});});
  });
  const rows = Array.from({length:count},(_,index)=>columns.map((_,col)=>[selectionJournalValue_(values[col][index]),formulas[col][index]]));
  return Object.assign({name,sheetId:String(sheet.getSheetId()),headers,columns,rows},rowNumbers?{rowNumbers}:{});
}

// A fresh global identity/eligibility census detects newly eligible applicants
// and seats. Only relevant rows hydrate the 29-field managed tuple or exam data.
function selectionJournalScopedSource_(ss,claim,owned,preparing) {
  const columns=["Applicant ID","Entry Exam Grade","Applied Grade","Current Stage","Exam Result","Interview Selection Status","Interview Selection Draw ID"];
  if(preparing)["Admissions Cycle","Final Decision","Interview Result","Enrollment Seat Status","Interview Group","Interview Invitation Sent At","Waitlist Type","Waitlist Status","Waitlist Source ID","Waitlist Position"].forEach(field=>{if(!columns.includes(field))columns.push(field);});
  const census=selectionJournalProjection_(ss,SHEETS.APPLICANTS,columns),seen=new Set(),wanted=new Set(owned || []),numbers=[];
  census.rows.forEach((cells,index)=>{
    const plain=column=>cells[columns.indexOf(column)][0][1],id=String(plain("Applicant ID") || "").trim();
    if(!id||seen.has(id))selectionJournalFail_(owned?"APPLICATION_CONFLICT":"SOURCE_INVALID","missing or duplicate normalized Applicant IDs.");seen.add(id);
    const grade=normalizeEntryExamGrade_(plain("Entry Exam Grade")) || normalizeEntryExamGrade_(plain("Applied Grade")),stage=normalizeWorkflowStage_(plain("Current Stage"));
    if(wanted.has(id) || grade===claim.intent.grade && (normalizeUpper_(plain("Exam Result"))===ENTRY_EXAM_RESULTS.PASSED || [STAGES.INTERVIEW,STAGES.FINAL_DECISION,STAGES.COMPLETED].includes(stage) || plain("Interview Selection Draw ID")))numbers.push(index+2);
  });
  const all=["Applicant ID","Admissions Cycle","Entry Exam Grade","Applied Grade","Exam Result","Final Decision",...SELECTION_PREPARATION_FIELDS_],extraColumns=["Applicant ID",...all.filter(field=>!columns.includes(field))];
  const extra=selectionJournalProjection_(ss,SHEETS.APPLICANTS,extraColumns,numbers,{sheet:ss.getSheetByName(SHEETS.APPLICANTS),headers:census.headers});
  if(extra.sheetId!==census.sheetId)selectionJournalFail_("SOURCE_CHANGED","applicant sheet changed during projection.");
  const rows=numbers.map((row,index)=>{if(selectionJournalCanonical_(extra.rows[index][0])!==selectionJournalCanonical_(census.rows[row-2][0]))selectionJournalFail_("SOURCE_CHANGED","applicant row identity changed during projection.");return all.map(field=>columns.includes(field)?census.rows[row-2][columns.indexOf(field)]:extra.rows[index][extraColumns.indexOf(field)]);});
  const apps={name:census.name,sheetId:census.sheetId,headers:census.headers,columns:all,rows,rowNumbers:numbers};
  const ids=new Set(rows.map(row=>String(row[0][0][1]).trim())),index=selectionJournalProjection_(ss,SHEETS.EXAM_RESULTS,["Applicant ID"]),examNumbers=[];
  index.rows.forEach((row,n)=>{if(ids.has(String(row[0][0][1] || "").trim()))examNumbers.push(n+2);});
  const exams=selectionJournalProjection_(ss,SHEETS.EXAM_RESULTS,["Applicant ID","Exam Result ID","Exam Group ID","Exam Score","Exam Result","Entered At"],examNumbers,{sheet:ss.getSheetByName(SHEETS.EXAM_RESULTS),headers:index.headers});
  if(exams.sheetId!==index.sheetId)selectionJournalFail_("SOURCE_CHANGED","exam sheet changed during projection.");
  exams.rows.forEach((row,n)=>{if(selectionJournalCanonical_(row[0])!==selectionJournalCanonical_(index.rows[examNumbers[n]-2][0]))selectionJournalFail_("SOURCE_CHANGED","exam identity changed during projection.");});
  return {apps,exams,census};
}

function selectionJournalPreparationSource_(ss,binding,claim,config,legacy) {
  const grade = validateActiveGrade_(claim.intent.grade), settings = config.gradeSettings[grade] || {};
  const rules = {enrollmentTarget:Number(settings.enrollmentTarget),directPercent:Number(settings.directPercent),interviewInviteBufferPercent:Number(settings.interviewInviteBufferPercent)};
  if (!Object.values(rules).every(Number.isFinite) || selectionJournalCanonical_(rules) !== selectionJournalCanonical_(claim.intent.rules)) selectionJournalFail_("SOURCE_CHANGED","selection configuration differs from the immutable intent.");
  const fields = SELECTION_PREPARATION_FIELDS_;
  const scoped=legacy?null:selectionJournalScopedSource_(ss,claim,null,true);
  const apps = scoped?.apps || selectionJournalProjection_(ss,SHEETS.APPLICANTS,["Applicant ID","Admissions Cycle","Entry Exam Grade","Applied Grade","Exam Result","Final Decision",...fields]);
  const exams = scoped?.exams || selectionJournalProjection_(ss,SHEETS.EXAM_RESULTS,["Applicant ID","Exam Result ID","Exam Group ID","Exam Score","Exam Result","Entered At"]);
  const inputs=legacy?null:{apps:scoped.census,draws:selectionJournalProjection_(ss,SHEETS.INTERVIEW_SELECTION_DRAWS,["Draw ID","Draw Seed","Grade","Round","Status","Eligible Count","Direct Count","Lottery Selected Count","Reserve Count"]),results:selectionJournalProjection_(ss,SHEETS.INTERVIEW_SELECTION_RESULTS,["Selection Result ID","Draw ID","Applicant ID","Grade","Selection Method","Selection Status"]),waits:selectionJournalProjection_(ss,SHEETS.WAITING_LIST,["Waitlist Record ID","Applicant ID","Waitlist Type","Grade","Source ID","Status","Position"])};
  const report=selectionJournalLegacyReport_(ss,binding,100,inputs),preflight=legacy?report:{safe:report.safe,nextRound:{[grade]:report.nextRound[grade] || 1},totals:report.totals};
  const history=legacy?null:Object.fromEntries([['draws','Grade'],['results','Grade'],['waits','Grade']].map(([name,column])=>[name,inputs[name].rows.filter(row=>row[inputs[name].columns.indexOf(column)][0][1]===grade)]));
  if (claim.intent.reset) return selectionJournalResetSource_(ss,binding,claim,Object.assign({apps,exams,preflight},legacy?{}:{history}));
  const sourceHash = selectionJournalHash_(Object.assign({apps,exams,preflight},legacy?{}:{history}));
  return {apps,exams,preflight,sourceHash};
}

function selectionJournalSnapshot_(source,claim) {
  if (claim.intent.reset) return source.frozen;
  if (!source.preflight.safe) selectionJournalFail_("LEGACY_CONFLICT","preparation preflight found unresolved history.");
  if ((source.preflight.nextRound[claim.intent.grade] || 1) !== claim.intent.expectedRound) selectionJournalFail_("STALE_ROUND","round history changed before preparation.");
  const plain = cell=>cell[0][0] === "date" ? new Date(cell[0][1]) : cell[0][1];
  const rows = projection=>projection.rows.map(row=>Object.fromEntries(projection.columns.map((column,index)=>[column,plain(row[index])])));
  const latest = new Map();
  rows(source.exams).forEach((exam,index)=>{
    const id = String(exam["Applicant ID"] || "").trim(); if (!id) return;
    const timestamp = toTimestamp_(exam["Entered At"]), order = timestamp === null ? (source.exams.rowNumbers?.[index] || index+2)-2 : timestamp;
    if (latest.has(id) && latest.get(id).order > order) return;
    // Exactly the legacy latest-on-timestamp, last-on-tie rule.
    latest.set(id,{order,row:source.exams.rowNumbers?.[index] || index+2,exam,source:source.exams.rows[index]});
  });
  const snapshots = [], seen = new Set(); let occupiedSeats = 0;
  rows(source.apps).forEach((app,index)=>{
    const id = String(app["Applicant ID"] || "").trim();
    if (!id || seen.has(id)) selectionJournalFail_("SOURCE_INVALID","blank or duplicate normalized Applicant IDs require review.");
    seen.add(id);
    const stage = normalizeWorkflowStage_(app["Current Stage"]), result = normalizeUpper_(app["Exam Result"]);
    const grade = normalizeEntryExamGrade_(app["Entry Exam Grade"]) || String(app["Entry Exam Grade"] || "").trim();
    const seatGrade = normalizeEntryExamGrade_(app["Entry Exam Grade"]) || normalizeEntryExamGrade_(app["Applied Grade"]);
    const seat = normalizeUpper_(app["Enrollment Seat Status"]);
    // Deliberately preserve the legacy global seat count, including historical
    // OCCUPIED rows. A cycle-specific seat policy requires separate approval.
    if ([STAGES.FINAL_DECISION,STAGES.COMPLETED].includes(stage) && seatGrade === claim.intent.grade) {
      let occupies = seat === ENROLLMENT_SEAT_STATUSES.OCCUPIED;
      if ([ENROLLMENT_SEAT_STATUSES.WAITLISTED,ENROLLMENT_SEAT_STATUSES.RELEASED].includes(seat)) occupies = false;
      else if (!seat) occupies = normalizeUpper_(app["Interview Result"]) === INTERVIEW_RESULTS.PASSED &&
        [FINAL_DECISIONS.PENDING_ENROLLMENT,FINAL_DECISIONS.ACCEPTED].includes(normalizeUpper_(app["Final Decision"]));
      if (occupies) occupiedSeats++;
    }
    if (grade !== claim.intent.grade || !(stage === STAGES.ENTRY_EXAM || result === ENTRY_EXAM_RESULTS.PASSED)) return;
    const status = normalizeUpper_(app["Interview Selection Status"]) || INTERVIEW_SELECTION_STATUSES.PENDING;
    const type = normalizeUpper_(app["Waitlist Type"]), active = normalizeUpper_(app["Waitlist Status"]) === WAITLIST_STATUSES.ACTIVE;
    if ((status === INTERVIEW_SELECTION_STATUSES.RESERVE && stage === STAGES.INTERVIEW_SELECTION && type === WAITLIST_TYPES.INTERVIEW && active) ||
        (stage === STAGES.INTERVIEW && String(app["Interview Selection Draw ID"] || "").trim()) ||
        (stage === STAGES.FINAL_DECISION && type === WAITLIST_TYPES.ENROLLMENT && active)) selectionJournalFail_("NOT_READY","earlier interview or waitlist cases must be resolved first.");
    if (stage !== STAGES.INTERVIEW_SELECTION || result !== ENTRY_EXAM_RESULTS.PASSED || status !== INTERVIEW_SELECTION_STATUSES.PENDING) return;
    const exam = latest.get(id), rawScore = exam && exam.exam["Exam Score"];
    const score = rawScore === "" || rawScore == null ? "" : Number(rawScore);
    if (score === "" || !Number.isFinite(score)) selectionJournalFail_("SOURCE_INVALID","every candidate requires a finite latest exam score.");
    const cells = source.apps.rows[index];
    const row=source.apps.rowNumbers?.[index] || index+2;
    snapshots.push({applicantId:id,row,sourceOrder:row-2,score,sourceHash:selectionJournalHash_(cells),
      eligibility:cells.slice(0,6),before:cells.slice(6),exam:{row:exam.row,cells:exam.source}});
  });
  if (!snapshots.length || snapshots.length > 20000) selectionJournalFail_("SOURCE_INVALID","candidate count is outside the supported preparation bounds.");
  if (Math.max(0,claim.intent.rules.enrollmentTarget-occupiedSeats) < 1) selectionJournalFail_("NOT_READY","all configured enrollment seats are occupied.");
  return {snapshots,occupiedSeats};
}

// Pure SEAT_BUFFER_ROUND_V3 planner. No Google Sheets operations or entropy.
// Stable Array.sort and localeCompare match the legacy implementation exactly.
function selectionJournalLotteryPlan_(snapshots,seed,rules,occupiedSeats) {
  const seen = new Set(); let previous = -1;
  snapshots.forEach(snapshot=>{
    if (!snapshot || typeof snapshot.applicantId !== "string" || !snapshot.applicantId || seen.has(snapshot.applicantId) ||
        !Number.isFinite(snapshot.score) || !Number.isSafeInteger(snapshot.row) || snapshot.row < 2 ||
        !Number.isSafeInteger(snapshot.sourceOrder) || snapshot.sourceOrder <= previous) selectionJournalFail_("CORRUPT_CONTROL","candidate identities, source ordering or scores are invalid.");
    previous = snapshot.sourceOrder; seen.add(snapshot.applicantId);
  });
  const pool = snapshots.map(snapshot=>({snapshot,randomKey:interviewSelectionRandomKey_(seed,snapshot.applicantId)}));
  pool.sort((a,b)=>Number(b.snapshot.score)-Number(a.snapshot.score) || a.randomKey.localeCompare(b.randomKey));
  const eligibleCount = pool.length, remainingSeatNeed = Math.max(0,rules.enrollmentTarget-occupiedSeats);
  const directCount = Math.min(eligibleCount,Math.ceil(remainingSeatNeed*rules.directPercent/100));
  const interviewInviteTarget = Math.min(eligibleCount,Math.ceil(remainingSeatNeed*(100+rules.interviewInviteBufferPercent)/100));
  const lotterySelectedCount = Math.min(Math.max(0,eligibleCount-directCount),Math.max(0,interviewInviteTarget-directCount));
  pool.forEach((item,index)=>{item.rank=index+1;});
  const direct = pool.slice(0,directCount), lotteryPool = pool.slice(directCount).sort((a,b)=>a.randomKey.localeCompare(b.randomKey));
  const decisions = [];
  direct.forEach(item=>decisions.push({applicantId:item.snapshot.applicantId,rank:item.rank,randomKey:item.randomKey,status:"DIRECT_SELECTED",method:"DIRECT_SCORE",nextStage:STAGES.INTERVIEW,lotteryOrder:"",waitlistPosition:""}));
  lotteryPool.forEach((item,index)=>decisions.push({applicantId:item.snapshot.applicantId,rank:item.rank,randomKey:item.randomKey,
    status:index<lotterySelectedCount?"LOTTERY_SELECTED":"RESERVE",method:index<lotterySelectedCount?"LOTTERY":"LOTTERY_RESERVE",
    nextStage:index<lotterySelectedCount?STAGES.INTERVIEW:STAGES.INTERVIEW_SELECTION,lotteryOrder:index+1,
    waitlistPosition:index<lotterySelectedCount?"":index-lotterySelectedCount+1}));
  return {decisions,counts:{eligibleCount,occupiedSeats,remainingSeatNeed,directCount,interviewInviteTarget,lotterySelectedCount,
    reserveCount:eligibleCount-directCount-lotterySelectedCount,totalInvitePercent:remainingSeatNeed>0?Math.round((interviewInviteTarget/remainingSeatNeed)*10000)/100:0}};
}

function selectionJournalPlanRecords_(snapshots,state,occupiedSeats) {
  const claim = state.claim, v = SELECTION_JOURNAL_V1_, ranges = state.reservation.ranges;
  const result = ranges.find(range=>range.name===SHEETS.INTERVIEW_SELECTION_RESULTS), wait = ranges.find(range=>range.name===SHEETS.WAITING_LIST);
  const planned = selectionJournalLotteryPlan_(snapshots,claim.seed,claim.intent.rules,occupiedSeats);
  const decisions = new Map(planned.decisions.map((decision,index)=>[decision.applicantId,{...decision,projectionOrdinal:index,
    resultId:`ISR-${String(result.idStart+index).padStart(5,"0")}`,waitlistId:decision.status==="RESERVE"?`WLT-${String(wait.idStart+decision.waitlistPosition-1).padStart(5,"0")}`:""}]));
  const at = ["date",claim.createdAt], blank = ["string",""];
  const records = snapshots.map((snapshot,index)=>{
    const decision = decisions.get(snapshot.applicantId), reserve = decision.status === "RESERVE", interview = decision.nextStage === STAGES.INTERVIEW;
    const values = [decision.nextStage,decision.status,decision.method,claim.drawId,decision.rank,decision.lotteryOrder,at,"","PENDING",interview?"ACTIVE":"","",
      interview?at:blank,interview?claim.actor:"","","",reserve?"INTERVIEW":"",reserve?"ACTIVE":"",reserve?decision.waitlistPosition:"",reserve?claim.drawId:"",reserve?at:blank,
      "","","","","","","","",at];
    const after = claim.intent.reset ? snapshot.before.map(cell=>[cell[0].slice(),cell[1]]) : values.map(value=>[Array.isArray(value)?value:selectionJournalValue_(value),""]);
    if (claim.intent.reset) {
      const changes={"Current Stage":STAGES.INTERVIEW_SELECTION,"Interview Selection Status":INTERVIEW_SELECTION_STATUSES.PENDING,"Updated At":at};
      ["Interview Selection Method","Interview Selection Draw ID","Interview Selection Rank","Interview Selection Lottery Order","Interview Selection At",...SELECTION_PREPARATION_FIELDS_.slice(15,24)].forEach(field=>{changes[field]="";});
      Object.keys(changes).forEach(field=>{const value=changes[field];after[SELECTION_PREPARATION_FIELDS_.indexOf(field)]=[Array.isArray(value)?value:selectionJournalValue_(value),""];});
    }
    return {operationId:claim.operationId,ordinal:index,snapshot,decision,after};
  });
  const planRange = ranges.find(range=>range.name===v.plan);
  const units = Array.from({length:Math.ceil(records.length/SELECTION_PREPARATION_UNIT_SIZE_)},(_,ordinal)=>{
    const start = ordinal*SELECTION_PREPARATION_UNIT_SIZE_, chunk = records.slice(start,start+SELECTION_PREPARATION_UNIT_SIZE_);
    return {operationId:claim.operationId,ordinal,start:planRange.start+start,count:chunk.length,planHash:selectionJournalHash_(chunk),candidateHash:selectionJournalHash_(chunk.map(record=>record.snapshot))};
  });
  return {records,units,counts:planned.counts};
}

function selectionJournalPreparationShape_(state) {
  const p = state.preparation, d = p && p.descriptor;
  if (!state.claim || !state.reservation || !p || Object.keys(p).sort().join(",") !== "descriptor,seal" || !d ||
      d.version !== 1 || d.operationId !== state.claim.operationId || d.intentHash !== state.claim.intentHash ||
      d.seed !== state.claim.seed || d.at !== state.claim.createdAt || d.unitSize !== SELECTION_PREPARATION_UNIT_SIZE_ ||
      selectionJournalCanonical_(d.fields) !== selectionJournalCanonical_(SELECTION_PREPARATION_FIELDS_) ||
      !Number.isSafeInteger(d.count) || d.count !== state.reservation.spec.plan ||
      !Number.isSafeInteger(d.units) || d.units !== Math.ceil(d.count/d.unitSize) || d.units !== state.reservation.spec.workUnits ||
      !d.counts || !Number.isSafeInteger(d.counts.occupiedSeats) || d.counts.occupiedSeats < 0 || d.counts.reserveCount !== state.reservation.spec.waitlist ||
      ![d.sourceHash,d.candidateHash,d.planHash,d.workHash].every(hash=>typeof hash === "string" && /^[a-f0-9]{64}$/.test(hash)) ||
      d.sourceVersion!==undefined && d.sourceVersion!==2 ||
      (p.seal !== null && typeof p.seal !== "object")) selectionJournalFail_("CORRUPT_CONTROL","preparation descriptor is inconsistent.");
}

function selectionJournalPreparationSeal_(descriptor) {
  const body = {version:1,operationId:descriptor.operationId,descriptorHash:selectionJournalHash_(descriptor),
    candidateHash:descriptor.candidateHash,planHash:descriptor.planHash,workHash:descriptor.workHash,count:descriptor.count};
  return {...body,hash:selectionJournalHash_(body)};
}

function selectionJournalReadPreparation_(sheets,state,retained) {
  const memo=SELECTION_JOURNAL_READ_MEMO_,key=selectionJournalCanonical_([state.claim,state.reservation,state.preparation,Boolean(retained)]);
  if(memo?.has(key))return memo.get(key);
  const v = SELECTION_JOURNAL_V1_, d = state.preparation.descriptor;
  const range = state.reservation.ranges.find(item=>item.name===v.plan), work = state.reservation.ranges.find(item=>item.name===v.work);
  const plan = sheets[v.plan], records = Array(d.count).fill(null), units = Array(d.units).fill(null), seen = new Set();
  if (!retained && plan.getLastRow() > range.start+range.count-1) selectionJournalFail_("CORRUPT_CONTROL","unowned plan records exist.");
  const cells = plan.getRange(range.start,1,range.count,1).getValues();
  if (plan.getRange(range.start,1,range.count,1).getFormulas().some(row=>row[0])) selectionJournalFail_("CORRUPT_CONTROL","plan formulas are not permitted.");
  cells.forEach((row,index)=>{
    if (row[0] === "") return;
    const record = selectionJournalUnpack_(row[0],"PLAN"), snapshot = record.snapshot;
    const validCells = value=>Array.isArray(value) && value.length === SELECTION_PREPARATION_FIELDS_.length && value.every(cell=>Array.isArray(cell) && cell.length===2 && selectionJournalValueShape_(cell[0]) && typeof cell[1]==="string");
    if (record.operationId !== state.claim.operationId || record.ordinal !== index || !snapshot || !validCells(snapshot.before) || !validCells(record.after) ||
        !Array.isArray(snapshot.eligibility) || snapshot.eligibility.length !== 6 || !snapshot.exam || !Array.isArray(snapshot.exam.cells) ||
        snapshot.sourceHash !== selectionJournalHash_([...snapshot.eligibility,...snapshot.before]) || seen.has(snapshot.applicantId)) selectionJournalFail_("CORRUPT_CONTROL","plan ownership, before images or candidate identities disagree.");
    seen.add(snapshot.applicantId); records[index]=record;
  });
  const verifiedWork=memo?.get('work:'+sheets[v.work].getSheetId()),unitValues=verifiedWork?Array.from({length:d.units},(_,index)=>verifiedWork[work.start-1+index] || [""]):sheets[v.work].getRange(work.start+1,1,d.units,1).getValues();
  if(!verifiedWork && sheets[v.work].getRange(work.start+1,1,d.units,1).getFormulas().some(row=>row[0]))selectionJournalFail_("CORRUPT_CONTROL","preparation units cannot be formulas.");
  for (let index=0;index<d.units;index++) {
    const text = unitValues[index][0];
    if (text === "") continue;
    const unit = selectionJournalUnpack_(text,"PREPARATION_UNIT"), start=index*d.unitSize, chunk=records.slice(start,start+d.unitSize);
    const expected = {operationId:state.claim.operationId,ordinal:index,start:range.start+start,count:chunk.length,
      planHash:selectionJournalHash_(chunk),candidateHash:selectionJournalHash_(chunk.map(record=>record && record.snapshot))};
    if (chunk.some(record=>!record) || selectionJournalCanonical_(unit) !== selectionJournalCanonical_(expected)) selectionJournalFail_("CORRUPT_CONTROL","a preparation checkpoint disagrees with its stored records.");
    units[index]=unit;
  }
  if (records.every(Boolean)) {
    const snapshots = records.map(record=>record.snapshot), planned = selectionJournalPlanRecords_(snapshots,state,d.counts.occupiedSeats);
    if (selectionJournalHash_(snapshots) !== d.candidateHash || selectionJournalHash_(records) !== d.planHash ||
        selectionJournalCanonical_(records) !== selectionJournalCanonical_(planned.records) || selectionJournalCanonical_(planned.counts) !== selectionJournalCanonical_(d.counts) ||
        selectionJournalHash_(planned.units) !== d.workHash) selectionJournalFail_("CORRUPT_CONTROL","stored plan does not reproduce the frozen algorithm and manifest.");
  }
  if (state.preparation.seal !== null) {
    if (records.some(record=>!record) || units.some(unit=>!unit) || selectionJournalHash_(units) !== d.workHash ||
        selectionJournalCanonical_(state.preparation.seal) !== selectionJournalCanonical_(selectionJournalPreparationSeal_(d))) selectionJournalFail_("CORRUPT_CONTROL","preparation seal or its complete stored plan is invalid.");
  }
  const verified={records,units};if(memo)memo.set(key,verified);return verified;
}

// Only journal cells are written. maxUnits bounds writes, not total execution
// time: each execution still verifies the plan and fresh relevant sources.
function selectionJournalPrepare_(operationId,options) {
  return selectionJournalLocked_((ss,binding,actor,config)=>{
    const settings = options || {}, maximum = settings.maxUnits == null ? 1 : settings.maxUnits;
    if (Object.keys(settings).some(key=>key!=="maxUnits") || !Number.isSafeInteger(maximum) || maximum<1 || maximum>5) selectionJournalFail_("INPUT","invalid preparation work budget.");
    const v=SELECTION_JOURNAL_V1_, sheets=selectionJournalSchema_(ss);
    let state=selectionJournalReadState_(sheets,binding);
    if (!state.claim || state.claim.operationId !== operationId) selectionJournalFail_("IDENTITY_CONFLICT","the operation does not own this preparation.");
    const response = ()=>({dormant:true,operationId,phase:state.preparation.seal?"PREPARED":"PREPARING",descriptor:state.preparation.descriptor,seal:state.preparation.seal});
    if (state.preparation && state.preparation.seal) return response();
    const legacy=Boolean(state.preparation && !state.preparation.descriptor.sourceVersion);
    const source=selectionJournalPreparationSource_(ss,binding,state.claim,config,legacy);
    if (state.preparation && state.preparation.descriptor.sourceHash !== source.sourceHash) selectionJournalFail_("SOURCE_CHANGED","source inputs changed during preparation; preserve the original plan for review.");
    const frozen=selectionJournalSnapshot_(source,state.claim), computed=selectionJournalLotteryPlan_(frozen.snapshots,state.claim.seed,state.claim.intent.rules,frozen.occupiedSeats);
    const spec={results:frozen.snapshots.length,waitlist:computed.counts.reserveCount,plan:frozen.snapshots.length,workUnits:Math.ceil(frozen.snapshots.length/SELECTION_PREPARATION_UNIT_SIZE_)};
    // Validate capacity and every envelope BEFORE publishing the descriptor.
    selectionJournalReserveUnlocked_(ss,binding,operationId,spec);
    state=selectionJournalReadState_(sheets,binding);
    const planned=selectionJournalPlanRecords_(frozen.snapshots,state,frozen.occupiedSeats);
    const descriptor={version:1,operationId,intentHash:state.claim.intentHash,seed:state.claim.seed,at:state.claim.createdAt,fields:SELECTION_PREPARATION_FIELDS_,
      sourceSchema:[source.apps,source.exams].map(projection=>({name:projection.name,sheetId:projection.sheetId,headerHash:selectionJournalHash_(projection.headers),columns:projection.columns,rows:projection.rows.length})),
      unitSize:SELECTION_PREPARATION_UNIT_SIZE_,count:planned.records.length,units:planned.units.length,sourceHash:source.sourceHash,
      candidateHash:selectionJournalHash_(frozen.snapshots),planHash:selectionJournalHash_(planned.records),workHash:selectionJournalHash_(planned.units),counts:planned.counts};
    if(!legacy)descriptor.sourceVersion=2;
    if (state.claim.intent.reset) descriptor.resetQueue=source.resetQueue;
    planned.records.forEach(record=>selectionJournalPack_("PLAN",record));
    planned.units.forEach(unit=>selectionJournalPack_("PREPARATION_UNIT",unit));
    if (!state.preparation) {
      state.preparation={descriptor,seal:null}; state.generation++;
      selectionJournalPack_("SCOPE",state);
      selectionJournalWrite_(sheets[v.scope],2,"SCOPE",state);
    } else if (selectionJournalCanonical_(descriptor) !== selectionJournalCanonical_(state.preparation.descriptor)) selectionJournalFail_("SOURCE_CHANGED","the frozen preparation manifest changed.");
    const stored=selectionJournalReadPreparation_(sheets,state), range=state.reservation.ranges.find(item=>item.name===v.plan), work=state.reservation.ranges.find(item=>item.name===v.work);
    // Check ALL existing children before filling any blank child. Never repair
    // an unexpected third value or a malformed partial cell automatically.
    stored.records.forEach((record,index)=>{if (record && selectionJournalCanonical_(record)!==selectionJournalCanonical_(planned.records[index])) selectionJournalFail_("CORRUPT_CONTROL","stored preparation records differ from the frozen input.");});
    let processed=0;
    for (let index=0;index<planned.units.length && processed<maximum;index++) {
      if (stored.units[index]) continue;
      const start=index*descriptor.unitSize, end=Math.min(start+descriptor.unitSize,descriptor.count);
      let cursor=start;
      while (cursor<end) {
        if (stored.records[cursor]) {cursor++;continue;}
        const first=cursor;
        while (cursor<end && !stored.records[cursor]) cursor++;
        const expected=planned.records.slice(first,cursor).map(record=>[selectionJournalPack_("PLAN",record)]);
        const target=sheets[v.plan].getRange(range.start+first,1,expected.length,1);
        if(SELECTION_JOURNAL_READ_MEMO_)SELECTION_JOURNAL_READ_MEMO_.clear();target.setValues(expected); SpreadsheetApp.flush();
        if (selectionJournalCanonical_(target.getValues())!==selectionJournalCanonical_(expected) || target.getFormulas().some(row=>row[0])) selectionJournalFail_("WRITE_UNCONFIRMED","a preparation chunk could not be read back exactly.");
      }
      selectionJournalWrite_(sheets[v.work],work.start+1+index,"PREPARATION_UNIT",planned.units[index]);
      processed++;
    }
    const verified=selectionJournalReadPreparation_(sheets,state);
    if (verified.units.every(Boolean)) {
      // No source mutation can be hidden by a successful child write or flush.
      const finalConfig=getAdmissionsConfiguration_();
      selectionJournalBinding_({spreadsheetId:String(ss.getId()),cycleId:String(finalConfig.cycleId || "").trim()},binding);
      const finalSource=selectionJournalPreparationSource_(ss,binding,state.claim,finalConfig,legacy);
      if (finalSource.sourceHash !== descriptor.sourceHash) selectionJournalFail_("SOURCE_CHANGED","source inputs changed before the preparation seal.");
      // Recheck binding/schema, reservation ownership and all persisted children.
      const reread=selectionJournalReadState_(sheets,binding);
      if (selectionJournalCanonical_(reread)!==selectionJournalCanonical_(state)) selectionJournalFail_("CORRUPT_CONTROL","the durable coordinator changed before sealing.");
      state.preparation.seal=selectionJournalPreparationSeal_(descriptor);state.generation++;
      selectionJournalWrite_(sheets[v.scope],2,"SCOPE",state);
      selectionJournalReadState_(sheets,binding);
    }
    return response();
  });
}

// Step 5 remains private/dormant. The OPERATION envelope is the immutable
// publication record once COMMITTED; its mutable coordinator may lag it.
function selectionJournalSummary_(operation) {
  const c=operation.claim,d=operation.preparation.descriptor.counts,r=c.intent.rules;
  if (c.intent.reset) return {success:true,grade:c.intent.grade,drawId:c.drawId,resetCount:d.eligibleCount};
  return {success:true,drawId:c.drawId,round:c.intent.expectedRound,grade:c.intent.grade,enrollmentTarget:r.enrollmentTarget,
    occupiedSeats:d.occupiedSeats,remainingSeatNeed:d.remainingSeatNeed,interviewInviteBufferPercent:r.interviewInviteBufferPercent,
    eligibleCount:d.eligibleCount,directCount:d.directCount,lotterySelectedCount:d.lotterySelectedCount,reserveCount:d.reserveCount,
    waitlistEmailsQueued:0,totalInvited:d.directCount+d.lotterySelectedCount};
}

function selectionJournalCommitShape_(operation,ss) {
  const m=operation.manifest,c=operation.claim,p=operation.preparation;
  selectionJournalClaimShape_(c,c.intent.binding);
  if (c.intent.binding.spreadsheetId!==String(ss.getId()) || operation.phase!=="COMMITTED" || !p?.seal || !operation.source || !m ||
      m.version!==1 || m.operationId!==c.operationId || m.drawId!==c.drawId || m.planHash!==p.descriptor.planHash ||
      m.initiator!==c.actor || typeof m.committedBy!=="string" || !m.committedBy.includes("@") || !Number.isFinite(Date.parse(m.finalizedAt)) ||
      !/^[a-f0-9]{64}$/.test(m.verificationHash) || m.anchorHash!==selectionJournalHash_([c,operation.reservation,p,operation.source]) ||
      selectionJournalCanonical_(p.seal)!==selectionJournalCanonical_(selectionJournalPreparationSeal_(p.descriptor)) ||
      selectionJournalCanonical_(m.summary)!==selectionJournalCanonical_(selectionJournalSummary_(operation))) selectionJournalFail_("CORRUPT_CONTROL","commit manifest identity, seal or summary is inconsistent.");
  const body=Object.assign({},m);delete body.hash;
  if (m.hash!==selectionJournalHash_(body)) selectionJournalFail_("CORRUPT_CONTROL","commit manifest hash is invalid.");
  if (c.intent.reset) {
    const original=selectionJournalFindOperation_(ss,op=>op.claim.operationId===c.intent.reset.operationId);
    if (!original || original.phase!=="COMMITTED" || original.claim.intent.reset || original.manifest.hash!==c.intent.reset.manifestHash || original.claim.drawId!==c.drawId) selectionJournalFail_("CORRUPT_CONTROL","reset commit lost its original finalized lineage.");
  }
  return m;
}

function selectionJournalManifest_(operation,actor,verificationHash) {
  const body={version:1,operationId:operation.claim.operationId,drawId:operation.claim.drawId,planHash:operation.preparation.descriptor.planHash,
    anchorHash:selectionJournalHash_([operation.claim,operation.reservation,operation.preparation,operation.source]),verificationHash,
    initiator:operation.claim.actor,committedBy:actor.email,finalizedAt:new Date().toISOString(),summary:selectionJournalSummary_(operation)};
  return Object.assign(body,{hash:selectionJournalHash_(body)});
}

function selectionJournalFindOperation_(ss,predicate) {
  const sheet=ss.getSheetByName(SELECTION_JOURNAL_V1_.operations);if (!sheet || sheet.getLastRow()<2) return null;
  selectionJournalHeader_(sheet);
  const values=sheet.getRange(2,1,sheet.getLastRow()-1,1).getValues(),forms=sheet.getRange(2,1,values.length,1).getFormulas();
  let found=null;const identities=new Set(),requests=new Set();
  values.forEach((row,index)=>{
    if (row[0]==="") return;
    if (forms[index][0]) selectionJournalFail_("CORRUPT_CONTROL","operation headers cannot be formulas.");
    const op=selectionJournalUnpack_(row[0],"OPERATION");
    if (op.claim && (identities.has(op.claim.operationId) || requests.has(op.claim.intent?.requestKey))) selectionJournalFail_("DUPLICATE_CONTROL","duplicate operation or request identity exists.");
    if (!op.claim || op.claim.operationRow!==index+2) selectionJournalFail_("CORRUPT_CONTROL","operation row identity changed.");
    identities.add(op.claim.operationId);requests.add(op.claim.intent?.requestKey);
    if (predicate(op)) {if(found) selectionJournalFail_("DUPLICATE_CONTROL","more than one operation matches this identity.");found=op;}
  });
  if (found?.phase==="COMMITTED") selectionJournalCommitShape_(found,ss);
  return found;
}

function selectionJournalIdleCommit_(ss,state) {
  const pointer=state.lastCommit,sheet=ss.getSheetByName(SELECTION_JOURNAL_V1_.operations);
  if (!pointer || !sheet || !Number.isSafeInteger(pointer.row) || pointer.row<2 || pointer.row!==sheet.getLastRow()) selectionJournalFail_("CORRUPT_CONTROL","idle coordinator cannot discard unfinished operations.");
  const op=selectionJournalUnpack_(selectionJournalCell_(sheet,pointer.row),"OPERATION"),m=selectionJournalCommitShape_(op,ss);
  if (op.claim.operationRow!==pointer.row || pointer.operationId!==m.operationId || pointer.hash!==m.hash) selectionJournalFail_("CORRUPT_CONTROL","idle commit pointer is invalid.");
  return op;
}

function selectionJournalApplicationShape_(state) {
  const a=state.application;
  if (!state.preparation?.seal || !a || a.version!==1 || a.planHash!==state.preparation.descriptor.planHash ||
      !["APPLYING","VERIFYING"].includes(a.phase) || !Number.isSafeInteger(a.cursor) || a.cursor<0 || a.cursor>state.preparation.descriptor.count || (a.phase==="VERIFYING")!==(a.cursor===state.preparation.descriptor.count) ||
      ![a.inputs,a.draws].every(hash=>typeof hash==="string" && /^[a-f0-9]{64}$/.test(hash))) selectionJournalFail_("CORRUPT_CONTROL","application checkpoint or source descriptor is invalid.");
}

function selectionJournalApplicationSource_(ss,state,records,config) {
  const d=state.preparation.descriptor,c=state.claim,scoped=d.sourceVersion===2?selectionJournalScopedSource_(ss,c,records.map(record=>record.snapshot.applicantId),false):null;
  const projections=d.sourceSchema.map((schema,index)=>{
    const p=scoped?[scoped.apps,scoped.exams][index]:selectionJournalProjection_(ss,schema.name,schema.columns);
    if (p.sheetId!==schema.sheetId || selectionJournalHash_(p.headers)!==schema.headerHash) selectionJournalFail_("SOURCE_CHANGED","frozen source sheet identity or schema changed.");
    return p;
  });
  const apps=projections[0],exams=projections[1],byId=new Map(),planned=new Map(records.map(record=>[record.snapshot.applicantId,record]));
  const same=(a,b)=>selectionJournalCanonical_(a)===selectionJournalCanonical_(b);
  apps.rows.forEach((cells,index)=>{
    const id=String(cells[0][0][1] || "").trim();
    if (!id || byId.has(id)) selectionJournalFail_("APPLICATION_CONFLICT","missing or duplicate Applicant ID.");
    byId.set(id,{row:apps.rowNumbers?.[index] || index+2,cells:cells.slice(6),record:planned.get(id)});
    const record=planned.get(id);
    if (record) cells.slice(6).forEach((cell,field)=>{
      if (!same(cell,record.snapshot.before[field]) && !same(cell,record.after[field])) selectionJournalFail_("APPLICATION_CONFLICT",`third value in ${id}/${d.fields[field]}; no overwrite allowed.`);
      cells[field+6]=record.snapshot.before[field];
    });
  });
  records.forEach(record=>{if(!byId.has(record.snapshot.applicantId)) selectionJournalFail_("APPLICATION_CONFLICT","a frozen applicant is missing.");});
  apps.rows.sort((a,b)=>String(a[0][0][1]).localeCompare(String(b[0][0][1])));
  if(scoped)delete apps.rowNumbers; // Applicants may sort; exam row order is a legacy timestamp fallback.
  const gradeRules=config.gradeSettings[c.intent.grade];
  const rules=gradeRules && {enrollmentTarget:Number(gradeRules.enrollmentTarget),directPercent:Number(gradeRules.directPercent),interviewInviteBufferPercent:Number(gradeRules.interviewInviteBufferPercent)};
  if (!c.intent.reset && (!rules || !same(rules,c.intent.rules))) selectionJournalFail_("SOURCE_CHANGED","frozen selection settings changed.");
  const draws=selectionJournalProjection_(ss,SHEETS.INTERVIEW_SELECTION_DRAWS,scoped?["Draw ID","Grade","Round","Draw Seed","Status","Eligible Count","Direct Count","Lottery Selected Count","Reserve Count"]:["Draw ID","Grade","Round"]);
  const reserved=state.reservation.ranges.find(range=>range.name===SHEETS.INTERVIEW_SELECTION_DRAWS);
  draws.rows=draws.rows.filter((row,index)=>index+2!==reserved.start && row.some(cell=>cell[0][1]!=="") && (!scoped || row[1][0][1]===c.intent.grade));
  const queue=c.intent.reset?selectionJournalResetQueue_(ss,state,records):null;
  const inputs=selectionJournalHash_(Object.assign({apps,exams},queue?{queue:queue.normalized}:{})),drawHash=selectionJournalHash_(draws);
  if (state.application && (inputs!==state.application.inputs || drawHash!==state.application.draws)) selectionJournalFail_("SOURCE_CHANGED","source eligibility, scores, seat state or draw history changed during application.");
  return {inputs,draws:drawHash,byId,queue};
}

function selectionJournalTargets_(ss,state,only) {
  const targets={};
  state.reservation.ranges.filter(range=>range.prefix && (!only || only.includes(range.name))).forEach(range=>{
    const sheet=ss.getSheetByName(range.name);
    if (!sheet || String(sheet.getSheetId())!==range.sheetId || range.start+range.count-1>sheet.getMaxRows()) selectionJournalFail_("RESERVATION_CONFLICT","application target moved or lacks capacity.");
    const headers=sheet.getRange(1,1,1,sheet.getLastColumn()).getDisplayValues()[0];
    if (selectionJournalHash_(headers)!==range.schemaHash) selectionJournalFail_("RESERVATION_CONFLICT","application target schema changed.");
    targets[range.name]={sheet,headers,range,strict:Boolean(state.claim.intent.reset && range.name!==SHEETS.AUDIT_LOG)};
  });
  return targets;
}

function selectionJournalProjectionRecords_(state,records,manifest,original) {
  const c=state.claim,r=c.intent.rules,d=state.preparation.descriptor.counts,at=new Date(c.createdAt);
  if (c.intent.reset) {
    const ref=c.intent.reset,intent=Object.assign({},c.intent);delete intent.reset;delete intent.type;
    const base=Object.assign({},state,{claim:Object.assign({},c,{intent,createdAt:ref.createdAt,actor:ref.actor})});
    const before=selectionJournalProjectionRecords_(base,records,{finalizedAt:ref.finalizedAt,committedBy:ref.committedBy});before[SHEETS.AUDIT_LOG]=[];
    if (original) return before;
    before[SHEETS.INTERVIEW_SELECTION_RESULTS].forEach(item=>{item.values["Selection Status"]="RESET";item.values["Updated At"]=at;});
    before[SHEETS.WAITING_LIST].forEach(item=>Object.assign(item.values,{Status:WAITLIST_STATUSES.EXITED,"Exited At":at,"Exit Reason":"Interview Selection draw reset.","Updated At":at}));
    if (manifest) {
      Object.assign(before[SHEETS.INTERVIEW_SELECTION_DRAWS][0].values,{Status:"RESET","Reset By":c.actor,"Reset At":at,"Updated At":at});
      const audit=state.reservation.ranges.find(range=>range.name===SHEETS.AUDIT_LOG);
      before[SHEETS.AUDIT_LOG]=[{rowOffset:0,values:{"Audit ID":`AUD-${String(audit.idStart).padStart(5,"0")}`,"Applicant ID":"","User Email":manifest.committedBy,Action:"INTERVIEW_SELECTION_DRAW_RESET","Previous Value":c.drawId,"New Value":"RESET",Details:`${c.intent.grade}; ${d.eligibleCount} applicant selection records returned to pending. Original operation ${ref.operationId}; original commit ${ref.manifestHash}; initiated by ${c.actor}.`,Timestamp:new Date(manifest.finalizedAt)}}];
    }
    return before;
  }
  const result=records.map(record=>{const x=record.decision;return {rowOffset:x.projectionOrdinal,values:{"Selection Result ID":x.resultId,"Draw ID":c.drawId,"Applicant ID":record.snapshot.applicantId,"Grade":c.intent.grade,
    "Exam Score":record.snapshot.score,"Rank":x.rank,"Selection Method":x.method,"Selection Status":x.status,"Lottery Order":x.lotteryOrder,"Created At":at,"Promoted At":"","Updated At":at}};});
  const waits=records.filter(record=>record.decision.status==="RESERVE").map(record=>({rowOffset:record.decision.waitlistPosition-1,values:{"Waitlist Record ID":record.decision.waitlistId,"Applicant ID":record.snapshot.applicantId,
    "Waitlist Type":"INTERVIEW","Grade":c.intent.grade,"Position":record.decision.waitlistPosition,"Source ID":c.drawId,"Status":"ACTIVE","Entered At":at,"Email Sent At":"","Promoted At":"","Exited At":"","Exit Reason":"","Updated At":at}}));
  const draw={"Draw ID":c.drawId,"Draw Seed":c.seed,"Grade":c.intent.grade,"Round":c.intent.expectedRound,"Enrollment Target":r.enrollmentTarget,"Occupied Seats At Draw":d.occupiedSeats,
    "Remaining Seats At Draw":d.remainingSeatNeed,"Direct Percent":r.directPercent,"Lottery Overbook Percent":"","Selection Rule Version":c.intent.ruleVersion,"Interview Invite Buffer Percent":r.interviewInviteBufferPercent,
    "Interview Invite Target":d.interviewInviteTarget,"Total Invite Percent":d.totalInvitePercent,"Eligible Count":d.eligibleCount,"Direct Count":d.directCount,"Lottery Selected Count":d.lotterySelectedCount,
    "Reserve Count":d.reserveCount,"Status":manifest?"FINALIZED":"PROVISIONAL","Created By":c.actor,"Created At":at,"Finalized At":manifest?new Date(manifest.finalizedAt):"","Reset By":"","Reset At":"",
    "Notes":`Round ${c.intent.expectedRound}: ${d.occupiedSeats}/${r.enrollmentTarget} seats were occupied, leaving ${d.remainingSeatNeed} seat(s) to fill. Top ${r.directPercent}% of remaining seat need selected directly by Entry Exam score; total Interview invitation target ${100+r.interviewInviteBufferPercent}% of remaining seat need (${r.interviewInviteBufferPercent}% buffer). Applicants still in Entry Exam are intentionally deferred to a later round. Previous finalized draws remain immutable history.`,"Updated At":manifest?new Date(manifest.finalizedAt):at};
  const auditRange=state.reservation.ranges.find(range=>range.name===SHEETS.AUDIT_LOG);
  const audit=manifest?{"Audit ID":`AUD-${String(auditRange.idStart).padStart(5,"0")}`,"Applicant ID":"","User Email":manifest.committedBy,"Action":"INTERVIEW_SELECTION_DRAW_FINALIZED","Previous Value":STAGES.INTERVIEW_SELECTION,"New Value":c.drawId,
    "Details":`${c.intent.grade}; round ${c.intent.expectedRound}; occupied seats ${d.occupiedSeats}/${r.enrollmentTarget}; remaining seat need ${d.remainingSeatNeed}; eligible ${d.eligibleCount}; direct ${d.directCount}; lottery selected ${d.lotterySelectedCount}; interview waiting list ${d.reserveCount}. Initiated by ${c.actor}.`,"Timestamp":new Date(manifest.finalizedAt)}:null;
  return {[SHEETS.INTERVIEW_SELECTION_RESULTS]:result,[SHEETS.WAITING_LIST]:waits,[SHEETS.INTERVIEW_SELECTION_DRAWS]:[{rowOffset:0,values:draw}],
    [SHEETS.AUDIT_LOG]:audit?[{rowOffset:0,values:audit}]:[]};
}

function selectionJournalIdentityCheck_(targets,state,records) {
  const c=state.claim,expected=selectionJournalProjectionRecords_(state,records,null);
  Object.keys(targets).forEach(name=>{
    const target=targets[name],r=target.range,cols=[r.idHeader];
    const plannedByOffset=new Map((expected[name]||[]).map(item=>[item.rowOffset,item]));
    if (name===SHEETS.INTERVIEW_SELECTION_RESULTS) cols.push("Draw ID","Applicant ID");
    if (name===SHEETS.WAITING_LIST) cols.push("Source ID","Applicant ID");
    const p=selectionJournalProjection_(target.sheet.getParent(),name,cols),seen=new Set();
    p.rows.forEach((cells,index)=>{
      const id=String(cells[0][0][1] || ""),number=id.startsWith(r.prefix)?Number(id.slice(r.prefix.length)):NaN;
      const ownId=Number.isSafeInteger(number) && number>=r.idStart && number<r.idStart+r.count;
      const ownDraw=cols.length>1 && String(cells[1][0][1] || "")===c.drawId;
      if (!ownId && !ownDraw) return;
      const row=index+2;
      if (row<r.start || row>=r.start+r.count || (id && seen.has(id)) || cells.some(cell=>cell[1])) selectionJournalFail_("APPLICATION_CONFLICT","duplicate, moved or formula-based projection identity.");
      seen.add(id);
      const planned=plannedByOffset.get(row-r.start);
      if (planned && ((id && id!==planned.values[r.idHeader]) || (cols.length>2 && cells[2][0][1] && cells[2][0][1]!==planned.values["Applicant ID"]))) selectionJournalFail_("APPLICATION_CONFLICT","projection identity belongs to another applicant.");
    });
  });
}

// Compare the complete tuple before constructing any writes. Reserved rows
// permit only blank/planned cells (plus the provisional draw during cleanup).
function selectionJournalProjectionWork_(target,items,beforeItems) {
  if (!items.length) return [];
  const numbers=items.map(item=>target.range.start+item.rowOffset).sort((a,b)=>a-b),projection=selectionJournalProjection_(target.sheet.getParent(),target.sheet.getName(),target.headers,numbers,target);
  const byRow=new Map(numbers.map((row,index)=>[row,projection.rows[index]])),beforeByOffset=new Map((beforeItems || []).map(item=>[item.rowOffset,item.values])),updates=[];
  items.forEach(item=>{
    const cells=byRow.get(target.range.start+item.rowOffset),changes={};
    target.headers.forEach((header,col)=>{
      const after=[selectionJournalValue_(Object.prototype.hasOwnProperty.call(item.values,header)?item.values[header]:""),""],actual=cells[col];
      const before=beforeByOffset.get(item.rowOffset);
      const permitted=before && Object.prototype.hasOwnProperty.call(before,header)?before[header]:"";
      if (selectionJournalCanonical_(actual)===selectionJournalCanonical_(after)) return;
      if (actual[1] || ((actual[0][1]!=="" || target.strict) && selectionJournalCanonical_(actual[0])!==selectionJournalCanonical_(selectionJournalValue_(permitted)))) selectionJournalFail_("APPLICATION_CONFLICT","third value in a reserved projection; no overwrite allowed.");
      changes[header]=Object.prototype.hasOwnProperty.call(item.values,header)?item.values[header]:"";
    });
    if (Object.keys(changes).length) updates.push({row:target.range.start+item.rowOffset,updates:changes});
  });
  return updates;
}

function selectionJournalApplicantWork_(state,records,source) {
  const updates=[];
  records.forEach(record=>{
    const actual=source.byId.get(record.snapshot.applicantId),changes={};
    record.after.forEach((cell,index)=>{if(selectionJournalCanonical_(actual.cells[index])!==selectionJournalCanonical_(cell)) changes[state.preparation.descriptor.fields[index]]=cell[0][0]==="date"?new Date(cell[0][1]):cell[0][1];});
    if (Object.keys(changes).length) updates.push({row:actual.row,updates:changes});
  });
  return updates;
}

function selectionJournalCleanup_(ss,operation) {
  const m=selectionJournalCommitShape_(operation,ss),sheets=selectionJournalSchema_(ss),v=SELECTION_JOURNAL_V1_;
  const current=selectionJournalUnpack_(selectionJournalCell_(sheets[v.scope],2),"SCOPE"),reply={dormant:true,phase:"COMMITTED",operationId:m.operationId,summary:m.summary,manifestHash:m.hash};
  let publication=[SHEETS.INTERVIEW_SELECTION_DRAWS,SHEETS.AUDIT_LOG];
  if (!operation.claim.intent.reset && (current.claim || current.lastCommit?.row!==operation.claim.operationRow)) {
    const descendant=selectionJournalFindOperation_(ss,op=>op.claim.intent.reset?.operationId===operation.claim.operationId);
    if (current.claim?.intent.reset?.manifestHash===m.hash || descendant?.phase==="COMMITTED") publication=[SHEETS.AUDIT_LOG];
  }
  const state={claim:operation.claim,reservation:operation.reservation,preparation:operation.preparation},targets=selectionJournalTargets_(ss,state,publication),after=selectionJournalProjectionRecords_(state,[],m),before=selectionJournalProjectionRecords_(state,[],null);
  const changes=publication.map(name=>({name,updates:selectionJournalProjectionWork_(targets[name],after[name],before[name])}));
  if (changes.some(item=>item.updates.length)) {
    selectionJournalIdentityCheck_(targets,state,[]);
    changes.forEach(item=>{if(item.updates.length) batchUpdateRowsByFields_(targets[item.name].sheet,item.updates,targets[item.name].range);});
    SpreadsheetApp.flush();
    changes.forEach(item=>{if(selectionJournalProjectionWork_(targets[item.name],after[item.name],before[item.name]).length) selectionJournalFail_("WRITE_UNCONFIRMED","committed projection cleanup is incomplete.");});
  }
  if (current.claim?.operationId===operation.claim.operationId) {
    selectionJournalWrite_(sheets[v.scope],2,"SCOPE",{binding:current.binding,generation:current.generation+1,phase:"IDLE",claim:null,reservation:null,
      lastCommit:{row:operation.claim.operationRow,operationId:m.operationId,hash:m.hash}});
    selectionJournalIdleCommit_(ss,selectionJournalUnpack_(selectionJournalCell_(sheets[v.scope],2),"SCOPE"));
  }
  return reply;
}

function selectionJournalApply_(operationId,options) {
  return selectionJournalLocked_((ss,binding,actor,config)=>{
    const settings=options || {},size=settings.batchSize==null?100:settings.batchSize,max=settings.maxBatches==null?1:settings.maxBatches;
    if (typeof operationId!=="string" || Object.keys(settings).some(key=>!["batchSize","maxBatches"].includes(key)) || !Number.isSafeInteger(size) || size<1 || size>100 || !Number.isSafeInteger(max) || max<1 || max>5) selectionJournalFail_("INPUT","invalid application identity or work budget.");
    const known=selectionJournalFindOperation_(ss,op=>op.claim?.operationId===operationId);
    if (known?.phase==="COMMITTED") return selectionJournalCleanup_(ss,known);
    const v=SELECTION_JOURNAL_V1_,sheets=selectionJournalSchema_(ss),state=selectionJournalReadState_(sheets,binding);
    if (!state.claim || state.claim.operationId!==operationId) selectionJournalFail_("IDENTITY_CONFLICT","the operation does not own this application.");
    if (!state.preparation?.seal) selectionJournalFail_("NOT_PREPARED","a verified preparation seal is required before application.");
    const records=selectionJournalReadPreparation_(sheets,state).records;
    if (!state.application) {
      const frozen=selectionJournalPreparationSource_(ss,binding,state.claim,config,!state.preparation.descriptor.sourceVersion);
      if (frozen.sourceHash!==state.preparation.descriptor.sourceHash) selectionJournalFail_("SOURCE_CHANGED","source changed after preparation and before application.");
      const source=selectionJournalApplicationSource_(ss,state,records,config);
      state.application={version:1,planHash:state.preparation.descriptor.planHash,inputs:source.inputs,draws:source.draws,phase:"APPLYING",cursor:0};state.generation++;
      const probe={claim:state.claim,reservation:state.reservation,preparation:state.preparation,source:{inputs:source.inputs,draws:source.draws}};
      selectionJournalPack_("OPERATION",Object.assign({},probe,{phase:"COMMITTED",manifest:selectionJournalManifest_(probe,actor,"0".repeat(64))}));
      selectionJournalWrite_(sheets[v.scope],2,"SCOPE",state);
    }
    let operation={phase:"APPLYING",claim:state.claim,reservation:state.reservation,preparation:state.preparation,source:{inputs:state.application.inputs,draws:state.application.draws}};
    if (!known || known.phase==="PREPARING") selectionJournalWrite_(sheets[v.operations],state.claim.operationRow,"OPERATION",operation);
    else if (selectionJournalCanonical_(known)!==selectionJournalCanonical_(operation)) selectionJournalFail_("CORRUPT_CONTROL","application header changed.");
    const targets=selectionJournalTargets_(ss,state),expected=selectionJournalProjectionRecords_(state,records,null);
    selectionJournalIdentityCheck_(targets,state,records);
    selectionJournalProjectionWork_(targets[SHEETS.AUDIT_LOG],[{rowOffset:0,values:{}}]);
    const response=()=>({dormant:true,operationId,phase:state.application.phase,applied:state.application.cursor,total:records.length});
    const reconcile=state.application.phase==="VERIFYING";
    for(let batch=0;state.application.phase==="APPLYING" && batch<max;batch++) {
      const source=selectionJournalApplicationSource_(ss,state,records,config),chunk=records.slice(state.application.cursor,state.application.cursor+size);
      const applications=selectionJournalApplicantWork_(state,chunk,source),projections=selectionJournalProjectionRecords_(state,chunk,null);
      const before=state.claim.intent.reset?selectionJournalProjectionRecords_(state,chunk,null,true):null;
      const writes=[SHEETS.INTERVIEW_SELECTION_RESULTS,SHEETS.WAITING_LIST,SHEETS.INTERVIEW_SELECTION_DRAWS].map(name=>({name,updates:selectionJournalProjectionWork_(targets[name],projections[name],before?.[name])}));
      const ids=new Set(chunk.map(record=>record.snapshot.applicantId)),queue=source.queue?.updates.filter(item=>ids.has(item.applicantId)) || [];
      if(SELECTION_JOURNAL_READ_MEMO_)SELECTION_JOURNAL_READ_MEMO_.clear();
      if (applications.length) batchUpdateRowsByFields_(ss.getSheetByName(SHEETS.APPLICANTS),applications);
      writes.forEach(item=>{if(item.updates.length) batchUpdateRowsByFields_(targets[item.name].sheet,item.updates,targets[item.name].range);});
      if (queue.length) batchUpdateRowsByFields_(ss.getSheetByName(SHEETS.EMAIL_QUEUE),queue);SpreadsheetApp.flush();
      const reread=selectionJournalApplicationSource_(ss,state,records,config);
      if (selectionJournalApplicantWork_(state,chunk,reread).length || reread.queue?.updates.some(item=>ids.has(item.applicantId)) || writes.some(item=>selectionJournalProjectionWork_(targets[item.name],projections[item.name],before?.[item.name]).length)) selectionJournalFail_("WRITE_UNCONFIRMED","an application batch could not be read back exactly.");
      state.application.cursor+=chunk.length;if(state.application.cursor===records.length)state.application.phase="VERIFYING";
      state.generation++;selectionJournalWrite_(sheets[v.scope],2,"SCOPE",state);
    }
    if (!reconcile || state.application.phase!=="VERIFYING" || state.application.cursor<records.length) return response();
    // Reconciliation reads real data again, including every owned key/tuple.
    const finalConfig=getAdmissionsConfiguration_();
    selectionJournalBinding_({spreadsheetId:String(ss.getId()),cycleId:String(finalConfig.cycleId || "").trim()},binding);
    const source=selectionJournalApplicationSource_(ss,state,records,finalConfig),appMissing=selectionJournalApplicantWork_(state,records,source);
    const before=state.claim.intent.reset?selectionJournalProjectionRecords_(state,records,null,true):null;
    const missing=[SHEETS.INTERVIEW_SELECTION_RESULTS,SHEETS.WAITING_LIST,SHEETS.INTERVIEW_SELECTION_DRAWS].some(name=>selectionJournalProjectionWork_(targets[name],expected[name],before?.[name]).length);
    if (appMissing.length || source.queue?.updates.length || missing) {state.application.cursor=0;state.application.phase="APPLYING";state.generation++;selectionJournalWrite_(sheets[v.scope],2,"SCOPE",state);return response();}
    selectionJournalIdentityCheck_(targets,state,records);
    const manifest=selectionJournalManifest_(operation,actor,selectionJournalHash_({plan:state.application.planHash,source:source.inputs,draws:source.draws,applicants:records.map(record=>[record.snapshot.applicantId,record.after]),projections:expected}));
    operation=Object.assign({},operation,{phase:"COMMITTED",manifest});
    selectionJournalCommitShape_(operation,ss);
    selectionJournalWrite_(sheets[v.operations],state.claim.operationRow,"OPERATION",operation);
    const persisted=selectionJournalUnpack_(selectionJournalCell_(sheets[v.operations],state.claim.operationRow),"OPERATION");selectionJournalCommitShape_(persisted,ss);
    return selectionJournalCleanup_(ss,persisted);
  });
}

// An explicit reset links a completed selection; it never adopts legacy partial
// data or changes that selection's sealed plan/manifest. Public activation waits.
function selectionJournalResetBegin_(request) {
  return selectionJournalLocked_((ss,binding,actor,config)=>{
    const input=request || {};
    if (Object.keys(input).some(key=>!["requestKey","operationId"].includes(key)) || typeof input.requestKey!=="string" || !/^[A-Za-z0-9_-]{8,128}$/.test(input.requestKey) || typeof input.operationId!=="string") selectionJournalFail_("INPUT","reset requires an original operation and stable request identity.");
    const prior=selectionJournalFindOperation_(ss,op=>op.claim.intent.requestKey===input.requestKey);
    if (prior && prior.claim.intent.reset?.operationId!==input.operationId) selectionJournalFail_("IDENTITY_CONFLICT","reset request key was reused for a different action.");
    const completed=selectionJournalFindOperation_(ss,op=>op.phase==="COMMITTED" && op.claim.intent.reset?.operationId===input.operationId);
    if (completed) return {dormant:true,status:"COMMITTED",operationId:completed.claim.operationId,summary:completed.manifest.summary};
    const sheets=selectionJournalSchema_(ss),state=selectionJournalReadState_(sheets,binding);
    if (state.claim) {
      const owns=state.claim.intent.reset?.operationId===input.operationId && state.claim.intent.requestKey===input.requestKey;
      if (owns) selectionJournalMaterializeHeader_(sheets,state.claim);
      return Object.assign({dormant:true,status:owns?"EXISTING":"BUSY"},state.claim);
    }
    const original=selectionJournalFindOperation_(ss,op=>op.claim.operationId===input.operationId);
    if (!original || original.phase!=="COMMITTED" || original.claim.intent.reset) selectionJournalFail_("RESET_NOT_READY","reset requires an intact committed selection, not partial or legacy data.");
    selectionJournalBinding_(original.claim.intent.binding,binding);validateActiveGrade_(original.claim.intent.grade);
    const ref={operationId:original.claim.operationId,manifestHash:original.manifest.hash,createdAt:original.claim.createdAt,actor:original.claim.actor,finalizedAt:original.manifest.finalizedAt,committedBy:original.manifest.committedBy};
    const intent=Object.assign({},original.claim.intent,{type:"RESET",reset:ref,requestKey:input.requestKey});
    // Validate all reset preconditions before claiming, allocating or writing.
    selectionJournalPreparationSource_(ss,binding,{intent,drawId:original.claim.drawId},config);
    const claim={intent,intentHash:selectionJournalHash_(intent),operationId:`SEL-${Utilities.getUuid()}`,seed:original.claim.seed,actor:actor.email,createdAt:new Date().toISOString(),generation:state.generation+1,operationRow:sheets[SELECTION_JOURNAL_V1_.operations].getLastRow()+1,drawId:original.claim.drawId};
    selectionJournalClaimShape_(claim,binding);
    if (claim.operationRow>sheets[SELECTION_JOURNAL_V1_.operations].getMaxRows()) selectionJournalFail_("CAPACITY","reset operation journal needs explicit expansion.");
    const ranges=original.reservation.ranges.map(item=>{
      const range=Object.assign({},item),sheet=ss.getSheetByName(range.name);
      if ([SHEETS.AUDIT_LOG,SELECTION_JOURNAL_V1_.plan,SELECTION_JOURNAL_V1_.work].includes(range.name)) {range.start=sheet.getLastRow()+1;if(range.prefix)range.idStart=selectionJournalMaximumId_(sheet,range.idHeader,range.prefix)+1;}
      return range;
    });
    const reservation={operationId:claim.operationId,spec:original.reservation.spec,specHash:original.reservation.specHash,ranges};
    const claimed={binding,generation:claim.generation,phase:"CLAIMED",claim,reservation};
    selectionJournalValidateReservation_(ss,sheets,claimed);selectionJournalPack_("OPERATION",{phase:"PREPARING",claim});
    selectionJournalWrite_(sheets[SELECTION_JOURNAL_V1_.scope],2,"SCOPE",claimed);
    selectionJournalMaterializeHeader_(sheets,claim);selectionJournalReserveUnlocked_(ss,binding,claim.operationId,reservation.spec);
    return Object.assign({dormant:true,status:"CREATED"},claim);
  });
}

function selectionJournalResetSource_(ss,binding,claim,source) {
  const original=selectionJournalFindOperation_(ss,op=>op.claim.operationId===claim.intent.reset.operationId);
  if (!original || original.phase!=="COMMITTED" || original.claim.intent.reset || original.manifest.hash!==claim.intent.reset.manifestHash || original.claim.drawId!==claim.drawId) selectionJournalFail_("RESET_NOT_READY","original selection lineage is missing or changed.");
  selectionJournalBinding_(original.claim.intent.binding,binding);
  const records=selectionJournalReadPreparation_(selectionJournalSchema_(ss),original,true).records;
  const draws=selectionJournalProjection_(ss,SHEETS.INTERVIEW_SELECTION_DRAWS,["Draw ID","Grade","Round","Status"]);
  const latest=draws.rows.filter(row=>row[1][0][1]===claim.intent.grade).pop();
  if (!latest || latest[0][0][1]!==claim.drawId || latest[2][0][1]!==claim.intent.expectedRound || latest[3][0][1]!=="FINALIZED" || !source.preflight.safe) selectionJournalFail_("RESET_NOT_READY","only the latest complete finalized round may be reset.");
  const byId=new Map();source.apps.rows.forEach((cells,index)=>{const id=String(cells[0][0][1] || "").trim();if(!id || byId.has(id))selectionJournalFail_("RESET_NOT_READY","missing or duplicate applicants prevent reset.");byId.set(id,{cells,row:source.apps.rowNumbers?.[index] || index+2});});
  const frozen=records.map(record=>{
    const actual=byId.get(record.snapshot.applicantId);
    if (!actual || selectionJournalCanonical_(actual.cells)!==selectionJournalCanonical_([...record.snapshot.eligibility,...record.after])) selectionJournalFail_("RESET_NOT_READY","applicant progressed, received communication, or no longer matches its committed selection.");
    const cells=actual.cells,before=cells.slice(6);
    return {snapshot:Object.assign({},record.snapshot,{row:actual.row,eligibility:cells.slice(0,6),before,sourceHash:selectionJournalHash_(cells),queue:[]})};
  });
  const targets=selectionJournalTargets_(ss,original),expected=selectionJournalProjectionRecords_(original,records,original.manifest);
  selectionJournalIdentityCheck_(targets,original,records);
  for(const name of [SHEETS.INTERVIEW_SELECTION_DRAWS,SHEETS.INTERVIEW_SELECTION_RESULTS,SHEETS.WAITING_LIST])if(selectionJournalProjectionWork_(targets[name],expected[name]).length) selectionJournalFail_("RESET_NOT_READY","original selection projections are incomplete or progressed.");
  const queue=selectionJournalResetQueue_(ss,{claim},frozen,true);
  return Object.assign(source,{sourceHash:selectionJournalHash_({source,queue:queue.normalized}),resetQueue:queue.schema,frozen:{snapshots:frozen.map(record=>record.snapshot),occupiedSeats:original.preparation.descriptor.counts.occupiedSeats}});
}

const SELECTION_RESET_QUEUE_FIELDS_ = Object.freeze(["Queue ID","Applicant ID","Email Type","Exam Group ID","Status","Error Message","Sent At","Attempts","Last Attempt At"]);
const SELECTION_RESET_QUEUE_REASON_ = "Interview Selection draw was reset before waiting-list email delivery.";
function selectionJournalResetQueue_(ss,state,records,capture) {
  const ids=new Set(records.map(record=>record.snapshot.applicantId));
  const history=selectionJournalProjection_(ss,SHEETS.INTERVIEW_RECORDS,["Applicant ID"]);
  if (history.rows.some(row=>ids.has(String(row[0][0][1] || "").trim()))) selectionJournalFail_("RESET_NOT_READY","applicants with Interview records cannot be reset.");
  const sheet=ss.getSheetByName(SHEETS.EMAIL_QUEUE),projection=sheet?selectionJournalProjection_(ss,SHEETS.EMAIL_QUEUE,SELECTION_RESET_QUEUE_FIELDS_):null;
  const schema=projection?{sheetId:projection.sheetId,headerHash:selectionJournalHash_(projection.headers)}:null;
  if (!capture && selectionJournalCanonical_(schema)!==selectionJournalCanonical_(state.preparation.descriptor.resetQueue)) selectionJournalFail_("SOURCE_CHANGED","reset queue schema changed.");
  const planned=new Map(),byApplicant=new Map(records.map(record=>[record.snapshot.applicantId,record])),counts=new Map(),normalized=[],updates=[];
  if (!capture) records.forEach(record=>(record.snapshot.queue || []).forEach(item=>{if(planned.has(item.id))selectionJournalFail_("CORRUPT_CONTROL","duplicate frozen queue identity.");planned.set(item.id,item.cells);}));
  const expectedIds=new Set(planned.keys());(projection?.rows || []).forEach(cells=>{const id=String(cells[0][0][1] || "");counts.set(id,(counts.get(id)||0)+1);});
  const after=cells=>cells.map((cell,index)=>normalizeUpper_(cells[4][0][1])!==EMAIL_QUEUE_STATUSES.QUEUED?cell:index===4?[["string",EMAIL_QUEUE_STATUSES.SKIPPED],""]:index===5?[["string",SELECTION_RESET_QUEUE_REASON_],""]:cell);
  (projection?.rows || []).forEach((cells,index)=>{
    const value=n=>String(cells[n][0][1] || ""),id=value(0),app=value(1).trim();
    const owned=ids.has(app) && normalizeUpper_(value(2))==="WAITLIST_INTERVIEW" && value(3).trim()===state.claim.drawId;
    if (id && counts.get(id)>1 && (owned || expectedIds.has(id))) selectionJournalFail_("APPLICATION_CONFLICT","duplicate reset queue identity.");
    if (!owned) {if(expectedIds.has(id))selectionJournalFail_("APPLICATION_CONFLICT","frozen queue identity moved to another workflow.");return;}
    if (!id || id!==id.trim() || cells.some(cell=>cell[1]) || value(6) || Number(value(7))!==0 || cells[8][0][1]!=="" || [EMAIL_QUEUE_STATUSES.SENT,EMAIL_QUEUE_STATUSES.PROCESSING].includes(normalizeUpper_(value(4)))) selectionJournalFail_("RESET_NOT_READY","sent, attempted, processing or ambiguous queue history prevents reset.");
    if (capture) {byApplicant.get(app).snapshot.queue.push({id,cells});normalized.push(cells);return;}
    const before=planned.get(id);if(!before)selectionJournalFail_("SOURCE_CHANGED","a new waiting-list delivery appeared during reset.");
    const wanted=after(before),changes={};
    cells.forEach((cell,col)=>{
      const actual=selectionJournalCanonical_(cell);
      if(actual!==selectionJournalCanonical_(before[col]) && actual!==selectionJournalCanonical_(wanted[col]))selectionJournalFail_("APPLICATION_CONFLICT","third value in a frozen queue record.");
      if(actual!==selectionJournalCanonical_(wanted[col]))changes[SELECTION_RESET_QUEUE_FIELDS_[col]]=wanted[col][0][1];
    });
    if(Object.keys(changes).length)updates.push({row:index+2,applicantId:app,updates:changes});normalized.push(before);planned.delete(id);
  });
  if (!capture && planned.size) selectionJournalFail_("APPLICATION_CONFLICT","a frozen queue record is missing.");
  normalized.sort((a,b)=>String(a[0][0][1]).localeCompare(String(b[0][0][1])));
  return {schema,normalized:{schema,rows:normalized},updates};
}
