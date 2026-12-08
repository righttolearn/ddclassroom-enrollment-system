const SHEETS = Object.freeze({
  RESPONSES: "Pre-application Responses",
  APPLICANTS: "Applicants",
  ASSIGNMENTS: "Assignments",
  REVIEWS: "Reviews",
  EMAIL_TEMPLATES: "Email Templates",
  EMAIL_LOG: "Email Log",
  EMAIL_QUEUE: "Email Queue",
  AUDIT_LOG: "Audit Log",
  USERS: "Users",
  SETTINGS: "Settings",
  REVIEW_BATCHES: "Review Batches",
  FORM_FIELD_MAP: "Form Field Map",
  EXAM_GROUPS: "Exam Groups",
  EXAM_RESULTS: "Exam Results",
  EXAM_SIMULATIONS: "Exam Simulation Responses",
  ENTRY_EXAM_TEMPLATES: "Entry Exam Templates",
  INTERVIEW_GROUPS: "Interview Groups",
  INTERVIEW_RECORDS: "Interview Records",
  INTERVIEW_SELECTION_DRAWS: "Interview Selection Draws",
  INTERVIEW_SELECTION_RESULTS: "Interview Selection Results",
  COHORTS: "Enrollment Cohorts",
  WAITING_LIST: "Waiting List",
  INTAKES: "Intakes",
  NOTIFICATIONS: "Notifications"
});

const SCHEDULED_BACKUP_HANDLER = "runScheduledBackup_";
const SCHEDULED_BACKUP_FOLDER_PROPERTY = "SCHEDULED_BACKUP_FOLDER_ID";
const SCHEDULED_BACKUP_NAME_MARK = " - Scheduled Backup ";
const SCHEDULED_BACKUP_KEEP = 14;
// Read notifications older than this are removed by the daily run; unread ones always stay.
const NOTIFICATION_READ_KEEP_DAYS = 7;
// Google Drive folders chosen in Settings, one per kind of file the system makes or uses.
const DRIVE_FOLDER_KINDS = Object.freeze([
  { key:"QUIZZES", setting:"DRIVE_FOLDER_QUIZZES", label:"Entry Exam quizzes" },
  { key:"TEMPLATES", setting:"DRIVE_FOLDER_TEMPLATES", label:"Entry Exam templates" },
  { key:"BACKUPS", setting:"DRIVE_FOLDER_BACKUPS", label:"Backups" },
  { key:"FORMS", setting:"DRIVE_FOLDER_FORMS", label:"Forms" }
]);
const SCHEDULED_BACKUP_HOUR = 2;

const AUDIT_ID_HEADER = "Audit ID";
const AUDIT_CHECKPOINT_PROPERTY = "AUDIT_ID_CHECKPOINT_V1";
const AUDIT_CHECKPOINT_FULL_READ_EVERY = 500;

const CACHE = Object.freeze({
  USERS: "DD_ADMISSIONS_USERS_V1",
  SETTINGS: "DD_ADMISSIONS_SETTINGS_V1",
  EMAIL_TEMPLATES: "DD_ADMISSIONS_EMAIL_TEMPLATES_V2",
  FORM_FIELD_MAP: "DD_ADMISSIONS_FORM_FIELD_MAP_V1",
  REVIEW_BATCHES: "DD_ADMISSIONS_REVIEW_BATCHES_V1"
});

// Short-lived operational caches (for row/schema lookups).
const CACHE_TTL_SECONDS = 300;
// Configuration changes are explicitly invalidated by onEdit/admin save paths,
// so keeping them warm longer avoids cold-cache delays in reviewer actions.
const CONFIG_CACHE_TTL_SECONDS = 1800;
const HEADER_CACHE_TTL_SECONDS = 1800;
const SCHEMA_READY_TTL_SECONDS = 3600;
const HEADER_CACHE_PREFIX = "DD_SHEET_HEADERS_V1_";
const ADMISSIONS_SCHEDULING_TIME_ZONE = "America/Edmonton";
const SYSTEM_VERSION = "2026.11-golive-v1";
const DEFAULT_ADMISSIONS_YEAR = "2027";
const DEFAULT_ACTIVE_GRADES = Object.freeze(["Grade 7", "Grade 11"]);
const DEFAULT_GRADE_SETTINGS = Object.freeze({
  enrollmentTarget: 100,
  directPercent: 50,
  interviewInviteBufferPercent: 25
});

// Execution-local only. Never use CacheService for an authoritative fence.
let SELECTION_FENCE_MEMO_ = null;

const STAGES = Object.freeze({
  PRE_APPLICATION_REVIEW: "PRE_APPLICATION_REVIEW",
  INVITED: "INVITED",
  ENTRY_EXAM: "ENTRY_EXAM",
  INTERVIEW_SELECTION: "INTERVIEW_SELECTION",
  INTERVIEW: "INTERVIEW",
  FINAL_DECISION: "FINAL_DECISION",
  COMPLETED: "COMPLETED"
});

const PREAPP_DECISIONS = Object.freeze({
  PENDING: "PENDING",
  APPROVED: "APPROVED",
  INELIGIBLE: "INELIGIBLE",
  NEEDS_REVIEW: "NEEDS_REVIEW"
});

const GIBBON_STATUSES = Object.freeze({
  VERIFIED: "VERIFIED",
  ACTION_REQUIRED: "ACTION_REQUIRED",
  NEEDS_REVIEW: "NEEDS_REVIEW",
  INELIGIBLE: "INELIGIBLE"
});

// Settings key holding the action-required reasons saved in Settings (JSON); the list below is the built-in default.
const ACTION_REASONS_SETTING = "GIBBON_ACTION_REASONS_JSON";
const GIBBON_ACTION_REASONS = Object.freeze({
  INFORMATION_MISMATCH: "Information does not match",
  MISSING_DOCUMENTS: "Missing documents",
  INCORRECT_DOCUMENTS: "Incorrect / unreadable documents",
  INCOMPLETE_APPLICATION: "Incomplete application",
  OTHER: "Other correction required"
});

const EMAIL_STATUSES = Object.freeze({
  SENDING: "SENDING",
  SUCCESS: "SUCCESS",
  FAILED: "FAILED"
});

const EMAIL_QUEUE_STATUSES = Object.freeze({
  QUEUED: "QUEUED",
  PROCESSING: "PROCESSING",
  SENT: "SENT",
  SKIPPED: "SKIPPED",
  FAILED: "FAILED"
});

const EMAIL_QUEUE_BATCH_SIZE = 15;
const EMAIL_QUEUE_MAX_ATTEMPTS = 3;
const COC_FORM_PROPERTY = "COC_ACCEPTANCE_FORM_ID";
const COC_FORM_TITLES = Object.freeze({
  CODE:"Student unique code | کُد یکتای شاگرد",
  PARENT_NAME:"Parent or guardian full name | نام کامل والدین یا سرپرست",
  RELATIONSHIP:"Relationship to the student | نسبت با شاگرد",
  AGREE:"Acceptance | تأیید"
});
const COC_FORM_AGREE_CHOICE = "I have read the Code of Conduct and agree to it. | اصول رفتاری را مطالعه نموده و با آن موافقم.";
const EMAIL_RECONCILE_TYPES = Object.freeze(["ENTRY_EXAM", "INTERVIEW", "CODE_OF_CONDUCT", "WAITLIST_INTERVIEW", "WAITLIST_ENROLLMENT"]);
const EMAIL_RECONCILE_WAIT_MS = 10 * 60 * 1000;
const INTERVIEW_DRAW_IN_PROGRESS = "IN_PROGRESS";
const INTERVIEW_DRAW_INTERRUPTED_NOTE = "Interrupted draw undone; the next draw reuses this seed.";
// Leaves room for the slowest email to finish inside the 6-minute execution limit.
const EMAIL_QUEUE_RUN_BUDGET_MS = 4 * 60 * 1000;
const EMAIL_QUEUE_WORKER_HANDLER = "processEmailQueueWorker_";
const EMAIL_QUEUE_LEGACY_WORKER_HANDLER = "processEmailQueueWorker";
const EMAIL_QUEUE_RETRY_DELAY_MS = 60 * 1000;
const SUBMISSION_LOCK_WAIT_MS = 2 * 60 * 1000;
const SUBMISSION_PENDING_PREFIX = "SUBMISSION_PENDING_";
const SUBMISSION_REPAIR_HANDLER = "processMissedSubmissions_";
const SUBMISSION_REPAIR_DELAY_MS = 60 * 1000;
// Leaves room for the lock wait inside the 6-minute execution limit.
const SUBMISSION_REPAIR_BUDGET_MS = 4.5 * 60 * 1000; // stays inside Google's 6-minute limit; a stopped run is picked up by the safety run
const SUBMISSION_REPAIR_MAX_ATTEMPTS = 5;
// A repair run that Google stops at its 6-minute limit is picked up again after this (scheduled at the start of each run).
const SUBMISSION_REPAIR_SAFETY_DELAY_MS = 8 * 60 * 1000;
// A queued backlog of at least this many rows (for example a Form just connected) is imported in batches of this size.
const SUBMISSION_BULK_MIN_ROWS = 20;
const SUBMISSION_BULK_BATCH = 200;
const EMAIL_QUEUE_QUOTA_RECHECK_MS = 60 * 60 * 1000;

const ENTRY_EXAM_RESULTS = Object.freeze({
  PENDING: "PENDING",
  PASSED: "PASSED",
  DID_NOT_PASS: "DID_NOT_PASS",
  ABSENT: "ABSENT"
});

const ENTRY_EXAM_SIMULATION_OUTCOMES = Object.freeze({
  VALID_PASS: "VALID_PASS",
  VALID_FAIL: "VALID_FAIL",
  IDENTITY_MISMATCH: "IDENTITY_MISMATCH",
  PENDING_GRADING: "PENDING_GRADING"
});

const ENTRY_EXAM_SIMULATION_MODES = Object.freeze({
  INTERNAL_TEST: "INTERNAL_TEST",
  QUIZ_BACKED_TEST: "QUIZ_BACKED_TEST"
});

const INTERVIEW_RESULTS = Object.freeze({
  PENDING: "PENDING",
  PASSED: "PASSED",
  DID_NOT_PASS: "DID_NOT_PASS",
  ABSENT: "ABSENT",
  RESCHEDULED: "RESCHEDULED"
});

const INTERVIEW_SELECTION_STATUSES = Object.freeze({
  PENDING: "PENDING",
  DIRECT_SELECTED: "DIRECT_SELECTED",
  LOTTERY_SELECTED: "LOTTERY_SELECTED",
  RESERVE: "RESERVE",
  PROMOTED: "PROMOTED"
});

const INTERVIEW_SELECTION_METHODS = Object.freeze({
  DIRECT_SCORE: "DIRECT_SCORE",
  LOTTERY: "LOTTERY",
  LOTTERY_RESERVE: "LOTTERY_RESERVE",
  RESERVE_PROMOTION: "RESERVE_PROMOTION"
});

const INTERVIEW_ATTENDANCE = Object.freeze({
  PENDING: "PENDING",
  PRESENT: "PRESENT",
  ABSENT: "ABSENT",
  RESCHEDULED: "RESCHEDULED"
});

const INTERVIEW_PARTICIPATION = Object.freeze({
  ACTIVE: "ACTIVE",
  CLOSED: "CLOSED",
  // Legacy values are retained only so older test/history rows remain readable.
  DECLINED: "DECLINED",
  WITHDRAWN: "WITHDRAWN",
  NO_SHOW_CLOSED: "NO_SHOW_CLOSED"
});

const FINAL_DECISIONS = Object.freeze({
  PENDING_ENROLLMENT: "PENDING_ENROLLMENT",
  WAITLISTED: "WAITLISTED",
  ACCEPTED: "ACCEPTED",
  NOT_SELECTED: "NOT_SELECTED",
  CLOSED: "CLOSED",
  WITHDRAWN: "WITHDRAWN"
});

const WAITLIST_TYPES = Object.freeze({
  INTERVIEW: "INTERVIEW",
  ENROLLMENT: "ENROLLMENT"
});

const WAITLIST_STATUSES = Object.freeze({
  ACTIVE: "ACTIVE",
  PROMOTED: "PROMOTED",
  EXITED: "EXITED"
});

const ENROLLMENT_SEAT_STATUSES = Object.freeze({
  OCCUPIED: "OCCUPIED",
  WAITLISTED: "WAITLISTED",
  RELEASED: "RELEASED"
});

const INTERVIEW_SCHEMA_CACHE_KEY = "DD_INTERVIEW_SCHEMA_READY_V13_MULTIROUND_REVIEWER";

const REQUIRED_FORM_FIELD_KEYS = Object.freeze([
  "TIMESTAMP",
  "EMAIL",
  "FULL_NAME",
  "APPLIED_GRADE"
]);
