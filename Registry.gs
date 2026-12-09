const HEADERS = {
  timestamp: 'Timestamp',
  total: 'How many total people are you bringing (including yourself)',
  cookie: 'What is the title of the cookie you are making?',
  cookies: 'What is the title of the cookie/cookies you are making? (separate by comma)',
  status: 'RSVP status',
  first: 'Registry first name',
  gluten: 'Gluten-free',
  dairy: 'Dairy-free',
  dietaryCredit: 'GF/DF tally credit'
};

function doGet() {
  try {
    return reply_(readRegistry_());
  } catch (error) {
    console.error(error.message);
    return reply_({ ok: false });
  }
}

function doPost(event) {
  try {
    const key = PropertiesService.getScriptProperties().getProperty('REGISTRY_KEY');
    if (!key || key.length < 32 || JSON.parse(event.postData.contents).key !== key) {
      return reply_({ ok: false });
    }
    return reply_(readRegistry_());
  } catch {
    return reply_({ ok: false });
  }
}

function readRegistry_() {
  const id = PropertiesService.getScriptProperties().getProperty('RESPONSE_SHEET_ID');
  const sheet = SpreadsheetApp.openById(id).getSheetByName('Form Responses 1');
  return summarize_(sheet.getDataRange().getDisplayValues());
}

function reply_(data) {
  return ContentService.createTextOutput(JSON.stringify(data))
    .setMimeType(ContentService.MimeType.JSON);
}

function summarize_(table) {
  const [headers, ...rows] = table;
  const column = Object.fromEntries(Object.entries(HEADERS).map(([key, title]) => [key, headers.findIndex(header => String(header).trim() === title)]));
  for (const key of ['timestamp', 'total']) {
    if (column[key] < 0) throw new Error(`Missing header: ${HEADERS[key]}`);
  }
  if (column.cookie < 0 && column.cookies < 0) throw new Error('Missing cookie title header');
  const text = value => String(value ?? '').trim().replace(/\s+/g, ' ');
  const normalized = value => text(value).normalize('NFKC').toLowerCase();
  const affirmative = value => ['yes', 'true'].includes(normalized(value));
  const varieties = new Set();
  const compatible = new Set();
  const partialCredit = new Set();
  const cookies = [];
  let attendees = 0;

  for (const row of rows) {
    if (!text(row[column.timestamp])) continue;
    const status = normalized(row[column.status]);
    if (status && !['yes', 'confirmed', 'attending'].includes(status)) continue;
    const partySize = Number(text(row[column.total]));
    attendees += Number.isSafeInteger(partySize) && partySize > 0 ? partySize : 1;

    const titles = text(row[column.cookies]) || text(row[column.cookie]);
    const names = new Map();
    for (const part of titles.split(',')) {
      const name = text(part);
      if (name && !names.has(normalized(name))) names.set(normalized(name), name);
    }

    // The form accepts family names. Only use the organizer-confirmed first-name column.
    const guest = text(row[column.first]).match(/^[\p{L}\p{M}][\p{L}\p{M}'’\-]*(?=\s|$)/u)?.[0] ?? '';
    // A dietary flag is confirmed only when it covers all cookies in the response.
    const glutenFree = affirmative(row[column.gluten]);
    const dairyFree = affirmative(row[column.dairy]);
    const glutenFreePlanned = !glutenFree && normalized(row[column.gluten]) === 'planned';
    for (const [key, name] of names) {
      varieties.add(key);
      if (glutenFree && dairyFree) compatible.add(key);
      if (text(row[column.dietaryCredit]) === '0.5') partialCredit.add(key);
      cookies.push({ name, guest, glutenFree, dairyFree, glutenFreePlanned });
    }
  }
  cookies.sort((a, b) => a.name.localeCompare(b.name));
  const halfCredit = [...partialCredit].filter(key => !compatible.has(key)).length / 2;
  return { ok: true, attendees, varieties: varieties.size, compatible: compatible.size,
    compatibleTally: compatible.size + halfCredit, cookies };
}
