const HEADERS = {
  timestamp: 'Timestamp',
  guest: "What's your name / family name bringing cookies?",
  total: 'How many total people are you bringing (including yourself)',
  cookie: 'What is the title of the cookie you are making?',
  status: 'RSVP status',
  first: 'Registry first name',
  gluten: 'Gluten-free',
  dairy: 'Dairy-free'
};

function doPost(event) {
  try {
    const settings = PropertiesService.getScriptProperties();
    const key = settings.getProperty('REGISTRY_KEY');
    const request = JSON.parse(event.postData.contents);
    if (!key || key.length < 32 || request.key !== key) return reply_({ ok: false });

    const sheet = SpreadsheetApp.openById(settings.getProperty('RESPONSE_SHEET_ID'))
      .getSheetByName('Form Responses 1');
    return reply_(summarize_(sheet.getDataRange().getDisplayValues()));
  } catch {
    return reply_({ ok: false });
  }
}

function reply_(data) {
  return ContentService.createTextOutput(JSON.stringify(data))
    .setMimeType(ContentService.MimeType.JSON);
}

function summarize_(table) {
  const [headers, ...rows] = table;
  const column = Object.fromEntries(Object.entries(HEADERS).map(([key, title]) => [key, headers.indexOf(title)]));
  for (const key of ['timestamp', 'guest', 'total', 'cookie']) {
    if (column[key] < 0) throw new Error(`Missing header: ${HEADERS[key]}`);
  }
  const text = value => String(value ?? '').trim().replace(/\s+/g, ' ');
  const normalized = value => text(value).normalize('NFKC').toLowerCase();
  const affirmative = value => ['yes', 'true'].includes(normalized(value));
  const varieties = new Set();
  const compatible = new Set();
  const cookies = [];
  let attendees = 0;

  for (const row of rows) {
    if (!text(row[column.timestamp])) continue;
    const status = normalized(row[column.status]);
    if (status && !['yes', 'confirmed', 'attending'].includes(status)) continue;
    const partySize = Number(text(row[column.total]));
    attendees += Number.isSafeInteger(partySize) && partySize > 0 ? partySize : 1;

    const name = text(row[column.cookie]);
    if (!name) continue;

    // A family-name answer is ambiguous. Publish only an organizer-confirmed first name.
    const guest = text(row[column.first]).match(/^[\p{L}\p{M}][\p{L}\p{M}'’\-]*(?=\s|$)/u)?.[0] ?? '';
    const glutenFree = affirmative(row[column.gluten]);
    const dairyFree = affirmative(row[column.dairy]);
    const key = normalized(name);
    varieties.add(key);
    if (glutenFree && dairyFree) compatible.add(key);
    cookies.push({ name, guest, glutenFree, dairyFree });
  }
  cookies.sort((a, b) => a.name.localeCompare(b.name));
  return { ok: true, attendees, varieties: varieties.size, compatible: compatible.size, cookies };
}
