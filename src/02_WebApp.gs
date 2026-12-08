

// ============================================================================
// WEB APP ENTRY / AUTHORIZATION
// ============================================================================

function doGet() {
  let user;
  try {
    user = getCurrentUserRecord_();
  } catch (err) {
    if (!err || err.message !== MAINTENANCE_MESSAGE) throw err;
    return HtmlService
      .createHtmlOutput(`<h2>Under maintenance</h2><p>${MAINTENANCE_MESSAGE}</p>`)
      .setTitle("Under maintenance");
  }

  if (!user) {
    return HtmlService
      .createHtmlOutput(`
        <h2>Access Denied</h2>
        <p>Your account is not authorized to use the DD Classroom Admissions Management System.</p>
      `)
      .setTitle("Access Denied");
  }

  if (user.role === "ADMIN" || user.role === "SUPER_ADMIN") {
    return HtmlService
      .createHtmlOutputFromFile("Index")
      .addMetaTag("viewport", "width=device-width, initial-scale=1")
      .setTitle(`${getAdmissionsConfiguration_().cycleName} – DD Classroom Admissions`);
  }

  if (user.role === "REVIEWER") {
    return HtmlService
      .createHtmlOutputFromFile("Reviewer")
      .addMetaTag("viewport", "width=device-width, initial-scale=1")
      .setTitle(`${getAdmissionsConfiguration_().cycleName} – DD Classroom Admissions Review`);
  }

  return HtmlService
    .createHtmlOutput("Access Denied")
    .setTitle("Access Denied");
}


function getCurrentUserEmail_() {
  const email = Session.getActiveUser().getEmail();

  if (!email) {
    throw new Error(
      "Your Google account could not be identified. Please sign in with your authorized organization account."
    );
  }

  return normalizeEmail_(email);
}


function getCurrentUserRecord_() {
  const email = getCurrentUserEmail_();
  const user = getUserByEmail_(email);
  // Maintenance Mode: only Super Admins keep access.
  if (user && user.role !== "SUPER_ADMIN" && isMaintenanceMode_()) throw new Error(MAINTENANCE_MESSAGE);
  return user;
}

// System Settings: Maintenance Mode (ON/OFF) and Email Delivery (ON/PAUSED), kept in the Settings sheet.
const MAINTENANCE_MESSAGE = "DD Classroom Admissions is closed for maintenance. Please try again later.";

// Blank means the default. Unreadable Settings or an unknown value fails safe: maintenance on, email paused.
function systemModeSetting_(key) {
  try { return normalizeUpper_(getSetting_(key)); } catch (_) { return null; }
}

function isMaintenanceMode_() {
  return !["", "OFF"].includes(systemModeSetting_("MAINTENANCE_MODE"));
}

function isEmailDeliveryPaused_() {
  return isMaintenanceMode_() || !["", "ON"].includes(systemModeSetting_("EMAIL_DELIVERY"));
}

// Every outgoing email passes here first.
function assertEmailDeliveryAllowed_() {
  if (!isEmailDeliveryPaused_()) return;
  throw new Error(isMaintenanceMode_()
    ? "Outgoing email is paused while maintenance mode is on."
    : "Outgoing email is paused in System Settings. Queued emails are kept and send when Email Delivery is turned back on.");
}

function getSystemModeSettings_() {
  return {
    maintenanceMode:isMaintenanceMode_() ? "ON" : "OFF",
    emailDelivery:["", "ON"].includes(systemModeSetting_("EMAIL_DELIVERY")) ? "ON" : "PAUSED"
  };
}

function saveSystemModeSettings(payload) {
  const superAdmin = requireRole_("SUPER_ADMIN");
  const maintenanceMode = normalizeUpper_(payload && payload.maintenanceMode);
  const emailDelivery = normalizeUpper_(payload && payload.emailDelivery);
  if (!["ON","OFF"].includes(maintenanceMode) || !["ON","PAUSED"].includes(emailDelivery)) {
    throw new Error("Choose a valid Maintenance Mode and Email Delivery setting.");
  }
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) throw new Error("System Settings are being updated. Please try again.");
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const auditSheet = requireSheet_(ss, SHEETS.AUDIT_LOG);
    const before = getSystemModeSettings_();
    if (before.maintenanceMode !== maintenanceMode || before.emailDelivery !== emailDelivery) {
      setSettingValues_({ MAINTENANCE_MODE:maintenanceMode, EMAIL_DELIVERY:emailDelivery });
    }
    const after = getSystemModeSettings_();
    // One audit row per change: a retry only adds a row that is missing.
    const logged = lastSystemModeAudit_(auditSheet);
    if (logged !== JSON.stringify(after)) {
      appendAuditLog_(auditSheet, "", superAdmin.email, "SYSTEM_MODE_CHANGED",
        logged || JSON.stringify(before), JSON.stringify(after), "Maintenance Mode and Email Delivery");
    }

    // Restart the work that waited while paused.
    if (!isMaintenanceMode_() &&
        Object.keys(PropertiesService.getScriptProperties().getProperties()).some(key => key.startsWith(SUBMISSION_PENDING_PREFIX))) {
      ensureSubmissionRepairScheduled_();
    }
    const queueSheet = ss.getSheetByName(SHEETS.EMAIL_QUEUE);
    if (!isEmailDeliveryPaused_() && queueSheet && getQueuedEmailQueueRows_(queueSheet).length) {
      ensureEmailQueueWorkerScheduled_(EMAIL_QUEUE_RETRY_DELAY_MS);
    }
    return after;
  } finally {
    lock.releaseLock();
  }
}

function lastSystemModeAudit_(sheet) {
  const headerInfo = getSheetHeaderMap_(sheet), count = sheet.getLastRow() - 1;
  if (count < 1 || headerInfo.map["Action"] == null) return "";
  const cells = sheet.getRange(2, headerInfo.map["Action"] + 1, count, 1)
    .createTextFinder("SYSTEM_MODE_CHANGED").matchEntireCell(true).findAll();
  return cells.length ? String(getRowObject_(sheet, cells[cells.length - 1].getRow())["New Value"] || "") : "";
}


function getUserByEmail_(email) {
  const normalizedEmail = normalizeEmail_(email);

  return getUsers_().find(user =>
    user.email === normalizedEmail && user.active === "YES"
  ) || null;
}


function getUsers_() {
  return getCachedJson_(CACHE.USERS, () => {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const sheet = requireSheet_(ss, SHEETS.USERS);

    if (sheet.getLastRow() < 2) return [];

    const headerInfo = getSheetHeaderMap_(sheet);
    const data = sheet
      .getRange(2, 1, sheet.getLastRow() - 1, headerInfo.headers.length)
      .getDisplayValues();

    const emailIndex = requireHeaderIndex_(headerInfo, "User Email");
    const nameIndex = requireHeaderIndex_(headerInfo, "Full Name");
    const roleIndex = requireHeaderIndex_(headerInfo, "Role");
    const activeIndex = requireHeaderIndex_(headerInfo, "Active");

    return data
      .filter(row => row[emailIndex])
      .map(row => ({
        email: normalizeEmail_(row[emailIndex]),
        fullName: (row[nameIndex] || "").toString().trim(),
        role: (row[roleIndex] || "").toString().trim().toUpperCase(),
        active: (row[activeIndex] || "").toString().trim().toUpperCase()
      }));
  }, CONFIG_CACHE_TTL_SECONDS);
}


function getActiveReviewers_() {
  return getUsers_()
    .filter(user => user.role === "REVIEWER" && user.active === "YES")
    .map(user => ({
      email: user.email,
      name: user.fullName
    }));
}


function getReviewerUsers_() {
  return getUsers_()
    .filter(user => user.role === "REVIEWER")
    .map(user => ({
      email: user.email,
      name: user.fullName,
      active: user.active === "YES" ? "YES" : "NO"
    }));
}


function findUserRowByEmail_(sheet, email) {
  const normalizedEmail = normalizeEmail_(email);
  if (!normalizedEmail || sheet.getLastRow() < 2) return null;

  const headerInfo = getSheetHeaderMap_(sheet);
  const emailIndex = requireHeaderIndex_(headerInfo, "User Email");
  const values = sheet
    .getRange(2, emailIndex + 1, sheet.getLastRow() - 1, 1)
    .getDisplayValues()
    .flat();

  const offset = values.findIndex(value => normalizeEmail_(value) === normalizedEmail);
  return offset >= 0 ? offset + 2 : null;
}


function saveReviewerUser(reviewerData) {
  const admin = requireRole_("ADMIN");
  const data = reviewerData || {};
  const email = normalizeEmail_(data.email);
  const fullName = (data.fullName || "").toString().trim();
  const active = normalizeUpper_(data.active) === "NO" ? "NO" : "YES";

  if (!email || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
    throw new Error("Enter a valid reviewer email address.");
  }
  if (!fullName) {
    throw new Error("Enter the reviewer full name.");
  }

  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const usersSheet = requireSheet_(ss, SHEETS.USERS);
  const auditSheet = requireSheet_(ss, SHEETS.AUDIT_LOG);
  const lock = LockService.getScriptLock();

  if (!lock.tryLock(30000)) {
    throw new Error("Reviewer management is currently being updated. Please try again.");
  }

  try {
    const row = findUserRowByEmail_(usersSheet, email);
    const now = new Date();

    if (row) {
      const existing = getRowObject_(usersSheet, row);
      const existingRole = normalizeUpper_(existing["Role"]);
      if (existingRole === "ADMIN" || existingRole === "SUPER_ADMIN") {
        throw new Error("This email belongs to an administrator and cannot be converted to a reviewer.");
      }

      updateRowFields_(usersSheet, row, {
        "Full Name": fullName,
        "Role": "REVIEWER",
        "Active": active,
        "Updated At": now
      });

      CacheService.getScriptCache().remove(CACHE.USERS);
      appendAuditLog_(
        auditSheet,
        "",
        admin.email,
        "REVIEWER_UPDATED",
        `${existing["Full Name"] || ""}; ${existingRole || "REVIEWER"}; ${normalizeUpper_(existing["Active"]) || "NO"}`,
        `${fullName}; REVIEWER; ${active}`,
        `Reviewer ${email} updated from the Admin Overview.`
      );

      return { success: true, created: false, email, fullName, active };
    }

    if (active === "YES") queueReviewerWelcomeEmail_(ss, email, admin.email);
    appendRecordByHeaders_(usersSheet, {
      "User Email": email,
      "Full Name": fullName,
      "Role": "REVIEWER",
      "Active": active,
      "Created At": now,
      "Updated At": now
    });

    CacheService.getScriptCache().remove(CACHE.USERS);
    appendAuditLog_(
      auditSheet,
      "",
      admin.email,
      "REVIEWER_CREATED",
      "",
      email,
      `${fullName}; REVIEWER; ${active}`
    );

    return { success: true, created: true, email, fullName, active };
  } finally {
    lock.releaseLock();
  }
}


function requireRole_(requiredRole) {
  const user = getCurrentUserRecord_();
  const required = normalizeUpper_(requiredRole);
  const actual = user ? normalizeUpper_(user.role) : "";
  const allowed =
    (required === "ADMIN" && (actual === "ADMIN" || actual === "SUPER_ADMIN")) ||
    (required === "SUPER_ADMIN" && actual === "SUPER_ADMIN") ||
    (required === "REVIEWER" && actual === "REVIEWER");

  if (!user || !allowed) {
    throw new Error(`You are not authorized to perform this action as ${requiredRole}.`);
  }

  return user;
}

function hasActiveSuperAdmin_() {
  return getUsers_().some(user => user.role === "SUPER_ADMIN" && user.active === "YES");
}

function ensureSuperAdminBootstrap_() {
  const current = requireRole_("ADMIN");
  if (current.role === "SUPER_ADMIN") return current;

  const lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) {
    throw new Error("System Settings are currently being initialized. Please try again.");
  }

  try {
    // Re-read the Users sheet while holding the lock so two Admins cannot both
    // bootstrap themselves as the first Super Admin at the same time.
    CacheService.getScriptCache().remove(CACHE.USERS);
    const refreshed = getUserByEmail_(current.email);
    if (!refreshed) throw new Error("Your administrator user record could not be found.");
    if (refreshed.role === "SUPER_ADMIN") return refreshed;
    if (hasActiveSuperAdmin_()) {
      throw new Error("Only a Super Admin can open System Settings.");
    }

    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const usersSheet = requireSheet_(ss, SHEETS.USERS);
    const row = findUserRowByEmail_(usersSheet, current.email);
    if (!row) throw new Error("Your administrator user record could not be found.");

    updateRowFields_(usersSheet, row, {
      "Role":"SUPER_ADMIN",
      "Updated At":new Date()
    });
    CacheService.getScriptCache().remove(CACHE.USERS);
    appendAuditLog_(
      requireSheet_(ss, SHEETS.AUDIT_LOG),
      "",
      current.email,
      "SUPER_ADMIN_BOOTSTRAPPED",
      "ADMIN",
      "SUPER_ADMIN",
      "No active Super Admin existed, so the current administrator was promoted during the Settings upgrade."
    );
    return getUserByEmail_(current.email);
  } finally {
    lock.releaseLock();
  }
}
