// Read-only endpoint for the weekly bill app: lists Perplexity credit purchases
// found in this Google account's Gmail. Returns only ids, times and amounts.
// Replace the key in your private copy. Never commit the real one.
var ACCESS_KEY = 'REPLACE_WITH_LONG_RANDOM_KEY';
var START_DATE = '2026/12/20'; // Gmail search bound; the app applies the exact Minsk-time start
var QUERY = 'from:team@mail.perplexity.ai {subject:purchase "Credits purchased"} newer_than:60d after:' + START_DATE;

function doGet(e) {
  var out;
  try {
    var key = (e && e.parameter && e.parameter.key) || '';
    out = ACCESS_KEY.length >= 32 && key === ACCESS_KEY
      ? { ok: true, purchases: listPurchases() }
      : { ok: false, error: 'forbidden' };
  } catch (err) {
    console.error(err);
    out = { ok: false, error: 'gmail' };
  }
  return ContentService.createTextOutput(JSON.stringify(out))
    .setMimeType(ContentService.MimeType.JSON);
}

function listPurchases() {
  var result = [], token;
  do {
    var page = Gmail.Users.Messages.list('me', { q: QUERY, maxResults: 100, pageToken: token });
    (page.messages || []).forEach(function (m) {
      var msg = Gmail.Users.Messages.get('me', m.id, { format: 'full' });
      var item = parsePurchase(bodyText(msg.payload));
      item.id = msg.id;
      item.time = Number(msg.internalDate);
      result.push(item);
    });
    token = page.nextPageToken;
  } while (token);
  return result;
}

// amount: null means "a purchase email arrived but its amount could not be read".
function parsePurchase(text) {
  var paid = text.match(/Amount paid:\s*(US\$|\$|€)\s*(\d[\d,]*(?:\.\d{1,2})?)/i);
  var credits = text.match(/Credits purchased:\s*(\d[\d,]*)/i);
  return {
    amount: paid && credits ? Number(paid[2].replace(/,/g, '')) : null,
    currency: paid && paid[1] === '€' ? 'EUR' : 'USD',
    credits: credits ? Number(credits[1].replace(/,/g, '')) : null
  };
}

function bodyText(payload) {
  var plain = [], html = [];
  (function walk(p) {
    if (!p) return;
    if (p.body && p.body.data) {
      var s = decode(p.body.data);
      if (p.mimeType === 'text/plain') plain.push(s);
      if (p.mimeType === 'text/html') html.push(s);
    }
    (p.parts || []).forEach(walk);
  })(payload);
  return (plain.join('\n') + '\n' + html.join('\n'))
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;|&#160;/g, ' ')
    .replace(/&#36;|&dollar;/g, '$')
    .replace(/\s+/g, ' ');
}

// The Gmail advanced service returns bodies as byte arrays; the raw API uses base64url.
function decode(data) {
  var bytes = typeof data === 'string' ? Utilities.base64DecodeWebSafe(data) : data;
  return Utilities.newBlob(bytes).getDataAsString('UTF-8');
}

// Run once from the editor to approve access and check the result.
function test() {
  console.log(JSON.stringify(listPurchases()));
}
