

// ============================================================================
// EMAIL TEMPLATES / EMAIL LOG
// ============================================================================

function getEmailTemplate_(templateId) {
  const normalizedId = (templateId || "").toString().trim();

  // Performance: normal reviewer actions should read the cached templates
  // directly. Only run the schema/default repair path when the requested
  // template is actually missing.
  let templates = getEmailTemplates_();
  let template = templates.find(item =>
    item.templateId === normalizedId && item.active === "YES"
  );

  if (!template) {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const created = ensureManagedSystemEmailTemplateRow_(ss, normalizedId);
    if (created) {
      CacheService.getScriptCache().remove(CACHE.EMAIL_TEMPLATES);
      templates = getEmailTemplates_();
      template = templates.find(item =>
        item.templateId === normalizedId && item.active === "YES"
      );
    }
  }

  if (!template) {
    throw new Error(`Active email template ${normalizedId} was not found.`);
  }

  if (!template.subject || !template.body) {
    throw new Error(
      `Email template ${normalizedId} is missing its subject or body.`
    );
  }

  return template;
}


function getEmailTemplates_() {
  return getCachedJson_(CACHE.EMAIL_TEMPLATES, () => {
    const ss = SpreadsheetApp.getActiveSpreadsheet();

    // Reviewer/email-delivery fast path: schema repair and bilingual default
    // maintenance belong to the Admin Email Templates workflow. Performing
    // those checks here made every cold-cache preview/send unnecessarily scan
    // all managed templates multiple times.
    const sheet = requireSheet_(ss, SHEETS.EMAIL_TEMPLATES);

    if (sheet.getLastRow() < 2) return [];

    const headerInfo = getSheetHeaderMap_(sheet);
    const data = sheet
      .getRange(2, 1, sheet.getLastRow() - 1, headerInfo.headers.length)
      .getDisplayValues();

    const idIndex = requireHeaderIndex_(headerInfo, "Template ID");
    const nameIndex = requireHeaderIndex_(headerInfo, "Template Name");
    const typeIndex = requireHeaderIndex_(headerInfo, "Email Type");
    const subjectIndex = requireHeaderIndex_(headerInfo, "Subject");
    const bodyIndex = requireHeaderIndex_(headerInfo, "Body");
    const subjectDariIndex = requireHeaderIndex_(headerInfo, "Subject Dari");
    const bodyDariIndex = requireHeaderIndex_(headerInfo, "Body Dari");
    const activeIndex = requireHeaderIndex_(headerInfo, "Active");

    return data
      .filter(row => row[idIndex])
      .map(row => ({
        templateId: (row[idIndex] || "").toString().trim(),
        templateName: (row[nameIndex] || "").toString().trim(),
        emailType: normalizeUpper_(row[typeIndex]),
        subject: (row[subjectIndex] || "").toString(),
        body: (row[bodyIndex] || "").toString(),
        subjectDari: (row[subjectDariIndex] || "").toString(),
        bodyDari: (row[bodyDariIndex] || "").toString(),
        active: normalizeUpper_(row[activeIndex])
      }));
  }, CONFIG_CACHE_TTL_SECONDS);
}



function getSystemEmailTemplateDefinitions_() {
  return {
    "TPL-REVIEWER-WELCOME": {
      templateId:"TPL-REVIEWER-WELCOME", templateName:"Welcome (Reviewers and Admins)", emailType:"REVIEWER_WELCOME",
      variables:["name","role","dashboardLink","email"],
      subject:"Welcome to DD Classroom Admissions",
      body:["<p>Dear {{name}},</p>","<p>You have been added to the DD Classroom Admissions system with the role <strong>{{role}}</strong>.</p>","<p><strong>Your dashboard:</strong> <a href=\"{{dashboardLink}}\">{{dashboardLink}}</a></p>","<p><strong>How to sign in:</strong> open the dashboard link and sign in with your Google account <strong>{{email}}</strong>. Only this account has access. If you are signed in to another Google account, switch accounts first.</p>","<p>DD Classroom never sends passwords by email. If you did not expect this message, please contact the admissions team.</p>","<p>DD Classroom Admissions</p>"].join(""),
      subjectDari:"به سیستم پذیرش DD Classroom خوش آمدید",
      bodyDari:["<p>محترم/محترمه {{name}}،</p>","<p>شما با نقش <strong>{{role}}</strong> به سیستم پذیرش DD Classroom اضافه شده‌اید.</p>","<p><strong>داشبورد شما:</strong> <a href=\"{{dashboardLink}}\">{{dashboardLink}}</a></p>","<p><strong>طریقه ورود:</strong> لینک داشبورد را باز کنید و با حساب گوگل خود <strong>{{email}}</strong> وارد شوید. تنها همین حساب اجازه دسترسی دارد. اگر با حساب گوگل دیگری وارد شده‌اید، ابتدا حساب خود را تغییر دهید.</p>","<p>DD Classroom هرگز رمز عبور را از طریق ایمیل ارسال نمی‌کند. اگر انتظار دریافت این پیام را نداشتید، لطفاً با تیم پذیرش تماس بگیرید.</p>","<p>تیم پذیرش DD Classroom</p>"].join("")
    },
    "TPL-INVITATION": {
      templateId:"TPL-INVITATION", templateName:"Application Invitation", emailType:"INVITATION",
      variables:["name","code","applicantId","gibbonLink"],
      subject:"DD Classroom Application Invitation",
      body:["<p>Dear {{name}},</p>","<p>Your DD Classroom pre-application has been approved and you are invited to continue the application process.</p>","<p><strong>Your unique application code:</strong> {{code}}</p>","<p>Applicant ID: <strong>{{applicantId}}</strong></p>","<p><a href=\"{{gibbonLink}}\">Continue your application</a></p>","<p>Please keep your unique code safe. You will need it during the admissions process.</p>","<p>Thank you,<br>DD Classroom Admissions Team</p>"].join(""),
      subjectDari:"دعوت‌نامه ادامه روند درخواست شمولیت DD Classroom",
      bodyDari:["<p>محترم/محترمه {{name}}،</p>","<p>درخواست ابتدایی شما برای DD Classroom تأیید شده است و از شما دعوت می‌شود تا روند درخواست شمولیت را ادامه دهید.</p>","<p><strong>کُد یکتای درخواست شما:</strong> {{code}}</p>","<p>شناسه متقاضی: <strong>{{applicantId}}</strong></p>","<p><a href=\"{{gibbonLink}}\">ادامه درخواست</a></p>","<p>لطفاً کُد یکتای خود را محفوظ نگه دارید. در مراحل بعدی روند پذیرش به آن نیاز خواهید داشت.</p>","<p>با سپاس،<br>تیم پذیرش DD Classroom</p>"].join("")
    },
    "TPL-GIBBON-ACTION": {
      templateId:"TPL-GIBBON-ACTION", templateName:"Application Action Required", emailType:"GIBBON_ACTION_REQUIRED",
      variables:["name","applicantId","reason","notes"],
      subject:"Action Required – DD Classroom Application",
      body:["<p>Dear {{name}},</p>","<p>We reviewed your DD Classroom application and some information requires your attention.</p>","<p><strong>Reason:</strong> {{reason}}</p>","<p><strong>Reviewer notes:</strong><br>{{notes}}</p>","<p>Applicant ID: <strong>{{applicantId}}</strong></p>","<p>Please correct the requested information and submit the updated application.</p>","<p>Thank you,<br>DD Classroom Admissions Team</p>"].join(""),
      subjectDari:"اقدام لازم – درخواست DD Classroom",
      bodyDari:["<p>محترم/محترمه {{name}}،</p>","<p>درخواست شما برای DD Classroom بررسی شد و برخی معلومات نیاز به اصلاح یا توجه شما دارد.</p>","<p><strong>دلیل:</strong> {{reason}}</p>","<p><strong>یادداشت بررسی‌کننده:</strong><br>{{notes}}</p>","<p>شناسه متقاضی: <strong>{{applicantId}}</strong></p>","<p>لطفاً معلومات خواسته‌شده را اصلاح نموده و درخواست به‌روزشده را دوباره ارسال کنید.</p>","<p>با سپاس،<br>تیم پذیرش DD Classroom</p>"].join("")
    },
    "TPL-ENTRY-EXAM": {
      templateId:"TPL-ENTRY-EXAM", templateName:"Entry Exam Invitation", emailType:"ENTRY_EXAM",
      variables:["name","applicantId","entryExamGrade","entryExamGradeDari","examGroup","examDate","startTime","endTime","afghanistanDate","afghanistanSolarHijriDate","afghanistanSolarHijriDateDari","afghanistanStartTime","afghanistanEndTime","meetLink","quizLink","examLink","examAccessEmail"],
      subject:"DD Classroom Entry Exam Invitation – {{afghanistanDate}}",
      body:["<p>Dear {{name}},</p>","<p>You have been invited to take the DD Classroom entry exam for <strong>{{entryExamGrade}}</strong>.</p>","<p><strong>Exam group:</strong> {{examGroup}}</p>","<p><strong>Exam date (Afghanistan):</strong> {{afghanistanDate}}<br>","<strong>Hijri Shamsi:</strong> {{afghanistanSolarHijriDate}}<br>","<strong>Time (Afghanistan):</strong> {{afghanistanStartTime}} – {{afghanistanEndTime}}</p>","<p><strong>Google Meet:</strong><br><a href=\"{{meetLink}}\">{{meetLink}}</a></p>","<p><strong>Entry Exam quiz:</strong><br><a href=\"{{quizLink}}\">Open Entry Exam Quiz</a></p>","<p>Please open the quiz while signed in with <strong>{{examAccessEmail}}</strong>.</p>","<p><strong>Important:</strong> When the quiz opens, please enter the unique application code you received earlier. Your signed-in email address and unique code will be used together to verify your exam submission.</p>","<p>Please join the Meet on time. The quiz will remain closed until the exam reviewer opens it.</p>","<p>Thank you,<br>DD Classroom Admissions Team</p>"].join(""),
      subjectDari:"دعوت‌نامه امتحان ورودی DD Classroom – {{afghanistanSolarHijriDateDari}}",
      bodyDari:["<p>محترم/محترمه {{name}}،</p>","<p>از شما دعوت شده است تا در امتحان ورودی DD Classroom برای <strong>{{entryExamGradeDari}}</strong> اشتراک کنید.</p>","<p><strong>گروپ امتحان:</strong> {{examGroup}}</p>","<p><strong>تاریخ امتحان به وقت افغانستان:</strong> {{afghanistanDate}}<br>","<strong>تاریخ هجری شمسی:</strong> {{afghanistanSolarHijriDateDari}}<br>","<strong>زمان به وقت افغانستان:</strong> {{afghanistanStartTime}} – {{afghanistanEndTime}}</p>","<p><strong>گوگل میت:</strong><br><a href=\"{{meetLink}}\">{{meetLink}}</a></p>","<p><strong>فورم امتحان ورودی:</strong><br><a href=\"{{quizLink}}\">باز کردن امتحان ورودی</a></p>","<p>لطفاً فورم امتحان را با حساب <strong>{{examAccessEmail}}</strong> باز کنید.</p>","<p><strong>مهم:</strong> هنگام باز شدن امتحان، کُد یکتای درخواست خود را وارد کنید. آدرس ایمیل حساب واردشده و کُد یکتا برای تأیید پاسخ امتحان شما استفاده می‌شود.</p>","<p>لطفاً به موقع وارد جلسه گوگل میت شوید. فورم امتحان تا زمانی که بررسی‌کننده آن را باز نکند، بسته خواهد ماند.</p>","<p>با سپاس،<br>تیم پذیرش DD Classroom</p>"].join("")
    },
    "TPL-INTERVIEW": {
      templateId:"TPL-INTERVIEW", templateName:"Interview Invitation", emailType:"INTERVIEW",
      variables:["name","applicantId","interviewGroup","afghanistanDate","afghanistanSolarHijriDate","afghanistanSolarHijriDateDari","afghanistanStartTime","afghanistanEndTime","meetLink"],
      subject:"DD Classroom Interview Invitation – {{afghanistanDate}}",
      body:["<p>Dear {{name}},</p>","<p>You have been invited to a DD Classroom admissions interview.</p>","<p><strong>Interview group:</strong> {{interviewGroup}}</p>","<p><strong>Date (Afghanistan):</strong> {{afghanistanDate}}<br>","<strong>Hijri Shamsi:</strong> {{afghanistanSolarHijriDate}}<br>","<strong>Time (Afghanistan):</strong> {{afghanistanStartTime}} – {{afghanistanEndTime}}</p>","<p><strong>Google Meet:</strong><br><a href=\"{{meetLink}}\">{{meetLink}}</a></p>","<p>Please join the meeting on time and use your full name when joining.</p>","<p>Thank you,<br>DD Classroom Admissions Team</p>"].join(""),
      subjectDari:"دعوت‌نامه مصاحبه DD Classroom – {{afghanistanSolarHijriDateDari}}",
      bodyDari:["<p>محترم/محترمه {{name}}،</p>","<p>از شما دعوت شده است تا در مصاحبه پذیرش DD Classroom اشتراک کنید.</p>","<p><strong>گروپ مصاحبه:</strong> {{interviewGroup}}</p>","<p><strong>تاریخ به وقت افغانستان:</strong> {{afghanistanDate}}<br>","<strong>تاریخ هجری شمسی:</strong> {{afghanistanSolarHijriDateDari}}<br>","<strong>زمان به وقت افغانستان:</strong> {{afghanistanStartTime}} – {{afghanistanEndTime}}</p>","<p><strong>گوگل میت:</strong><br><a href=\"{{meetLink}}\">{{meetLink}}</a></p>","<p>لطفاً به موقع وارد جلسه شوید و هنگام ورود از نام کامل خود استفاده کنید.</p>","<p>با سپاس،<br>تیم پذیرش DD Classroom</p>"].join("")
    },
    "TPL-CODE-OF-CONDUCT": {
      templateId:"TPL-CODE-OF-CONDUCT", templateName:"Code of Conduct", emailType:"CODE_OF_CONDUCT",
      variables:["name","cohortName","codeOfConductFileName","acceptanceFormLink"],
      subject:"Congratulations – You Have Been Accepted to DD Classroom – {{cohortName}}",
      body:["<p>Dear {{name}},</p>","<p>Congratulations! You have been accepted to DD Classroom.</p>","<p>Your assigned cohort is <strong>{{cohortName}}</strong>.</p>","<p>The DD Classroom Code of Conduct is attached to this email. Please read it carefully and keep this email for your records.</p>","<p>Please ask your parent or guardian to read it and confirm using this form: <a href=\"{{acceptanceFormLink}}\">Code of Conduct Acceptance Form</a></p>","<p>Thank you,<br>DD Classroom Admissions Team</p>"].join(""),
      subjectDari:"تبریک – شما در DD Classroom پذیرفته شدید – {{cohortName}}",
      bodyDari:["<p>محترم/محترمه {{name}}،</p>","<p>تبریک! شما در DD Classroom پذیرفته شده‌اید.</p>","<p>گروپ درسی تعیین‌شده برای شما <strong>{{cohortName}}</strong> است.</p>","<p>فایل اصول رفتاری DD Classroom به این ایمیل ضمیمه شده است. لطفاً آن را با دقت مطالعه نموده و این ایمیل را برای سوابق خود نگه دارید.</p>","<p>لطفاً از والدین یا سرپرست خود بخواهید آن را مطالعه نموده و از طریق این فورم تأیید کنند: <a href=\"{{acceptanceFormLink}}\">فورم تأیید اصول رفتاری</a></p>","<p>با سپاس،<br>تیم پذیرش DD Classroom</p>"].join("")
    },
    "TPL-WITHDRAWAL": {
      templateId:"TPL-WITHDRAWAL", templateName:"Withdrawal Notice", emailType:"WITHDRAWAL",
      variables:["name","applicantId","statusText","statusTextDari"],
      subject:"DD Classroom – Update to Your Enrollment",
      body:["<p>Dear {{name}},</p>","<p>We are writing to let you know that you {{statusText}}.</p>","<p>If you think this is a mistake or you have questions, please reply to this email.</p>","<p>Thank you,<br>DD Classroom Admissions Team</p>"].join(""),
      subjectDari:"DD Classroom – تغییر در وضعیت ثبت‌نام شما",
      bodyDari:["<p>محترم/محترمه {{name}}،</p>","<p>به اطلاع شما می‌رسانیم که شما {{statusTextDari}}.</p>","<p>اگر فکر می‌کنید اشتباهی رخ داده یا سوالی دارید، لطفاً به این ایمیل پاسخ دهید.</p>","<p>با سپاس،<br>تیم پذیرش DD Classroom</p>"].join("")
    },
    "TPL-WAITLIST-INTERVIEW": {
      templateId:"TPL-WAITLIST-INTERVIEW", templateName:"Interview Waiting List", emailType:"WAITLIST_INTERVIEW",
      variables:["name","grade","gradeDari","waitlistPosition"],
      subject:"DD Classroom Admissions – Interview Waiting List",
      body:["<p>Dear {{name}},</p>","<p>You have successfully passed the DD Classroom Entry Exam.</p>","<p>Because the number of applicants is higher than the number of available Interview places, your application has been placed on the <strong>Interview Waiting List</strong> for {{grade}}.</p>","<p>If an Interview place becomes available, the admissions team will contact you with the next steps.</p>","<p>Please keep an eye on your email. Being placed on the waiting list does not guarantee an Interview place.</p>","<p>Thank you,<br>DD Classroom Admissions Team</p>"].join(""),
      subjectDari:"پذیرش DD Classroom – فهرست انتظار مصاحبه",
      bodyDari:["<p>محترم/محترمه {{name}}،</p>","<p>شما امتحان ورودی DD Classroom را با موفقیت سپری کرده‌اید.</p>","<p>به دلیل بیشتر بودن تعداد متقاضیان از ظرفیت موجود مصاحبه، درخواست شما برای {{gradeDari}} در <strong>فهرست انتظار مصاحبه</strong> قرار گرفته است.</p>","<p>اگر جای مصاحبه باز شود، تیم پذیرش در مورد مراحل بعدی با شما تماس خواهد گرفت.</p>","<p>لطفاً ایمیل خود را مرتب بررسی کنید. قرار گرفتن در فهرست انتظار به معنی تضمین دعوت به مصاحبه نیست.</p>","<p>با سپاس،<br>تیم پذیرش DD Classroom</p>"].join("")
    },
    "TPL-WAITLIST-ENROLLMENT": {
      templateId:"TPL-WAITLIST-ENROLLMENT", templateName:"Enrollment Waiting List", emailType:"WAITLIST_ENROLLMENT",
      variables:["name","grade","gradeDari","waitlistPosition"],
      subject:"DD Classroom Admissions – Enrollment Waiting List",
      body:["<p>Dear {{name}},</p>","<p>You have successfully passed the DD Classroom admissions Interview.</p>","<p>All currently available enrollment seats for {{grade}} are occupied, so your application has been placed on the <strong>Enrollment Waiting List</strong>.</p>","<p>If a seat becomes available because another selected student withdraws, declines, or leaves, the admissions team may contact you to continue the enrollment process.</p>","<p>Please keep an eye on your email. Being placed on the waiting list does not guarantee enrollment.</p>","<p>Thank you,<br>DD Classroom Admissions Team</p>"].join(""),
      subjectDari:"پذیرش DD Classroom – فهرست انتظار ثبت‌نام",
      bodyDari:["<p>محترم/محترمه {{name}}،</p>","<p>شما مصاحبه پذیرش DD Classroom را با موفقیت سپری کرده‌اید.</p>","<p>در حال حاضر تمام ظرفیت ثبت‌نام برای {{gradeDari}} تکمیل است؛ بنابراین درخواست شما در <strong>فهرست انتظار ثبت‌نام</strong> قرار گرفته است.</p>","<p>اگر به دلیل انصراف، عدم ادامه یا ترک یکی از شاگردان منتخب یک جای خالی ایجاد شود، تیم پذیرش ممکن است برای ادامه روند ثبت‌نام با شما تماس بگیرد.</p>","<p>لطفاً ایمیل خود را مرتب بررسی کنید. قرار گرفتن در فهرست انتظار به معنی تضمین ثبت‌نام نیست.</p>","<p>با سپاس،<br>تیم پذیرش DD Classroom</p>"].join("")
    }
  };
}

function ensureEmailTemplateManagerSchema_(ss) {
  const sheet = requireSheet_(ss || SpreadsheetApp.getActiveSpreadsheet(), SHEETS.EMAIL_TEMPLATES);
  ensureHeadersOnSheet_(sheet, ["Template ID","Template Name","Email Type","Subject","Body","Subject Dari","Body Dari","Active","Created At","Updated At"]);
  return sheet;
}

function ensureManagedSystemEmailTemplateRow_(ss, templateId) {
  const id = (templateId || "").toString().trim();
  const definition = getSystemEmailTemplateDefinitions_()[id];
  if (!definition) return false;
  const sheet = ensureEmailTemplateManagerSchema_(ss || SpreadsheetApp.getActiveSpreadsheet());
  if (findRowByHeaderValue_(sheet, "Template ID", id)) return false;
  const now = new Date();
  appendRecordByHeaders_(sheet, {
    "Template ID":definition.templateId,
    "Template Name":definition.templateName,
    "Email Type":definition.emailType,
    "Subject":definition.subject,
    "Body":definition.body,
    "Subject Dari":definition.subjectDari || "",
    "Body Dari":definition.bodyDari || "",
    "Active":"YES",
    "Created At":now,
    "Updated At":now
  });
  CacheService.getScriptCache().remove(CACHE.EMAIL_TEMPLATES);
  return true;
}

function ensureBilingualEmailTemplateDefaults_(ss) {
  const sheet = ensureEmailTemplateManagerSchema_(ss || SpreadsheetApp.getActiveSpreadsheet());
  const definitions = getSystemEmailTemplateDefinitions_();
  let changed = false;
  Object.keys(definitions).forEach(id => {
    const row = findRowByHeaderValue_(sheet, "Template ID", id);
    if (!row) return;
    const current = getRowObject_(sheet, row);
    const updates = {};
    if (!(current["Subject Dari"] || "").toString().trim()) updates["Subject Dari"] = definitions[id].subjectDari || "";
    if (!(current["Body Dari"] || "").toString().trim()) updates["Body Dari"] = definitions[id].bodyDari || "";
    if (Object.keys(updates).length) {
      updates["Updated At"] = new Date();
      updateRowFields_(sheet, row, updates);
      changed = true;
    }
  });
  if (changed) CacheService.getScriptCache().remove(CACHE.EMAIL_TEMPLATES);
  return sheet;
}

function ensureCoreApplicationEmailTemplates_(ss) {
  const sheet = ensureEmailTemplateManagerSchema_(ss);
  const definitions = getSystemEmailTemplateDefinitions_();
  ["TPL-INVITATION","TPL-GIBBON-ACTION"].forEach(id => {
    if (findRowByHeaderValue_(sheet, "Template ID", id)) return;
    const d = definitions[id];
    const now = new Date();
    appendRecordByHeaders_(sheet, {
      "Template ID":d.templateId,
      "Template Name":d.templateName,
      "Email Type":d.emailType,
      "Subject":d.subject,
      "Body":d.body,
      "Active":"YES",
      "Created At":now,
      "Updated At":now
    });
  });
  CacheService.getScriptCache().remove(CACHE.EMAIL_TEMPLATES);
}

function ensureAllManagedEmailTemplates_(ss) {
  ensureCoreApplicationEmailTemplates_(ss);
  ensureEntryExamTemplate_(ss);
  ensureInterviewEmailTemplates_(ss);
  ensureBilingualEmailTemplateDefaults_(ss);
}

function managedEmailTemplateUpdatedTimestamp_(rowObject) {
  const value = rowObject && rowObject["Updated At"];
  if (value instanceof Date && !isNaN(value.getTime())) return value.getTime();
  const parsed = Date.parse((value || "").toString());
  return Number.isFinite(parsed) ? parsed : 0;
}

function managedSystemTemplateCustomizationScore_(rowObject, definition) {
  if (!rowObject || !definition) return 0;
  const subject = (rowObject["Subject"] || "").toString().trim();
  const body = (rowObject["Body"] || "").toString().trim();
  const subjectDari = (rowObject["Subject Dari"] || "").toString().trim();
  const bodyDari = (rowObject["Body Dari"] || "").toString().trim();
  const englishChanged = subject !== (definition.subject || "").toString().trim() || body !== (definition.body || "").toString().trim();
  const dariChanged = Boolean(subjectDari || bodyDari) && (
    subjectDari !== (definition.subjectDari || "").toString().trim() ||
    bodyDari !== (definition.bodyDari || "").toString().trim()
  );
  return (englishChanged ? 2 : 0) + (dariChanged ? 1 : 0);
}

function managedEmailTemplateContentSignature_(rowObject) {
  return [
    rowObject && rowObject["Template Name"],
    rowObject && rowObject["Email Type"],
    rowObject && rowObject["Subject"],
    rowObject && rowObject["Body"],
    rowObject && rowObject["Subject Dari"],
    rowObject && rowObject["Body Dari"],
    normalizeUpper_(rowObject && rowObject["Active"]) === "NO" ? "NO" : "YES"
  ].map(value => (value || "").toString().trim()).join("\u241F");
}

function managedSystemTemplateIsBuiltInDefault_(rowObject, definition) {
  if (!rowObject || !definition) return false;
  const subject = (rowObject["Subject"] || "").toString().trim();
  const body = (rowObject["Body"] || "").toString().trim();
  const subjectDari = (rowObject["Subject Dari"] || "").toString().trim();
  const bodyDari = (rowObject["Body Dari"] || "").toString().trim();
  const englishDefault = subject === (definition.subject || "").toString().trim() && body === (definition.body || "").toString().trim();
  const dariDefaultOrLegacyBlank = (!subjectDari && !bodyDari) || (
    subjectDari === (definition.subjectDari || "").toString().trim() &&
    bodyDari === (definition.bodyDari || "").toString().trim()
  );
  return englishDefault && dariDefaultOrLegacyBlank;
}

/**
 * Repairs legacy duplicate rows for fixed System Workflow template IDs.
 * Identical duplicates are removed. A duplicate containing different wording
 * is preserved as an inactive custom "Recovered Copy" so user edits are not lost.
 */
function reconcileDuplicateSystemEmailTemplateRows_(ss) {
  const spreadsheet = ss || SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ensureEmailTemplateManagerSchema_(spreadsheet);
  return selectionSharedAudit_(sheet, () => {
  const definitions = getSystemEmailTemplateDefinitions_();
  if (sheet.getLastRow() < 3) return { repaired:0, recovered:0, removed:0 };

  const h = getSheetHeaderMap_(sheet);
  const idIndex = requireHeaderIndex_(h, "Template ID");
  const rows = sheet.getRange(2, 1, sheet.getLastRow() - 1, h.headers.length).getValues();
  const groups = {};
  rows.forEach((values, offset) => {
    const id = (values[idIndex] || "").toString().trim();
    if (!definitions[id]) return;
    if (!groups[id]) groups[id] = [];
    const rowNumber = offset + 2;
    groups[id].push({ rowNumber, object:getRowObject_(sheet, rowNumber) });
  });

  const deleteRows = [];
  let recovered = 0;
  let removed = 0;
  let repaired = 0;

  Object.keys(groups).forEach(id => {
    const entries = groups[id];
    if (entries.length < 2) return;
    const definition = definitions[id];
    entries.sort((a, b) => {
      const customDiff = managedSystemTemplateCustomizationScore_(b.object, definition) - managedSystemTemplateCustomizationScore_(a.object, definition);
      if (customDiff) return customDiff;
      const activeDiff = (normalizeUpper_(b.object["Active"]) === "YES" ? 1 : 0) - (normalizeUpper_(a.object["Active"]) === "YES" ? 1 : 0);
      if (activeDiff) return activeDiff;
      const updatedDiff = managedEmailTemplateUpdatedTimestamp_(b.object) - managedEmailTemplateUpdatedTimestamp_(a.object);
      if (updatedDiff) return updatedDiff;
      return a.rowNumber - b.rowNumber;
    });

    const canonical = entries[0];
    const canonicalSignature = managedEmailTemplateContentSignature_(canonical.object);
    entries.slice(1).forEach(extra => {
      const extraSignature = managedEmailTemplateContentSignature_(extra.object);
      if (extraSignature === canonicalSignature || managedSystemTemplateIsBuiltInDefault_(extra.object, definition)) {
        deleteRows.push(extra.rowNumber);
        removed++;
        return;
      }

      const newId = getNextSequenceId_(sheet, "Template ID", "TPL-CUSTOM-");
      const originalName = (extra.object["Template Name"] || definition.templateName || id).toString().trim();
      updateRowFields_(sheet, extra.rowNumber, {
        "Template ID":newId,
        "Template Name":`${originalName} (Recovered Copy)`,
        "Email Type":normalizeManagedEmailType_(extra.object["Email Type"] || definition.emailType),
        "Active":"NO",
        "Updated At":new Date()
      });
      recovered++;
    });
    repaired++;
  });

  deleteRows.sort((a,b) => b-a).forEach(rowNumber => sheet.deleteRow(rowNumber));
  if (repaired) {
    CacheService.getScriptCache().remove(CACHE.EMAIL_TEMPLATES);
    try {
      appendAuditLog_(
        requireSheet_(spreadsheet, SHEETS.AUDIT_LOG),
        "",
        getCurrentUserEmail_ ? getCurrentUserEmail_() : "SYSTEM",
        "EMAIL_TEMPLATE_DUPLICATES_RECONCILED",
        "",
        `${repaired} system template ID(s) repaired`,
        `${removed} identical duplicate row(s) removed; ${recovered} differing duplicate row(s) preserved as inactive custom recovered copies.`
      );
    } catch (err) {
      console.warn(`Could not write duplicate template reconciliation audit: ${err && err.message ? err.message : err}`);
    }
  }
  return { repaired, recovered, removed };
  });
}

function getEmailTemplateManagerRows_(ss) {
  const sheet = ensureEmailTemplateManagerSchema_(ss);
  if (sheet.getLastRow() < 2) return [];
  const h = getSheetHeaderMap_(sheet);
  const rows = sheet.getRange(2, 1, sheet.getLastRow()-1, h.headers.length).getValues();
  const idx = name => requireHeaderIndex_(h, name);
  const defs = getSystemEmailTemplateDefinitions_();
  return rows.map((row, i) => {
    const id = (row[idx("Template ID")] || "").toString().trim();
    if (!id) return null;
    const definition = defs[id] || null;
    return {
      row:i+2,
      templateId:id,
      templateName:(row[idx("Template Name")] || "").toString().trim(),
      emailType:normalizeUpper_(row[idx("Email Type")]),
      subject:(row[idx("Subject")] || "").toString(),
      body:(row[idx("Body")] || "").toString(),
      subjectDari:(row[idx("Subject Dari")] || "").toString(),
      bodyDari:(row[idx("Body Dari")] || "").toString(),
      active:normalizeUpper_(row[idx("Active")]) === "NO" ? "NO" : "YES",
      createdAt:formatDateForWeb_(row[idx("Created At")]),
      updatedAt:formatDateForWeb_(row[idx("Updated At")]),
      systemTemplate:Boolean(definition),
      variables:definition ? definition.variables.slice() : getGenericEmailTemplateVariables_(),
      defaultAvailable:Boolean(definition)
    };
  }).filter(Boolean).sort((a,b) => {
    if (a.systemTemplate !== b.systemTemplate) return a.systemTemplate ? -1 : 1;
    return (a.templateName || a.templateId).localeCompare(b.templateName || b.templateId);
  });
}

function getGenericEmailTemplateVariables_() {
  return ["name","applicantId","grade","gradeDari","code","gibbonLink","reason","notes","entryExamGrade","entryExamGradeDari","examGroup","interviewGroup","afghanistanDate","afghanistanSolarHijriDate","afghanistanSolarHijriDateDari","afghanistanStartTime","afghanistanEndTime","meetLink","quizLink","examAccessEmail","cohortName","waitlistPosition","codeOfConductFileName"];
}

function getEmailTemplateSampleVariables_(templateId, emailType, subject, body) {
  const sample = {
    name:"Sample Student",
    applicantId:"DD27-00001",
    grade:"Grade 7",
    gradeDari:"صنف ۷",
    code:"R01ABCD12",
    gibbonLink:"https://example.org/application",
    reason:"Information does not match",
    notes:"Please review the highlighted information and submit the correction.",
    entryExamGrade:"Grade 7",
    entryExamGradeDari:"صنف ۷",
    examGroup:"Grade 7 – Entry Exam Group A",
    examDate:"September 20, 2027",
    startTime:"9:00 AM",
    endTime:"10:00 AM",
    afghanistanDate:"September 20, 2027",
    afghanistanSolarHijriDate:"29 Sunbula 1406",
    afghanistanSolarHijriDateDari:"۲۹ سنبله ۱۴۰۶",
    afghanistanStartTime:"7:30 PM",
    afghanistanEndTime:"8:30 PM",
    meetLink:"https://meet.google.com/abc-defg-hij",
    quizLink:"https://docs.google.com/forms/d/e/example/viewform",
    examLink:"https://meet.google.com/abc-defg-hij",
    examAccessEmail:"student@example.com",
    interviewGroup:"Grade 7 – Interview Group A",
    cohortName:"Grade 7A",
    waitlistPosition:"3",
    codeOfConductFileName:"DD Classroom Code of Conduct.pdf"
  };
  const text = `${subject || ""}\n${body || ""}`;
  const re = /{{\s*([A-Za-z0-9_]+)\s*}}/g;
  let m;
  while ((m = re.exec(text)) !== null) {
    if (!Object.prototype.hasOwnProperty.call(sample, m[1])) sample[m[1]] = `[${m[1]}]`;
  }
  return sample;
}

function getAdminEmailTemplatesData() {
  const admin = requireRole_("SUPER_ADMIN");
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  ensureAllManagedEmailTemplates_(ss);
  const duplicateRepair = reconcileDuplicateSystemEmailTemplateRows_(ss);
  ensureBilingualEmailTemplateDefaults_(ss);
  const defs = getSystemEmailTemplateDefinitions_();
  return {
    currentUser:admin.email,
    templates:getEmailTemplateManagerRows_(ss),
    systemDefinitions:Object.keys(defs).map(id => ({
      templateId:id,
      templateName:defs[id].templateName,
      emailType:defs[id].emailType,
      variables:defs[id].variables.slice()
    })),
    genericVariables:getGenericEmailTemplateVariables_(),
    duplicateRepair
  };
}

function normalizeManagedEmailType_(value) {
  const type = normalizeUpper_(value).replace(/[^A-Z0-9_]/g, "_").replace(/_+/g, "_").replace(/^_|_$/g, "");
  return type || "CUSTOM";
}

function extractTemplateVariables_(text) {
  const found = [];
  const seen = {};
  const re = /{{\s*([A-Za-z0-9_]+)\s*}}/g;
  let m;
  while ((m = re.exec((text || "").toString())) !== null) {
    if (!seen[m[1]]) { seen[m[1]] = true; found.push(m[1]); }
  }
  return found;
}

function validateManagedTemplateVariables_(templateId, subject, body, subjectDari, bodyDari) {
  const definition = getSystemEmailTemplateDefinitions_()[(templateId || "").toString().trim()];
  if (!definition) return;
  const allowed = new Set(definition.variables);
  const allText = `${subject || ""}
${body || ""}
${subjectDari || ""}
${bodyDari || ""}`;
  const unknown = extractTemplateVariables_(allText).filter(name => !allowed.has(name));
  if (unknown.length) throw new Error(`Unsupported variable(s) for ${templateId}: ${unknown.map(v => `{{${v}}}`).join(", ")}. Use only the variables shown in the Email Templates editor.`);
}

function saveManagedEmailTemplate(templateData) {
  const admin = requireRole_("SUPER_ADMIN");
  const data = templateData || {};
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ensureEmailTemplateManagerSchema_(ss);
  return selectionSharedAudit_(sheet, () => {
  const definitions = getSystemEmailTemplateDefinitions_();
  let templateId = (data.templateId || "").toString().trim();
  const isNew = !templateId;
  if (isNew) templateId = getNextSequenceId_(sheet, "Template ID", "TPL-CUSTOM-");
  const existingRow = findRowByHeaderValue_(sheet, "Template ID", templateId);
  const definition = definitions[templateId] || null;
  if (!isNew && !existingRow) throw new Error("Email template could not be found.");

  const templateName = (data.templateName || "").toString().trim();
  const subject = (data.subject || "").toString().trim();
  const body = (data.body || "").toString().trim();
  const subjectDari = (data.subjectDari || "").toString().trim();
  const bodyDari = (data.bodyDari || "").toString().trim();
  const active = normalizeUpper_(data.active) === "NO" ? "NO" : "YES";
  const emailType = definition ? definition.emailType : normalizeManagedEmailType_(data.emailType);
  if (!templateName) throw new Error("Enter a template name.");
  if (!subject) throw new Error("Enter the English email subject.");
  if (!body) throw new Error("Enter the English email body.");
  if (definition && !subjectDari) throw new Error("Enter the Dari email subject for this System Workflow template.");
  if (definition && !bodyDari) throw new Error("Enter the Dari email body for this System Workflow template.");
  if ((subjectDari && !bodyDari) || (!subjectDari && bodyDari)) throw new Error("For Dari content, enter both the Dari subject and Dari body.");
  validateManagedTemplateVariables_(templateId, subject, body, subjectDari, bodyDari);

  const now = new Date();
  const before = existingRow ? getRowObject_(sheet, existingRow) : null;
  const values = {
    "Template ID":templateId,
    "Template Name":templateName,
    "Email Type":emailType,
    "Subject":subject,
    "Body":body,
    "Subject Dari":subjectDari,
    "Body Dari":bodyDari,
    "Active":active,
    "Updated At":now
  };
  if (existingRow) updateRowFields_(sheet, existingRow, values);
  else {
    values["Created At"] = now;
    appendRecordByHeaders_(sheet, values);
  }
  CacheService.getScriptCache().remove(CACHE.EMAIL_TEMPLATES);
  appendAuditLog_(requireSheet_(ss, SHEETS.AUDIT_LOG), "", admin.email, existingRow ? "EMAIL_TEMPLATE_UPDATED" : "EMAIL_TEMPLATE_CREATED", before ? `${before["Template Name"] || templateId}; ${before["Email Type"] || ""}; ${before["Active"] || ""}` : "", `${templateName}; ${emailType}; ${active}`, templateId);
  const preview = buildManagedEmailTemplatePreview_({ templateId, emailType, subject, body, subjectDari, bodyDari });
  return { success:true, templateId, templates:getEmailTemplateManagerRows_(ss), preview };
  });
}

function duplicateManagedEmailTemplate(templateId) {
  const admin = requireRole_("SUPER_ADMIN");
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ensureEmailTemplateManagerSchema_(ss);
  return selectionSharedAudit_(sheet, () => {
  const row = findRowByHeaderValue_(sheet, "Template ID", (templateId || "").toString().trim());
  if (!row) throw new Error("Email template could not be found.");
  const source = getRowObject_(sheet, row);
  const newId = getNextSequenceId_(sheet, "Template ID", "TPL-CUSTOM-");
  const now = new Date();
  appendRecordByHeaders_(sheet, {
    "Template ID":newId,
    "Template Name":`${(source["Template Name"] || templateId).toString().trim()} Copy`,
    "Email Type":normalizeManagedEmailType_(source["Email Type"]),
    "Subject":source["Subject"] || "",
    "Body":source["Body"] || "",
    "Subject Dari":source["Subject Dari"] || "",
    "Body Dari":source["Body Dari"] || "",
    "Active":"NO",
    "Created At":now,
    "Updated At":now
  });
  CacheService.getScriptCache().remove(CACHE.EMAIL_TEMPLATES);
  appendAuditLog_(requireSheet_(ss, SHEETS.AUDIT_LOG), "", admin.email, "EMAIL_TEMPLATE_DUPLICATED", templateId, newId, `Created custom copy of ${templateId}.`);
  return { success:true, templateId:newId, templates:getEmailTemplateManagerRows_(ss) };
  });
}

function restoreManagedEmailTemplateDefault(templateId) {
  const admin = requireRole_("SUPER_ADMIN");
  const id = (templateId || "").toString().trim();
  const definition = getSystemEmailTemplateDefinitions_()[id];
  if (!definition) throw new Error("Only System Workflow templates have a built-in default to restore.");
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  ensureAllManagedEmailTemplates_(ss);
  const sheet = ensureEmailTemplateManagerSchema_(ss);
  const row = findRowByHeaderValue_(sheet, "Template ID", id);
  if (!row) throw new Error("Email template could not be found.");
  const before = getRowObject_(sheet, row);
  updateRowFields_(sheet, row, {
    "Template Name":definition.templateName,
    "Email Type":definition.emailType,
    "Subject":definition.subject,
    "Body":definition.body,
    "Subject Dari":definition.subjectDari || "",
    "Body Dari":definition.bodyDari || "",
    "Active":"YES",
    "Updated At":new Date()
  });
  CacheService.getScriptCache().remove(CACHE.EMAIL_TEMPLATES);
  appendAuditLog_(requireSheet_(ss, SHEETS.AUDIT_LOG), "", admin.email, "EMAIL_TEMPLATE_DEFAULT_RESTORED", before["Subject"] || "", definition.subject, id);
  return { success:true, templateId:id, templates:getEmailTemplateManagerRows_(ss) };
}

function deleteManagedEmailTemplate(templateId) {
  const admin = requireRole_("SUPER_ADMIN");
  const id = (templateId || "").toString().trim();
  if (getSystemEmailTemplateDefinitions_()[id]) throw new Error("System Workflow templates cannot be deleted. You may edit or deactivate them instead.");
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ensureEmailTemplateManagerSchema_(ss);
  const row = findRowByHeaderValue_(sheet, "Template ID", id);
  if (!row) throw new Error("Email template could not be found.");
  const before = getRowObject_(sheet, row);
  sheet.deleteRow(row);
  CacheService.getScriptCache().remove(CACHE.EMAIL_TEMPLATES);
  appendAuditLog_(requireSheet_(ss, SHEETS.AUDIT_LOG), "", admin.email, "EMAIL_TEMPLATE_DELETED", id, "", before["Template Name"] || "Custom email template");
  return { success:true, templates:getEmailTemplateManagerRows_(ss) };
}

function buildManagedEmailTemplatePreview_(templateData) {
  const data = templateData || {};
  const templateId = (data.templateId || "").toString().trim();
  const subject = (data.subject || "").toString();
  const body = (data.body || "").toString();
  const subjectDari = (data.subjectDari || "").toString();
  const bodyDari = (data.bodyDari || "").toString();
  if (!subject.trim() || !body.trim()) throw new Error("Enter the English subject and body before previewing.");
  if ((subjectDari.trim() && !bodyDari.trim()) || (!subjectDari.trim() && bodyDari.trim())) throw new Error("For Dari content, enter both the Dari subject and Dari body.");
  validateManagedTemplateVariables_(templateId, subject, body, subjectDari, bodyDari);
  const variables = getEmailTemplateSampleVariables_(templateId, data.emailType, `${subject}
${subjectDari}`, `${body}
${bodyDari}`);
  const rendered = renderBilingualEmailTemplate_({templateId, subject, body, subjectDari, bodyDari}, variables);
  return { success:true, subject:rendered.subject, englishSubject:rendered.englishSubject, dariSubject:rendered.dariSubject, htmlBody:rendered.htmlBody, plainBody:rendered.plainBody, variables };
}

function previewManagedEmailTemplate(templateData) {
  requireRole_("SUPER_ADMIN");
  return buildManagedEmailTemplatePreview_(templateData);
}

function sendManagedEmailTemplateTest(templateData, recipientEmail) {
  const admin = requireRole_("SUPER_ADMIN");
  assertEmailDeliveryAllowed_();
  const recipient = normalizeEmail_(recipientEmail);
  if (!recipient || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(recipient)) throw new Error("Enter a valid test recipient email address.");
  const preview = previewManagedEmailTemplate(templateData);
  GmailApp.sendEmail(recipient, `[TEST] ${preview.subject}`, preview.plainBody, {
    htmlBody:preview.htmlBody,
    name:getSetting_("SYSTEM_NAME") || "DD Classroom Admissions"
  });
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  appendAuditLog_(requireSheet_(ss, SHEETS.AUDIT_LOG), "", admin.email, "EMAIL_TEMPLATE_TEST_SENT", "", recipient, (templateData && templateData.templateId) || "UNSAVED_TEMPLATE");
  return { success:true, recipient, subject:`[TEST] ${preview.subject}` };
}


// Part of the delivery key, so changed details or a corrected address count as a new message.
function emailContentFingerprint_(recipientEmail, subject, htmlBody) {
  return selectionJournalHash_([normalizeEmail_(recipientEmail), subject, htmlBody]);
}

function createEmailAttempt_(
  sheet,
  applicantId,
  emailType,
  templateId,
  recipientEmail,
  subject,
  sentBy,
  deliveryKey
) {
  assertEmailDeliveryAllowed_();
  return selectionSharedAudit_(sheet, () => {
  if (deliveryKey) {
    ensureHeadersOnSheet_(sheet,["Delivery Key","Delivery Hash"]);
    // Rows cleared through Review Stuck Emails no longer stop a new delivery.
    const history = getHistoryRowsForApplicant_(sheet,applicantId).filter(record => normalizeUpper_(record["Email Type"]) === normalizeUpper_(emailType) && !record["Reconciled At"]);
    history.forEach(record => {
      if (!record["Delivery Key"]) return; // Legacy receipts require native cutover review.
      let key;try {key=JSON.parse(record["Delivery Key"]);} catch (_) {throw new Error("Email delivery outcome is uncertain. A saved delivery identity is damaged.");}
      const digest=String(record["Delivery Hash"] || "").split(".");
      if (!Array.isArray(key) || key.length<3 || normalizeUpper_(record["Status"]) === EMAIL_STATUSES.SUCCESS && !record["Delivery Hash"] || record["Delivery Hash"] && (digest.length!==2 || digest[0]!==selectionJournalHash_([record["Delivery Key"]]) || !/^[a-f0-9]{64}$/.test(digest[1]))) throw new Error("Email delivery outcome is uncertain. A saved delivery receipt is damaged.");
    });
    const matching = history.filter(record => record["Delivery Key"] === deliveryKey);
    if (matching.length > 1) throw new Error("Email delivery outcome is uncertain. Conflicting receipts require administrator review.");
    const receipt = matching[0];
    if (receipt && normalizeUpper_(receipt["Status"]) === EMAIL_STATUSES.SUCCESS) {
      if (!receipt["Email ID"] || normalizeEmail_(receipt["Recipient Email"]) !== normalizeEmail_(recipientEmail) || receipt["Template ID"] !== templateId) throw new Error("Email delivery outcome is uncertain. The saved receipt no longer matches this request.");
      if (toTimestamp_(receipt["Sent At"]) === null) throw new Error("Email delivery outcome is uncertain. The accepted receipt is incomplete.");
      return {emailId:receipt["Email ID"],reconciled:true,deliveryKey,deliveryHash:receipt["Delivery Hash"] || "",sentAt:receipt["Sent At"]};
    }
    if(!receipt && history.some(record=>!record["Delivery Key"] && normalizeUpper_(record.Status)===EMAIL_STATUSES.SUCCESS))throw new Error("Email delivery outcome is uncertain. A legacy accepted receipt has no delivery identity; reconcile it before starting another delivery. Use Review Stuck Emails on the Overview page.");
    if (receipt || history.some(record => normalizeUpper_(record["Status"]) === EMAIL_STATUSES.SENDING)) throw new Error("Email delivery outcome is uncertain. Automatic delivery has stopped; an administrator must reconcile the existing attempt. Use Review Stuck Emails on the Overview page.");
  }
  const headerInfo = getSheetHeaderMap_(sheet);
  const emailId = getNextSequenceIdFromHeaderInfo_(
    sheet, headerInfo, "Email ID", "EML-"
  );
  const now = new Date();
  const record = {
    "Email ID": emailId,
    "Applicant ID": applicantId,
    "Email Type": normalizeUpper_(emailType),
    "Template ID": templateId,
    "Recipient Email": recipientEmail,
    "Subject": subject,
    "Sent By": sentBy,
    "Sent At": now,
    "Status": EMAIL_STATUSES.SENDING,
    "Delivery Key":deliveryKey || "",
    "Error Message": ""
  };
  const values = headerInfo.headers.map(header =>
    Object.prototype.hasOwnProperty.call(record, header) ? record[header] : ""
  );
  const row = sheet.getLastRow() + 1;

  sheet
    .getRange(row, 1, 1, headerInfo.headers.length)
    .setValues([values]);

  return {
    emailId,
    row,
    rowData: {
      headerInfo,
      values,
      object: rowToObject_(headerInfo.headers, values)
    }
  };
  });
}


function updateEmailAttemptStatus_(sheet, emailId, status, errorMessage, knownRow, rowData) {
  const row = Number(knownRow) || findRowByValue_(sheet, "Email ID", emailId);

  if (!row) {
    throw new Error(`Email Log record ${emailId} could not be found.`);
  }

  const updates = {
    "Status": normalizeUpper_(status),
    "Error Message": errorMessage || "",
    "Sent At": new Date()
  };

  if (rowData && rowData.headerInfo && Array.isArray(rowData.values)) {
    updateRowFieldsFromData_(sheet, row, rowData, updates);
    return;
  }

  updateRowFields_(sheet, row, updates);
}


function getBlockingEmailAttempt_(applicantId, emailType) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = requireSheet_(ss, SHEETS.EMAIL_LOG);

  if (sheet.getLastRow() < 2) return null;

  const headerInfo = getSheetHeaderMap_(sheet);
  const data = sheet
    .getRange(2, 1, sheet.getLastRow() - 1, headerInfo.headers.length)
    .getValues();

  const applicantIndex = requireHeaderIndex_(headerInfo, "Applicant ID");
  const typeIndex = requireHeaderIndex_(headerInfo, "Email Type");
  const statusIndex = requireHeaderIndex_(headerInfo, "Status");
  const emailIdIndex = requireHeaderIndex_(headerInfo, "Email ID");

  const normalizedApplicantId = (applicantId || "").toString().trim();
  const normalizedType = normalizeUpper_(emailType);

  for (let i = data.length - 1; i >= 0; i--) {
    const row = data[i];

    if ((row[applicantIndex] || "").toString().trim() !== normalizedApplicantId) {
      continue;
    }

    if (normalizeUpper_(row[typeIndex]) !== normalizedType) {
      continue;
    }
    if (headerInfo.map["Reconciled At"] != null && row[headerInfo.map["Reconciled At"]]) continue;

    const status = normalizeUpper_(row[statusIndex]);

    if (
      status === EMAIL_STATUSES.SUCCESS ||
      status === EMAIL_STATUSES.SENDING
    ) {
      return {
        emailId: (row[emailIdIndex] || "").toString().trim(),
        status
      };
    }
  }

  return null;
}


function replaceTemplateVariables_(text, variables) {
  let result = (text || "").toString();

  Object.keys(variables).forEach(key => {
    const pattern = new RegExp(`{{\\s*${escapeRegExp_(key)}\\s*}}`, "g");
    result = result.replace(pattern, variables[key] == null ? "" : String(variables[key]));
  });

  return result;
}


function buildInvitationHtml_(templateBody, variables) {
  let body = (templateBody || "").toString();

  const safeName = escapeHtmlForEmail_(variables.name || "");
  const safeApplicantId = escapeHtmlForEmail_(variables.applicantId || "");
  const safeGibbonLink = escapeHtmlForEmail_(variables.gibbonLink || "");
  const safeCode = escapeHtmlForEmail_(variables.code || "");

  body = body.replace(/{{\s*name\s*}}/g, safeName);
  body = body.replace(/{{\s*applicantId\s*}}/g, safeApplicantId);
  body = body.replace(/{{\s*gibbonLink\s*}}/g, safeGibbonLink);
  body = body.replace(
    /{{\s*code\s*}}/g,
    `<span style="background:#ffeb3b;padding:4px 8px;border-radius:4px;font-weight:bold;letter-spacing:1px;">${safeCode}</span>`
  );

  return `
    <div style="font-family:Arial,sans-serif;line-height:1.6;font-size:14px;">
      ${body}
    </div>
  `;
}


function escapeHtmlForEmail_(value) {
  return (value || "")
    .toString()
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}


function htmlToPlainText_(html) {
  return (html || "")
    .toString()
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/p>/gi, "\n\n")
    .replace(/<\/div>/gi, "\n")
    .replace(/<li>/gi, "• ")
    .replace(/<\/li>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#039;/gi, "'")
    .trim();
}

function processEmailQueue() {
  requireRole_("ADMIN");
  return processEmailQueueWorker_();
}

function resumeEmailQueue() {
  requireRole_("ADMIN");
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const queueSheet = ss && ss.getSheetByName(SHEETS.EMAIL_QUEUE);
  const queued = queueSheet ? getQueuedEmailQueueRows_(queueSheet).length : 0;
  if (!queued) return { success: true, queued: 0, scheduled: false };
  clearEmailQueueWorkerTriggers_();
  const scheduled = ensureEmailQueueWorkerScheduled_(EMAIL_QUEUE_RETRY_DELAY_MS);
  return { success: true, queued, scheduled };
}

function diagnoseEmailQueue() {
  requireRole_("ADMIN");
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  if (!ss) throw new Error("Could not access the admissions spreadsheet.");
  const queueSheet = ss.getSheetByName(SHEETS.EMAIL_QUEUE);
  const queuedRows = queueSheet ? getQueuedEmailQueueRows_(queueSheet) : [];
  const quota = getRemainingEmailQuotaSafe_();
  const triggers = ScriptApp.getProjectTriggers().map(trigger =>
    trigger.getHandlerFunction ? trigger.getHandlerFunction() : ""
  );
  const result = {
    queueSheetExists: Boolean(queueSheet),
    queued: queuedRows.length,
    firstQueuedApplicant: queuedRows.length ? queuedRows[0].applicantId : "",
    remainingDailyQuota: quota,
    quotaReadable: quota >= 0,
    workerTriggerPresent: triggers.includes(EMAIL_QUEUE_WORKER_HANDLER),
    triggerHandlers: triggers
  };
  console.log(JSON.stringify(result));
  return result;
}

// Authorized manual compatibility entry; native triggers use the private worker.
function processEmailQueueWorker(e) {
  return processEmailQueue();
}

function processEmailQueueWorker_(e) {
  const lock = LockService.getScriptLock();
  const runStartedAt = Date.now();
  let acquired = false;
  try {
    // Remove current and legacy one-time handlers first. A fired trigger can stay
    // listed, and rescheduling treats any listed trigger as already scheduled.
    clearEmailQueueWorkerTriggers_();
    // Paused: queued emails stay QUEUED; saving the setting back on restarts the worker.
    if (isEmailDeliveryPaused_()) return { paused: true };
    acquired = lock.tryLock(5000);
    if (!acquired) {
      ensureEmailQueueWorkerScheduled_(EMAIL_QUEUE_RETRY_DELAY_MS);
      return { skippedBecauseLocked: true };
    }

    const ss = SpreadsheetApp.getActiveSpreadsheet();
    if (!ss) {
      throw new Error("Email queue worker could not access the admissions spreadsheet.");
    }

    const queueSheet = ss.getSheetByName(SHEETS.EMAIL_QUEUE);
    if (!queueSheet || queueSheet.getLastRow() < 2) return { processed: 0, remaining: 0 };

    recoverStaleEmailQueueItems_(queueSheet);
    let quota = getRemainingEmailQuotaSafe_();
    const quotaKnown = quota >= 0;
    const pendingRows = getQueuedEmailQueueRows_(queueSheet);
    if (!pendingRows.length) return { processed: 0, remaining: 0 };

    // -1 means the quota lookup failed (for example because the MailApp
    // permission was not granted). Do not treat that as "zero quota" or the
    // queue can remain QUEUED forever with no visible execution error.
    if (quotaKnown && quota <= 0) {
      ensureEmailQueueWorkerScheduled_(EMAIL_QUEUE_QUOTA_RECHECK_MS);
      return { processed: 0, remaining: pendingRows.length, quotaBlocked: true, quota };
    }
    if (!quotaKnown) {
      console.warn("Email quota could not be read. Processing the queue anyway; GmailApp will report a real send/quota error if sending is blocked.");
    }

    const applicantsSheet = requireSheet_(ss, SHEETS.APPLICANTS);
    let entryExamContext = null;
    let interviewContext = null;
    const limit = Math.min(EMAIL_QUEUE_BATCH_SIZE, quotaKnown ? quota : EMAIL_QUEUE_BATCH_SIZE, pendingRows.length);
    let quotaBlocked = false;
    let processed = 0;
    let selectionDeferred = 0;
    const selectionFence=selectionFenceSnapshot_(ss);
    let selectionAllowed=null;
    if (selectionFence.state?.claim) {
      selectionAllowed=new Set();
      const reader=getSheetProjectionReader_(applicantsSheet,["Applicant ID","Entry Exam Grade","Applied Grade","Interview Selection Draw ID"]);
      for (let row=0;row<reader.count;row++) {
        const id=String(reader.valueAt("Applicant ID",row) || "").trim();
        const grade=normalizeEntryExamGrade_(reader.valueAt("Entry Exam Grade",row)) || normalizeEntryExamGrade_(reader.valueAt("Applied Grade",row));
        const draw=String(reader.valueAt("Interview Selection Draw ID",row) || "").trim();
        if (id && grade && grade!==selectionFence.state.claim.intent.grade && draw!==selectionFence.state.claim.drawId) selectionAllowed.add(id);
      }
    }

    // Hold the lock for one email at a time so staff and form submissions can run between sends.
    lock.releaseLock();
    acquired = false;
    let lockBusy = false;
    let timeBudgetReached = false;
    const queueStatusColumn = requireHeaderIndex_(getSheetHeaderMap_(queueSheet), "Status") + 1;
    for (let i = 0; i < pendingRows.length && processed < limit; i++) {
      const item = pendingRows[i];
      // Defer before PROCESSING/Attempts/Last Attempt. A stale queued message
      // must not become a delivery attempt while its admissions state is fenced.
      if (selectionAllowed && !selectionAllowed.has(item.applicantId)) {selectionDeferred++;continue;}
      if (Date.now() - runStartedAt >= EMAIL_QUEUE_RUN_BUDGET_MS) {
        timeBudgetReached = true;
        break;
      }
      if (!lock.tryLock(5000)) {
        lockBusy = true;
        break;
      }
      acquired = true;
      try {
        // Anything may have changed while the lock was free.
        if (!selectionAllowed && selectionFenceSnapshot_(ss,true).state?.claim) {
          lockBusy = true;
          break;
        }
        if (normalizeUpper_(queueSheet.getRange(item.row, queueStatusColumn).getValue()) !== EMAIL_QUEUE_STATUSES.QUEUED) continue;
          const attempts = Number(item.attempts || 0) + 1;
          updateEmailQueueRow_(queueSheet, item.row, {
            "Status": EMAIL_QUEUE_STATUSES.PROCESSING,
            "Attempts": attempts,
            "Last Attempt At": new Date(),
            "Error Message": ""
          });

          try {
            if (item.emailType === "REVIEWER_WELCOME") {
              const outcome = sendReviewerWelcomeEmailUnlocked_(ss, item.applicantId, item.requestedBy || "SYSTEM");
              updateEmailQueueRow_(queueSheet, item.row, outcome.skipped
                ? { "Status": EMAIL_QUEUE_STATUSES.SKIPPED, "Error Message": outcome.skipped }
                : { "Status": EMAIL_QUEUE_STATUSES.SENT, "Sent At": new Date(), "Error Message": "" });
              if (!outcome.skipped && quotaKnown) quota = Math.max(0, quota - 1);
              processed++;
              continue;
            }
            const applicantRow = findApplicantRow_(applicantsSheet, item.applicantId);
            const queuedApplicant = applicantRow ? getRowObject_(applicantsSheet, applicantRow) : null;
            let currentGroupId = "";
            if (queuedApplicant) {
              if (item.emailType === "APPLICATION_INVITATION") {
                const stillApproved = normalizeUpper_(queuedApplicant["Current Stage"]) === STAGES.PRE_APPLICATION_REVIEW &&
                  normalizeUpper_(queuedApplicant["Pre-Application Decision"]) === PREAPP_DECISIONS.APPROVED &&
                  normalizeEmail_(queuedApplicant["Assigned Reviewer"]) === normalizeEmail_(item.requestedBy);
                currentGroupId = stillApproved ? normalizeUpper_(queuedApplicant["Review Batch"]) : "";
              } else if (item.emailType === "ENTRY_EXAM") currentGroupId = (queuedApplicant["Exam Group"] || "").toString().trim();
              else if (item.emailType === "INTERVIEW") currentGroupId = (queuedApplicant["Interview Group"] || "").toString().trim();
              else if (item.emailType === "CODE_OF_CONDUCT") currentGroupId = (queuedApplicant["Enrollment Cohort ID"] || "").toString().trim();
              else if (item.emailType === "ACCEPTANCE") currentGroupId = isAcceptanceEmailEligible_(queuedApplicant) ? (queuedApplicant["Enrollment Cohort ID"] || "").toString().trim() : "";
              else if (item.emailType === "WAITLIST_INTERVIEW" || item.emailType === "WAITLIST_ENROLLMENT") {
                const expectedType = item.emailType === "WAITLIST_INTERVIEW" ? WAITLIST_TYPES.INTERVIEW : WAITLIST_TYPES.ENROLLMENT;
                const active = normalizeUpper_(queuedApplicant["Waitlist Status"]) === WAITLIST_STATUSES.ACTIVE;
                const currentType = normalizeUpper_(queuedApplicant["Waitlist Type"]);
                currentGroupId = active && currentType === expectedType
                  ? (queuedApplicant["Waitlist Source ID"] || "").toString().trim()
                  : "";
              }
            }

            if (!queuedApplicant || currentGroupId !== item.groupId) {
              updateEmailQueueRow_(queueSheet, item.row, {
                "Status": EMAIL_QUEUE_STATUSES.SKIPPED,
                "Error Message": queuedApplicant
                  ? `Skipped because the applicant's current workflow group is ${currentGroupId || "none"}, not ${item.groupId}.`
                  : "Skipped because the applicant could not be found."
              });
              processed++;
              continue;
            }

            if (item.emailType === "APPLICATION_INVITATION") {
              sendApplicantInvitationUnlocked_(ss, item.applicantId, false, item.requestedBy || "SYSTEM",item.queueId);
            } else if (item.emailType === "ENTRY_EXAM") {
              if (!entryExamContext) entryExamContext = buildEntryExamEmailContext_(ss);
              sendEntryExamInvitationUnlocked_(entryExamContext, item.applicantId, item.resend === "YES", item.requestedBy || "SYSTEM",item.queueId);
            } else if (item.emailType === "INTERVIEW") {
              if (!interviewContext) interviewContext = buildInterviewEmailContext_(ss);
              sendInterviewInvitationUnlocked_(interviewContext, item.applicantId, item.resend === "YES", item.requestedBy || "SYSTEM",item.queueId);
            } else if (item.emailType === "CODE_OF_CONDUCT") {
              sendCodeOfConductEmailUnlocked_(ss, item.applicantId, item.requestedBy || "SYSTEM");
            } else if (item.emailType === "ACCEPTANCE") {
              sendAcceptanceEmailUnlocked_(ss, item.applicantId, item.requestedBy || "SYSTEM", item.queueId);
            } else if (item.emailType === "WAITLIST_INTERVIEW") {
              sendWaitlistEmailUnlocked_(ss, item.applicantId, WAITLIST_TYPES.INTERVIEW, item.requestedBy || "SYSTEM");
            } else if (item.emailType === "WAITLIST_ENROLLMENT") {
              sendWaitlistEmailUnlocked_(ss, item.applicantId, WAITLIST_TYPES.ENROLLMENT, item.requestedBy || "SYSTEM");
            } else {
              throw new Error(`Unsupported queued email type: ${item.emailType}`);
            }
            updateEmailQueueRow_(queueSheet, item.row, {
              "Status": EMAIL_QUEUE_STATUSES.SENT,
              "Sent At": new Date(),
              "Error Message": ""
            });
            if (quotaKnown) quota = Math.max(0, quota - 1);
            processed++;
          } catch (err) {
            const message = err && err.message ? err.message : String(err);
            if (/^Outgoing email is paused/.test(message)) {
              // Paused during this run: back to the queue, attempt not counted. Resuming restarts the worker.
              updateEmailQueueRow_(queueSheet, item.row, {
                "Status": EMAIL_QUEUE_STATUSES.QUEUED,
                "Attempts": attempts - 1,
                "Error Message": "Waiting: outgoing email is paused."
              });
              break;
            }
            if (/^Email delivery outcome is uncertain\./.test(message)) {
              updateEmailQueueRow_(queueSheet,item.row,{"Status":EMAIL_QUEUE_STATUSES.FAILED,"Error Message":message});
              processed++;continue;
            }
            if (/already.*sent|already.*invited/i.test(message)) {
              updateEmailQueueRow_(queueSheet, item.row, {
                "Status": EMAIL_QUEUE_STATUSES.SKIPPED,
                "Error Message": message
              });
              processed++;
              continue;
            }

            if (isEmailQuotaError_(message)) {
              updateEmailQueueRow_(queueSheet, item.row, {
                "Status": EMAIL_QUEUE_STATUSES.QUEUED,
                "Error Message": "Paused because the daily email quota is currently unavailable."
              });
              quotaBlocked = true;
              break;
            }

            if (attempts < EMAIL_QUEUE_MAX_ATTEMPTS && isRetryableEmailQueueError_(message)) {
              updateEmailQueueRow_(queueSheet, item.row, {
                "Status": EMAIL_QUEUE_STATUSES.QUEUED,
                "Error Message": `Attempt ${attempts} failed and will retry: ${message}`
              });
            } else {
              updateEmailQueueRow_(queueSheet, item.row, {
                "Status": EMAIL_QUEUE_STATUSES.FAILED,
                "Error Message": message
              });
              processed++;
            }
          }
      } finally {
        lock.releaseLock();
        acquired = false;
      }
    }

    const remaining = getQueuedEmailQueueRows_(queueSheet).length;
    if (remaining > 0 || lockBusy) {
      ensureEmailQueueWorkerScheduled_(quotaBlocked || (quotaKnown && quota <= 0) ? EMAIL_QUEUE_QUOTA_RECHECK_MS : EMAIL_QUEUE_RETRY_DELAY_MS);
    }

    return { processed, remaining, quotaBlocked, quotaKnown, selectionDeferred, timeBudgetReached, remainingDailyQuota: quotaKnown ? quota : -1 };
  } catch (err) {
    console.error("Email queue worker failed:", err && err.stack ? err.stack : err);
    try {
      ensureEmailQueueWorkerScheduled_(5 * 60 * 1000);
    } catch (scheduleErr) {
      console.error("Could not reschedule email queue worker:", scheduleErr);
    }
    throw err;
  } finally {
    if (acquired) lock.releaseLock();
  }
}

function ensureEmailQueueSchema_(ss) {
  return ensureSheetWithHeaders_(ss, SHEETS.EMAIL_QUEUE, [
    "Queue ID",
    "Applicant ID",
    "Email Type",
    "Exam Group ID",
    "Resend",
    "Requested By",
    "Requested At",
    "Status",
    "Attempts",
    "Last Attempt At",
    "Sent At",
    "Error Message"
  ]);
}

function appendEmailQueueRecords_(sheet, records) {
  if (!records || !records.length) return;
  const headerInfo = getSheetHeaderMap_(sheet);
  const values = records.map(record => headerInfo.headers.map(header => Object.prototype.hasOwnProperty.call(record, header) ? record[header] : ""));
  sheet.getRange(sheet.getLastRow() + 1, 1, values.length, headerInfo.headers.length).setValues(values);
}

function makeEmailQueueId_() {
  return "QUE-" + Utilities.formatDate(new Date(), ADMISSIONS_SCHEDULING_TIME_ZONE, "yyyyMMddHHmmss") + "-" + Utilities.getUuid().slice(0, 8).toUpperCase();
}

// One queue read for a whole selection. changes: {applicantId, groupId, reason}.
function skipPendingQueueForGroupChanges_(ss, emailType, changes) {
  if (!changes.length) return 0;
  const sheet = ss.getSheetByName(SHEETS.EMAIL_QUEUE);
  if (!sheet || sheet.getLastRow() < 2) return 0;

  const h = getSheetHeaderMap_(sheet);
  const rows = sheet.getRange(2, 1, sheet.getLastRow() - 1, h.headers.length).getDisplayValues();
  const ai = requireHeaderIndex_(h, "Applicant ID");
  const ti = requireHeaderIndex_(h, "Email Type");
  const gi = requireHeaderIndex_(h, "Exam Group ID");
  const si = requireHeaderIndex_(h, "Status");
  const targetType = normalizeUpper_(emailType);
  const reasons = new Map(changes.map(change => [`${change.applicantId}|${change.groupId}`, change.reason]));
  const updates = [];

  rows.forEach((row, index) => {
    if (normalizeUpper_(row[ti]) !== targetType) return;
    const key = `${(row[ai] || "").toString().trim()}|${(row[gi] || "").toString().trim()}`;
    if (!reasons.has(key)) return;
    const status = normalizeUpper_(row[si]);
    if (status !== EMAIL_QUEUE_STATUSES.QUEUED && status !== EMAIL_QUEUE_STATUSES.PROCESSING) return;
    updates.push({ row:index + 2, updates:{ "Status":EMAIL_QUEUE_STATUSES.SKIPPED, "Error Message":reasons.get(key) } });
  });
  batchUpdateRowsByFields_(sheet, updates, null, true);
  return updates.length;
}

function skipPendingEntryExamQueueForGroupChange_(ss, applicantId, groupId, reason) {
  const normalizedApplicantId = (applicantId || "").toString().trim();
  const normalizedGroupId = (groupId || "").toString().trim();
  if (!normalizedApplicantId || !normalizedGroupId) return 0;

  const sheet = ss.getSheetByName(SHEETS.EMAIL_QUEUE);
  if (!sheet || sheet.getLastRow() < 2) return 0;

  const h = getSheetHeaderMap_(sheet);
  const data = sheet.getRange(2, 1, sheet.getLastRow() - 1, h.headers.length).getDisplayValues();
  const ai = requireHeaderIndex_(h, "Applicant ID");
  const ti = requireHeaderIndex_(h, "Email Type");
  const gi = requireHeaderIndex_(h, "Exam Group ID");
  const si = requireHeaderIndex_(h, "Status");
  let changed = 0;

  data.forEach((row, index) => {
    if ((row[ai] || "").toString().trim() !== normalizedApplicantId) return;
    if (normalizeUpper_(row[ti]) !== "ENTRY_EXAM") return;
    if ((row[gi] || "").toString().trim() !== normalizedGroupId) return;

    const status = normalizeUpper_(row[si]);
    if (status !== EMAIL_QUEUE_STATUSES.QUEUED && status !== EMAIL_QUEUE_STATUSES.PROCESSING) return;

    updateEmailQueueRow_(sheet, index + 2, {
      "Status": EMAIL_QUEUE_STATUSES.SKIPPED,
      "Error Message": reason || "Applicant's exam group changed before this invitation was delivered."
    });
    changed++;
  });

  return changed;
}


function getPendingEmailQueueKeyMap_(sheet) {
  const map = {};
  if (!sheet || sheet.getLastRow() < 2) return map;
  const h = getSheetHeaderMap_(sheet);
  const data = sheet.getRange(2, 1, sheet.getLastRow() - 1, h.headers.length).getDisplayValues();
  const ai = requireHeaderIndex_(h, "Applicant ID");
  const ti = requireHeaderIndex_(h, "Email Type");
  const gi = requireHeaderIndex_(h, "Exam Group ID");
  const si = requireHeaderIndex_(h, "Status");
  data.forEach(row => {
    const status = normalizeUpper_(row[si]);
    if (status !== EMAIL_QUEUE_STATUSES.QUEUED && status !== EMAIL_QUEUE_STATUSES.PROCESSING) return;
    const key = (row[ai] || "").toString().trim() + "|" + normalizeUpper_(row[ti]) + "|" + (row[gi] || "").toString().trim();
    if (key) map[key] = status;
  });
  return map;
}

function getQueuedEmailQueueRows_(sheet) {
  if (!sheet || sheet.getLastRow() < 2) return [];
  const h = getSheetHeaderMap_(sheet);
  const data = sheet.getRange(2, 1, sheet.getLastRow() - 1, h.headers.length).getValues();
  const qi = requireHeaderIndex_(h,"Queue ID");
  const ai = requireHeaderIndex_(h, "Applicant ID");
  const ti = requireHeaderIndex_(h, "Email Type");
  const gi = requireHeaderIndex_(h, "Exam Group ID");
  const ri = requireHeaderIndex_(h, "Resend");
  const bi = requireHeaderIndex_(h, "Requested By");
  const si = requireHeaderIndex_(h, "Status");
  const ati = requireHeaderIndex_(h, "Attempts");
  return data.map((row, index) => ({
    row: index + 2,
    queueId:String(row[qi] || "").trim(),
    applicantId: (row[ai] || "").toString().trim(),
    emailType: normalizeUpper_(row[ti]),
    groupId: (row[gi] || "").toString().trim(),
    resend: normalizeUpper_(row[ri]),
    requestedBy: normalizeEmail_(row[bi]) || (row[bi] || "").toString().trim(),
    status: normalizeUpper_(row[si]),
    attempts: Number(row[ati] || 0)
  })).filter(item =>
    item.applicantId &&
    ["APPLICATION_INVITATION", "ENTRY_EXAM", "INTERVIEW", "CODE_OF_CONDUCT", "ACCEPTANCE", "WAITLIST_INTERVIEW", "WAITLIST_ENROLLMENT", "REVIEWER_WELCOME"].includes(item.emailType) &&
    item.status === EMAIL_QUEUE_STATUSES.QUEUED
  );
}

// Reviewer welcome. The link is the deployed /exec app, never /dev.
const REVIEWER_DASHBOARD_URL = "https://script.google.com/a/macros/righttolearn.ca/s/AKfycbxTcKxx7XnNrHWap8ThItsmmOYOTBqSUVBGJa3NnYVHYATeXvLXAWFIdC471xym6-DlIw/exec";

// One welcome per reviewer: a retry, refresh or edit never queues a second one (a skipped one may be queued again).
function queueReviewerWelcomeEmail_(ss, reviewerEmail, requestedBy) {
  const email = normalizeEmail_(reviewerEmail);
  const sheet = ensureEmailQueueSchema_(ss);
  const count = sheet.getLastRow() - 1;
  if (count > 0) {
    const h = getSheetHeaderMap_(sheet);
    const column = name => sheet.getRange(2, requireHeaderIndex_(h, name) + 1, count, 1).getValues().flat();
    const ids = column("Applicant ID"), types = column("Email Type"), statuses = column("Status");
    if (ids.some((id, i) => normalizeEmail_(id) === email && normalizeUpper_(types[i]) === "REVIEWER_WELCOME" &&
      normalizeUpper_(statuses[i]) !== EMAIL_QUEUE_STATUSES.SKIPPED)) return false;
  }
  appendEmailQueueRecords_(sheet, [{ "Queue ID":makeEmailQueueId_(), "Applicant ID":email, "Email Type":"REVIEWER_WELCOME", "Exam Group ID":"",
    "Resend":"NO", "Requested By":requestedBy, "Requested At":new Date(), "Status":EMAIL_QUEUE_STATUSES.QUEUED, "Attempts":0 }]);
  if (!isEmailDeliveryPaused_()) ensureEmailQueueWorkerScheduled_(EMAIL_QUEUE_RETRY_DELAY_MS);
  return true;
}

// Called by the queue worker for new Reviewers and Admins. Name, role, link and sign-in steps only: no passwords, no applicant data.
function sendReviewerWelcomeEmailUnlocked_(ss, reviewerEmail, actorEmail) {
  const email = normalizeEmail_(reviewerEmail);
  CacheService.getScriptCache().remove(CACHE.USERS);
  const user = getUserByEmail_(email);
  if (!user || !["REVIEWER", "ADMIN"].includes(user.role)) return { skipped:"Skipped because this account is not an active Reviewer or Admin." };
  const template = getEmailTemplate_("TPL-REVIEWER-WELCOME");
  const rendered = renderBilingualEmailTemplate_(template, { name:user.fullName || email, role:user.role === "ADMIN" ? "Admin" : "Reviewer", dashboardLink:REVIEWER_DASHBOARD_URL, email });
  const logSheet = requireSheet_(ss, SHEETS.EMAIL_LOG);
  const attempt = createEmailAttempt_(logSheet, email, "REVIEWER_WELCOME", template.templateId, email, rendered.subject, actorEmail,
    JSON.stringify(["REVIEWER_WELCOME", email, "WELCOME"]));
  deliverEmailAttempt_(logSheet, attempt, email, rendered.subject, rendered.plainBody,
    { htmlBody:rendered.htmlBody, name:getSetting_("SYSTEM_NAME") || "DD Classroom Admissions" });
  if (!attempt.reconciled) {
    appendAuditLog_(requireSheet_(ss, SHEETS.AUDIT_LOG), "", actorEmail, "REVIEWER_WELCOME_SENT", "", email, "Welcome email sent to the new user.");
  }
  return { sent:true };
}

function updateEmailQueueRow_(sheet, row, updates) {
  updateRowFields_(sheet, row, updates);
}

function recoverStaleEmailQueueItems_(sheet) {
  if (!sheet || sheet.getLastRow() < 2) return;
  const h = getSheetHeaderMap_(sheet);
  const data = sheet.getRange(2, 1, sheet.getLastRow() - 1, h.headers.length).getValues();
  const si = requireHeaderIndex_(h, "Status");
  const li = requireHeaderIndex_(h, "Last Attempt At");
  const cutoff = Date.now() - 10 * 60 * 1000;
  data.forEach((row, index) => {
    if (normalizeUpper_(row[si]) !== EMAIL_QUEUE_STATUSES.PROCESSING) return;
    const last = row[li] instanceof Date ? row[li].getTime() : new Date(row[li]).getTime();
    if (!last || last < cutoff) {
      updateEmailQueueRow_(sheet, index + 2, {
        "Status": EMAIL_QUEUE_STATUSES.FAILED,
        "Error Message": "Email delivery outcome is uncertain. Interrupted worker requires administrator reconciliation before any further delivery."
      });
    }
  });
}

const EMAIL_DAILY_LIMIT = 1500;

function getSystemEmailDeliverySummary_(ss) {
  const timezone = ADMISSIONS_SCHEDULING_TIME_ZONE;
  const today = Utilities.formatDate(new Date(), timezone, "yyyy-MM-dd");
  const summary = {
    remainingDailyQuota: getRemainingEmailQuotaSafe_(),
    sentToday: 0,
    totalSent: 0,
    failedToday: 0,
    queued: 0,
    processing: 0,
    queueFailed: 0,
    pending: 0
  };

  const emailLogSheet = ss.getSheetByName(SHEETS.EMAIL_LOG);
  if (emailLogSheet && emailLogSheet.getLastRow() >= 2) {
    const projection = getSheetProjectionReader_(emailLogSheet, ["Status", "Sent At"]);
    for (let i = 0; i < projection.count; i++) {
      const status = normalizeUpper_(projection.valueAt("Status", i));
      const sentAt = projection.valueAt("Sent At", i);
      let day = "";
      if (sentAt) {
        const date = sentAt instanceof Date ? sentAt : new Date(sentAt);
        if (!isNaN(date.getTime())) day = Utilities.formatDate(date, timezone, "yyyy-MM-dd");
      }

      if (status === EMAIL_STATUSES.SUCCESS) {
        summary.totalSent++;
        if (day === today) summary.sentToday++;
      } else if (status === EMAIL_STATUSES.FAILED && day === today) {
        summary.failedToday++;
      }
    }
  }

  const queueSheet = ss.getSheetByName(SHEETS.EMAIL_QUEUE);
  if (queueSheet && queueSheet.getLastRow() >= 2) {
    const projection = getSheetProjectionReader_(queueSheet, ["Status"]);
    for (let i = 0; i < projection.count; i++) {
      const status = normalizeUpper_(projection.valueAt("Status", i));
      if (status === EMAIL_QUEUE_STATUSES.QUEUED) summary.queued++;
      if (status === EMAIL_QUEUE_STATUSES.PROCESSING) summary.processing++;
      if (status === EMAIL_QUEUE_STATUSES.FAILED) summary.queueFailed++;
    }
  }

  summary.pending = summary.queued + summary.processing;
  // Mail goes out through GmailApp, so also count down from what the log shows as sent today.
  const byLog = Math.max(0, EMAIL_DAILY_LIMIT - summary.sentToday);
  summary.remainingDailyQuota = summary.remainingDailyQuota >= 0 ? Math.min(summary.remainingDailyQuota, byLog) : byLog;
  return summary;
}


// Why an Email Log row is stopping new sends. Empty means it needs no review.
function getEmailReconcileReason_(record, applicantHasTrackedSend) {
  if (record["Reconciled At"]) return "";
  const status = normalizeUpper_(record["Status"]);
  const type = normalizeUpper_(record["Email Type"]);
  if (status === EMAIL_STATUSES.SENDING) {
    // A newer row may be a send in progress. No execution outlives this wait.
    const startedAt = toTimestamp_(record["Sent At"]);
    if (startedAt !== null && Date.now() - startedAt < EMAIL_RECONCILE_WAIT_MS) return "";
    return "Send was interrupted. Outcome unknown.";
  }
  if (status === EMAIL_STATUSES.SUCCESS) {
    if (record["Delivery Key"] || applicantHasTrackedSend || !EMAIL_RECONCILE_TYPES.includes(type)) return "";
    return "Sent before delivery tracking existed.";
  }
  return record["Delivery Key"] ? "Send failed. Outcome unknown." : "";
}

function getStuckEmailAttempts() {
  requireRole_("ADMIN");
  const sheet = requireSheet_(SpreadsheetApp.getActiveSpreadsheet(), SHEETS.EMAIL_LOG);
  if (sheet.getLastRow() < 2) return { items:[], total:0 };
  const headerInfo = getSheetHeaderMap_(sheet);
  const data = sheet.getRange(2, 1, sheet.getLastRow() - 1, headerInfo.headers.length).getValues();
  const records = data.map(row => {
    const record = {};
    headerInfo.headers.forEach((header, index) => { record[header] = row[index]; });
    return record;
  });
  const tracked = new Set(records.filter(record => record["Delivery Key"]).map(record => record["Applicant ID"] + "|" + normalizeUpper_(record["Email Type"])));
  const items = [];
  records.forEach(record => {
    const reason = getEmailReconcileReason_(record, tracked.has(record["Applicant ID"] + "|" + normalizeUpper_(record["Email Type"])));
    if (reason) items.push({
      emailId:record["Email ID"], applicantId:record["Applicant ID"], emailType:record["Email Type"],
      recipient:record["Recipient Email"], sentAt:formatDateForWeb_(record["Sent At"]), reason
    });
  });
  return { items:items.slice(-200).reverse(), total:items.length };
}

// Clears one stuck attempt for a new send. Status and history stay as they are.
function reconcileEmailAttempt(emailId, note) {
  const admin = requireRole_("ADMIN");
  const id = (emailId || "").toString().trim();
  const reviewNote = (note || "").toString().replace(/^[=+\-@\s]+/, "").trim();
  if (!/^EML-\d+$/.test(id)) throw new Error("Select a valid email attempt.");
  if (reviewNote.length < 10) throw new Error("Write what you checked, in at least 10 characters.");
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) throw new Error("The email log is currently being updated. Please try again.");
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    selectionFenceSnapshot_(ss, true);
    const sheet = requireSheet_(ss, SHEETS.EMAIL_LOG);
    ensureHeadersOnSheet_(sheet, ["Reconciled At", "Reconciled By", "Reconciliation Note"]);
    const row = findRowByValue_(sheet, "Email ID", id);
    if (!row) throw new Error("That email attempt was not found.");
    const record = getRowObject_(sheet, row);
    if (record["Reconciled At"]) return { success:true, emailId:id, alreadyReviewed:true };
    const applicantId = record["Applicant ID"];
    const emailType = normalizeUpper_(record["Email Type"]);
    selectionFenceApplicants_(ss, [applicantId]);
    const tracked = getHistoryRowsForApplicant_(sheet, applicantId).some(item => item["Delivery Key"] && normalizeUpper_(item["Email Type"]) === emailType);
    const reason = getEmailReconcileReason_(record, tracked);
    if (!reason) throw new Error("This email attempt does not need review.");
    appendAuditLog_(requireSheet_(ss, SHEETS.AUDIT_LOG), applicantId, admin.email, "EMAIL_ATTEMPT_RECONCILED", record["Status"], "CLEARED_FOR_NEW_SEND", `${id} ${emailType}. ${reason} ${reviewNote}`);
    updateRowFields_(sheet, row, { "Reconciled At":new Date(), "Reconciled By":admin.email, "Reconciliation Note":reviewNote });
    SpreadsheetApp.flush();
    return { success:true, emailId:id };
  } finally {
    lock.releaseLock();
  }
}

function getSystemEmailDeliveryStats() {
  requireRole_("ADMIN");
  return getSystemEmailDeliverySummary_(SpreadsheetApp.getActiveSpreadsheet());
}


function getEmailQueueSummary_(ss) {
  const summary = {
    remainingDailyQuota: getRemainingEmailQuotaSafe_(),
    queued: 0,
    processing: 0,
    failed: 0,
    sentToday: 0,
    pending: 0,
    applicantStatus: {},
    groupStatus: {}
  };
  const sheet = ss.getSheetByName(SHEETS.EMAIL_QUEUE);
  if (!sheet || sheet.getLastRow() < 2) return summary;

  const projection = getSheetProjectionReader_(sheet,
    ["Applicant ID", "Email Type", "Exam Group ID", "Status", "Sent At"]);
  const today = Utilities.formatDate(new Date(), ADMISSIONS_SCHEDULING_TIME_ZONE, "yyyy-MM-dd");

  for (let i = 0; i < projection.count; i++) {
    if (normalizeUpper_(projection.valueAt("Email Type", i)) !== "ENTRY_EXAM") continue;
    const applicantId = (projection.valueAt("Applicant ID", i) || "").toString().trim();
    const groupId = (projection.valueAt("Exam Group ID", i) || "").toString().trim();
    const status = normalizeUpper_(projection.valueAt("Status", i));
    if (!summary.groupStatus[groupId]) summary.groupStatus[groupId] = { queued: 0, processing: 0, sent: 0, failed: 0, skipped: 0 };
    const group = summary.groupStatus[groupId];
    if (status === EMAIL_QUEUE_STATUSES.QUEUED) { summary.queued++; group.queued++; }
    if (status === EMAIL_QUEUE_STATUSES.PROCESSING) { summary.processing++; group.processing++; }
    if (status === EMAIL_QUEUE_STATUSES.FAILED) { summary.failed++; group.failed++; }
    if (status === EMAIL_QUEUE_STATUSES.SENT) group.sent++;
    if (status === EMAIL_QUEUE_STATUSES.SKIPPED) group.skipped++;
    const applicantKey = applicantId + "|" + groupId;
    if (applicantKey) summary.applicantStatus[applicantKey] = status;
    const sentAt = projection.valueAt("Sent At", i);
    if (status === EMAIL_QUEUE_STATUSES.SENT && sentAt) {
      const day = Utilities.formatDate(sentAt instanceof Date ? sentAt : new Date(sentAt), ADMISSIONS_SCHEDULING_TIME_ZONE, "yyyy-MM-dd");
      if (day === today) summary.sentToday++;
    }
  }
  summary.pending = summary.queued + summary.processing;
  return summary;
}

function getRemainingEmailQuotaSafe_() {
  try {
    return MailApp.getRemainingDailyQuota();
  } catch (err) {
    console.warn("Could not read MailApp daily quota:", err && err.message ? err.message : err);
    return -1;
  }
}

function isEmailQuotaError_(message) {
  return /quota|too many times|daily limit|service invoked too many/i.test(message || "");
}

function isRetryableEmailQueueError_(message) {
  return /temporar|internal error|timeout|timed out|service unavailable|try again|rate/i.test(message || "");
}

function clearEmailQueueWorkerTriggers_() {
  ScriptApp.getProjectTriggers().forEach(trigger => {
    if (!trigger.getHandlerFunction) return;
    const handler = trigger.getHandlerFunction();
    if (handler === EMAIL_QUEUE_WORKER_HANDLER || handler === EMAIL_QUEUE_LEGACY_WORKER_HANDLER) {
      ScriptApp.deleteTrigger(trigger);
    }
  });
}

function ensureEmailQueueWorkerScheduled_(delayMs) {
  // A coordinated, approved rollout replaces the legacy public clock handler.
  // Never infer trigger authorization from an event supplied by a browser.
  ScriptApp.getProjectTriggers().forEach(trigger => {
    if (trigger.getHandlerFunction && trigger.getHandlerFunction() === EMAIL_QUEUE_LEGACY_WORKER_HANDLER) {
      try { ScriptApp.deleteTrigger(trigger); } catch (_) {}
    }
  });

  const exists = ScriptApp.getProjectTriggers().some(trigger =>
    trigger.getHandlerFunction && trigger.getHandlerFunction() === EMAIL_QUEUE_WORKER_HANDLER
  );
  if (exists) return false;

  ScriptApp.newTrigger(EMAIL_QUEUE_WORKER_HANDLER)
    .timeBased()
    .after(Math.max(60 * 1000, Number(delayMs) || EMAIL_QUEUE_RETRY_DELAY_MS))
    .create();
  return true;
}

// Phase 5: one durable email attempt; ambiguous provider outcomes never auto-resend.
function deliverEmailAttempt_(sheet, attempt, recipient, subject, plainBody, options) {
  const key=attempt.deliveryKey || attempt.rowData?.object["Delivery Key"] || "";
  const digest=selectionJournalHash_([key])+"."+selectionJournalHash_([normalizeEmail_(recipient),subject,plainBody,options.htmlBody || "",options.name || ""]);
  if (attempt.reconciled) {
    if (attempt.deliveryHash!==digest) throw new Error("Email delivery outcome is uncertain. The original accepted message differs from the current request; reconcile before changing it.");
    return;
  }
  if (isEmailDeliveryPaused_()) {
    try {
      ensureHeadersOnSheet_(sheet,["Reconciled At","Reconciled By","Reconciliation Note"]);
      const row=attempt.row || findRowByValue_(sheet,"Email ID",attempt.emailId);
      if (row) updateRowFields_(sheet,row,{"Status":EMAIL_STATUSES.FAILED,"Error Message":"Not sent: outgoing email is paused.",
        "Reconciled At":new Date(),"Reconciled By":"SYSTEM","Reconciliation Note":"Not sent because outgoing email was paused. Cleared for a new send."});
    } catch (_) {}
    assertEmailDeliveryAllowed_();
  }
  if (!attempt.rowData || attempt.rowData.headerInfo.map["Delivery Hash"] == null) throw new Error("Email delivery outcome is uncertain. The durable attempt is incomplete.");
  updateRowFieldsFromData_(sheet,attempt.row,attempt.rowData,{"Delivery Hash":digest});
  SpreadsheetApp.flush();
  let accepted=false;
  try {
    GmailApp.sendEmail(recipient,subject,plainBody,options);accepted=true;
    updateEmailAttemptStatus_(sheet,attempt.emailId,EMAIL_STATUSES.SUCCESS,"");
    SpreadsheetApp.flush();
  } catch (err) {
    // Provider acceptance is known only inside this execution. Retry metadata once.
    if (accepted) {try {updateEmailAttemptStatus_(sheet,attempt.emailId,EMAIL_STATUSES.SUCCESS,"");SpreadsheetApp.flush();return;} catch (_) {}}
    const message="Email delivery outcome is uncertain. Do not resend automatically. Attempt "+attempt.emailId+": "+(err.message || err);
    try {const row=findRowByValue_(sheet,"Email ID",attempt.emailId);if(row)updateRowFields_(sheet,row,{"Error Message":message});SpreadsheetApp.flush();} catch (_) {}
    throw new Error(message);
  }
}
