'use strict';
// Generated from the current server's domain rules; browser demonstration only.
window.createRyokanDemo = function(initial) {
const uid = () => crypto.randomUUID();
const token = () => 'demo-' + uid();
const now = () => new Date().toISOString();
const clone = value => structuredClone(value);
const locales = ['ja', 'en', 'zh-Hans', 'zh-Hant', 'ko'];
const dayInJapan = (value = new Date()) => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Tokyo', year: 'numeric', month: '2-digit', day: '2-digit' }).format(value);
const validDate = value => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && Number.isFinite(Date.parse(`${value}T00:00:00Z`)) && new Date(`${value}T00:00:00Z`).toISOString().slice(0, 10) === value;
const nightCount = (start, end) => (Date.parse(`${end}T00:00:00Z`) - Date.parse(`${start}T00:00:00Z`)) / 86400000;
const validTime = value => typeof value === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(value);
function validateStay(value) {
  check(value && validDate(value.arrivalDate) && validDate(value.departureDate), '到着日と出発日を入力してください');
  const nights = nightCount(value.arrivalDate, value.departureDate);
  check(nights >= 1 && nights <= 365, '宿泊期間は1〜365泊で入力してください');
  check(validTime(value.checkoutTime) && locales.includes(value.locale), 'チェックアウト時刻・表示言語を確認してください');
  const guestName = str(value.guestName, 100); check(guestName, '代表者名を入力してください');
  return { arrivalDate: value.arrivalDate, departureDate: value.departureDate, checkoutTime: value.checkoutTime, guestName, guestCount: num(value.guestCount, 1, 20), locale: value.locale, needsReview: false };
}
function stayReady(r) { check(r.stay && !r.stay.needsReview, 'フロントで滞在日程を確認してください', 409); return r.stay; }
function stayDate(r, date) { const s = stayReady(r); check(validDate(date) && date >= s.arrivalDate && date <= s.departureDate, '滞在期間内の日付を選んでください'); return s; }
function slotFits(stay, date, slot) {
  if (!validDate(date) || date < stay.arrivalDate || date > stay.departureDate) return false;
  const end = slot.time.split('〜')[1];
  return date !== stay.departureDate || end <= stay.checkoutTime;
}
function translatedNames(value) {
  if (value === undefined) return {};
  check(value && typeof value === 'object' && !Array.isArray(value) && Object.keys(value).every(l => locales.includes(l) && l !== 'ja'), '翻訳言語が不正です');
  return Object.fromEntries(Object.entries(value).map(([l, text]) => [l, str(text, 200)]));
}
function advanceBookingBy(id) {
  const booking = store.advanceBookings.find(x => x.id === id); check(booking, '宿泊予約がありません', 404); return booking;
}
function pendingBooking(id, revision) { const booking = advanceBookingBy(id); check(booking.status === 'reserved', 'チェックイン前の宿泊予約のみ操作できます', 409); check(Number.isSafeInteger(revision) && revision === booking.revision, '別の操作で予約が更新されています。一覧へ戻って開き直してください', 409); return booking; }
function bookingEvent(booking, type, detail = {}) { booking.updatedAt = now(); booking.revision = (booking.revision || 0) + 1; booking.history.push({ type, at: booking.updatedAt, ...clone(detail) }); }
function facilitySlot(body) {
  const facility = store.sharedFacilities.find(f => f.id === body.facilityId); check(facility, '施設がありません');
  return { facility, slot: facility.slots[num(body.slotIndex, 0, facility.slots.length - 1)] };
}
function validateFacilityReservation(owner, facility, slot, date, excludeId = null) {
  check(facility.active !== false, 'この施設は新規予約の受付を停止しています', 409);
  check(slotFits(owner.stay, date, slot), 'チェックアウト時刻までに終了する滞在期間内の枠を選んでください');
  check(Date.parse(`${date}T${slot.time.slice(0, 5)}:00+09:00`) > Date.now(), 'この時間の予約受付は終了しました', 409);
  const others = store.facilityReservations.filter(x => x.id !== excludeId);
  check(!others.some(x => x.facilityId === facility.id && x.slotId === slot.id && (!x.date || x.date === date)), 'この枠は予約済み、または旧予約の日付確認待ちです', 409);
  const owns = x => owner.stayId ? x.stayId === owner.stayId && x.roomId === owner.roomId : x.advanceBookingId === owner.id;
  check(others.filter(x => x.facilityId === facility.id && owns(x)).length < facility.maxSlotsPerStay, '滞在中の予約上限です。既存の予約を取消・変更してください', 409);
}
function chargeFacility(r, reservation, facilityName, price) {
  if (price <= 0 || reservation.orderId) return;
  reservation.orderId = uid();
  r.orders.push({ id: reservation.orderId, facilityId: reservation.facilityId, reservationId: reservation.id, serviceDate: reservation.date, name: `${facilityName} ${reservation.date} ${reservation.time}`, quantity: 1, unitPrice: price, subtotal: price, served: true, createdAt: now() });
}
const receptionStates = ['available', 'break', 'off'];
function staffRecord(p) { return store.staffTerminals.find(t => t.id === p.terminal?.id && t.role === p.role); }
function registerStaffTerminal(p, initialStatus) {
  requireStaff(p); let t = staffRecord(p);
  check(!store.staffTerminals.some(t => t.id === p.terminal.id && t.role !== p.role), '端末の登録が別の役割と重複しています。画面を更新してください', 409);
  if (!t) { const base = p.role === 'front' ? 'フロント端末' : '送迎端末', name = [base, 'デモ端末'].includes(p.terminal.name) ? `${base} ${store.staffTerminals.filter(t => t.role === p.role).length + 1}` : p.terminal.name; t = { id: p.terminal.id, role: p.role, name, staffName: '', enabled: true, receivesFront: p.role === 'front', status: initialStatus === 'break' ? 'break' : 'available', revision: 0, createdAt: now(), updatedAt: now() }; store.staffTerminals.push(t); }
  return t;
}
function staffIsReceiving(t) { return !!(t?.enabled && t.status === 'available'); }
function staffMatchesTarget(t, target) { return target === 'front' ? t.receivesFront : target === 'driver' ? t.role === 'driver' : false; }
function staffCallBusy(t) { return [...calls.values()].some(c => c.status === 'connected' && [presence.get(c.caller)?.terminalId, presence.get(c.answerer)?.terminalId].includes(t.id)); }
function staffHasLiveScreen(t) { return [...presence.values()].some(info => info.terminalId === t.id && Date.now() - Date.parse(info.lastSeen) < 65000); }
function staffHasPush(t) { return store.pushSubscriptions.some(sub => sub.terminalId === t.id); }
function changeStaffTerminal(p, b, profile = false) {
  requireStaff(p); const t = store.staffTerminals.find(t => t.id === b.id); check(t, '端末が登録されていません', 404);
  check(p.role === 'front' || t.id === p.terminal?.id && t.role === p.role, 'ほかの端末を変更する権限がありません', 403);
  check(Number.isSafeInteger(b.revision) && b.revision === t.revision, '別の端末で受付状態が更新されています。最新の状態を確認してください', 409);
  if (profile) {
    const name = str(b.name, 40); check(name, '端末名を入力してください'); t.name = name; t.staffName = str(b.staffName || '', 40);
    if (b.enabled !== undefined) { requireFront(p); check(typeof b.enabled === 'boolean', '利用状態を確認してください'); t.enabled = b.enabled; if (!t.enabled) t.status = 'off'; }
  } else {
    if (b.status !== undefined) { check(receptionStates.includes(b.status), '受付状態を確認してください'); check(t.enabled, '利用停止中の端末です。管理設定で再開してください', 409); t.status = b.status; }
    if (b.receivesFront !== undefined) { requireFront(p); check(typeof b.receivesFront === 'boolean', '内線担当を確認してください'); t.receivesFront = b.receivesFront; }
    check(b.status !== undefined || b.receivesFront !== undefined, '変更する受付状態を指定してください');
  }
  t.revision++; t.updatedAt = now(); t.updatedBy = p.terminal?.id;
  const identity = { id: t.id, name: t.staffName ? `${t.staffName} / ${t.name}` : t.name };
  for (const entry of workSources(store)) if (entry.record.work?.owner?.id === t.id) entry.record.work.owner = identity;
  return { ok: true, terminal: clone(t) };
}
function receptionRoster() {
  return store.staffTerminals.map(t => { const online = staffHasLiveScreen(t), pushReady = staffHasPush(t), busy = staffCallBusy(t); return { ...t, online, pushReady, busy }; });
}
function receptionSummary(){const list=receptionRoster().filter(t=>t.enabled&&t.receivesFront);return {ready:list.filter(t=>t.status==='available'&&!t.busy&&(t.online||t.pushReady)).length,available:list.filter(t=>t.status==='available').length,online:list.filter(t=>t.status==='available'&&t.online&&!t.busy).length,break:list.filter(t=>t.status==='break').length,off:list.filter(t=>t.status==='off').length};}
const documentKinds = ['terms', 'rules', 'guide'];
const documentMaxBytes = 10 * 1024 * 1024;
function documentRecord(kind) { return { kind, revision: 0, sourceRevision: 0, versions: Object.fromEntries(locales.map(l => [l, { draft: null, published: null }])), history: [] }; }
function normalizeDocuments(data) {
  data.documents ||= [];
  for (const kind of documentKinds) { let d = data.documents.find(d => d.kind === kind); if (!d) { d = documentRecord(kind); data.documents.push(d); } d.revision ??= 0; d.sourceRevision ??= 0; d.history ||= []; d.versions ||= {}; for (const l of locales) d.versions[l] ||= { draft: null, published: null }; }
}
function documentBy(kind, revision) {
  const d = store.documents.find(d => d.kind === kind); check(d, '資料の種類を確認してください');
  check(Number.isSafeInteger(revision) && revision === d.revision, '別の端末で資料が更新されています。最新の状態を読み込み直してください', 409); return d;
}
function documentAvailable(d, locale) { const f = d.versions[locale]?.published; return !!(f?.enabled && (locale === 'ja' || d.versions.ja.published?.enabled && f.reviewedSourceRevision === d.sourceRevision)); }
function guestDocuments(data) {
  return data.documents.map(d => ({ kind: d.kind, sourceRevision: d.sourceRevision, versions: Object.fromEntries(locales.map(locale => { const f = d.versions[locale].published; return [locale, documentAvailable(d, locale) ? { status: 'available', file: { id: f.id, name: f.name, size: f.size, pageCount: f.pageCount, publishedAt: f.publishedAt } } : { status: f?.enabled && locale !== 'ja' ? 'review-required' : 'unavailable' }]; })) }));
}
function documentEvent(d, p, operation, locale, file) { d.revision++; d.history.push({ at: now(), operation, locale, operator: workOperator(p).name, file: file ? clone(file) : null }); }
function registerDocumentDraft(p, b, file) {
  requireFront(p); const d = documentBy(b.kind, b.revision); check(locales.includes(b.locale), '資料の言語を確認してください');
  check(file && /^[a-f0-9-]{36}$/.test(file.id) && typeof file.name === 'string' && /\.pdf$/i.test(file.name) && file.name.length <= 180 && !/[\x00-\x1f\x7f]/.test(file.name), 'PDFファイル名を確認してください');
  check(Number.isSafeInteger(file.size) && file.size > 0 && file.size <= documentMaxBytes && /^[a-f0-9]{64}$/.test(file.sha256), 'PDFは10MB以下で登録してください');
  const v = d.versions[b.locale]; if (v.draft) documentEvent(d, p, 'draft-replaced', b.locale, v.draft);
  v.draft = { ...file, uploadedAt: now(), sourceRevision: d.sourceRevision }; documentEvent(d, p, 'draft-uploaded', b.locale, v.draft); return { ok: true, file: clone(v.draft), revision: d.revision };
}
function changeDocument(p, b) {
  requireFront(p); const d = documentBy(b.kind, b.revision); check(locales.includes(b.locale), '資料の言語を確認してください'); const v = d.versions[b.locale];
  if (b.operation === 'publish') {
    check(b.reviewed === true, 'プレビューで内容を確認し、確認欄にチェックしてください');
    check(Number.isSafeInteger(b.sourceRevision) && b.sourceRevision === d.sourceRevision, '日本語原本が更新されています。内容を確認し直してください', 409);
    const file = v.draft || v.published; check(file && file.id === b.fileId, '公開するPDFが変更されています。最新の状態を確認してください', 409);
    if (b.locale !== 'ja') check(d.versions.ja.published?.enabled && d.sourceRevision > 0, '先に日本語原本を公開してください', 409);
    if (b.locale === 'ja' && (!v.published || v.published.sha256 !== file.sha256)) d.sourceRevision++;
    if (v.published && v.published.id !== file.id) documentEvent(d, p, 'published-replaced', b.locale, v.published);
    v.published = { ...file, enabled: true, reviewedSourceRevision: d.sourceRevision, reviewedAt: now(), publishedAt: now() }; v.draft = null;
    documentEvent(d, p, 'published', b.locale, v.published);
  } else if (b.operation === 'unpublish') { check(v.published?.enabled, 'この言語のPDFは公開されていません', 409); v.published.enabled = false; documentEvent(d, p, 'unpublished', b.locale, v.published); }
  else if (b.operation === 'discard') { check(v.draft, '下書きPDFがありません', 409); documentEvent(d, p, 'draft-discarded', b.locale, v.draft); v.draft = null; }
  else throw new Fault('資料の操作を確認してください');
  return { ok: true, revision: d.revision };
}
function readableDocument(p, id) {
  check(/^[a-f0-9-]{36}$/.test(id), '資料がありません', 404);
  if (p.role === 'front') { for (const d of store.documents) { const files = [...Object.values(d.versions).flatMap(v => [v.draft, v.published]), ...d.history.map(h => h.file)]; const file = files.find(f => f?.id === id); if (file) return file; } }
  else { requireRoom(p); for (const d of store.documents) for (const locale of locales) if (documentAvailable(d, locale) && d.versions[locale].published.id === id) return d.versions[locale].published; }
  throw new Fault('このPDFは公開されていないか、更新されています', 404);
}
const workPolicyDefaults = { escalationEnabled: true, orderWaitMins: 10, requestWaitMins: 5, workingWaitMins: 10, pickupLeadMins: 5 };
function workSources(data) {
  const entries = [], add = (kind, record, room = null) => { entries.push({ key: `${kind}:${room?.roomId || ''}:${record.id || room?.stayId || room?.roomId}`, kind, record, room }); };
  for (const record of data.arrivalAlerts) add('arrival', record);
  for (const record of data.activePickups) add('pickup', record);
  for (const record of data.requests) add('request', record, data.rooms.find(r => r.roomId === record.roomId));
  for (const room of data.rooms) { for (const record of room.orders) add('order', record, room); if (room.checkoutNotice) add('checkout', room.checkoutNotice, room); }
  for (const record of data.missedCalls.filter(c => c.target === 'front')) add('missed', record);
  return entries;
}
function workInfo(entry) {
  const done = entry.kind === 'order' ? entry.record.served : entry.record.done;
  return entry.record.work || { state: done ? 'done' : 'waiting', revision: 0, owner: null, startedAt: null, completedAt: done ? entry.record.resolvedAt || null : null, history: [] };
}
function workSummary(entry) {
  const { kind, record: r, room } = entry, meta = workInfo(entry);
  const titles = { arrival: 'お客様が到着しました', pickup: r.locationName, request: r.message, order: r.name ? `${r.name} × ${r.quantity}` : '', checkout: 'チェックアウト予定', missed: '不在着信・折り返し待ち' };
  const details = { arrival: `${{shuttle:'送迎車が玄関に到着',car:'自家用車・タクシーでご到着',entrance:'玄関QRから呼び出し'}[r.source] || ''} · ${r.party || ''}`, pickup: r.party || '', order: '', checkout: room?.stay?.checkoutTime ? `出発予定 ${room.stay.checkoutTime}` : '', request: '', missed: r.from || '' };
  return { key: entry.key, kind, id: r.id || room?.roomId, roomId: room?.roomId || (r.from?.startsWith('room:') ? r.from.slice(5) : null), stayId: room?.stayId || r.stayId || null, title: titles[kind], detail: details[kind], createdAt: r.createdAt || r.boardedAt || r.endedAt || null, eta: r.eta || null, subtotal: kind === 'order' ? r.subtotal : undefined, from: r.from, state: meta.state, revision: meta.revision, owner: meta.owner, startedAt: meta.startedAt, completedAt: meta.completedAt };
}
function workQueue(data) { return workSources(data).map(workSummary).filter(item => item.state !== 'done'); }
function workOperator(p) { const t = staffRecord(p); return t ? { id: t.id, name: t.staffName ? `${t.staffName} / ${t.name}` : t.name } : p.terminal || { id: 'front-legacy', name: 'フロント端末' }; }
function changeWork(entry, p, operation, revision, legacy = false) {
  const previous = workInfo(entry), operator = workOperator(p);
  if (!legacy) check(Number.isSafeInteger(revision) && revision === previous.revision, '別の端末で対応状況が変わりました。最新の状態を確認してください', 409);
  check(['start','complete','release','takeover','reopen'].includes(operation), '対応操作が不正です');
  if (entry.room) check(entry.room.active, 'この滞在は終了しています', 409);
  if (entry.kind === 'missed' && entry.record.stayId) check(store.rooms.some(r => r.active && r.stayId === entry.record.stayId), 'この滞在は終了しています', 409);
  const mine = previous.owner?.id === operator.id;
  if (operation === 'start') check(previous.state === 'waiting', 'すでに別のスタッフが対応しています', 409);
  if (operation === 'complete') check((legacy && previous.state === 'waiting') || previous.state === 'working' && mine, '対応開始した端末で完了するか、担当を引き継いでください', 409);
  if (operation === 'release') check(previous.state === 'working' && mine, 'この端末が担当している依頼だけ戻せます', 409);
  if (operation === 'takeover') check(previous.state === 'working' && !mine, '担当を引き継ぐ依頼を確認してください', 409);
  if (operation === 'reopen') check(previous.state === 'done', 'すでに完了が取り消されています', 409);
  const at = now(), next = { ...previous, revision: previous.revision + 1, history: [...previous.history, { at, operation, from: previous.state, by: operator, previousOwner: previous.owner }] };
  if (operation === 'complete') { next.state = 'done'; next.completedAt = at; next.completedBy = operator; }
  else if (operation === 'release') { next.state = 'waiting'; next.owner = null; next.startedAt = null; next.completedAt = null; }
  else { next.state = 'working'; next.owner = operator; next.startedAt = at; next.completedAt = null; }
  entry.record.work = next;
  if (entry.kind === 'order') entry.record.served = next.state === 'done'; else { entry.record.done = next.state === 'done'; if (next.state === 'done') entry.record.resolvedAt = at; else delete entry.record.resolvedAt; }
  return workSummary(entry);
}
function initialRoom(roomId) { return { roomId, name: '', enabled: true, active: false, token: null, accessCode: null, stayId: null, mealStyle: 'dining', vipPerks: { label: '', freeCategories: [], freeMenuIds: [], freeDrinkQuota: 0 }, freeDrinkUsed: 0, currentGuest: null, mealSchedule: null, orders: [], checkoutNotice: null, stay: null, advanceBookingId: null, mealSchedules: {}, housekeeping: {}, undatedMealSchedule: null }; }
function initialGuideFacilities(status = {}) { return [['bath','大浴場','available'],['privateBath','貸切風呂','available'],['dining','お食事処','open']].map(([id,name,fallback]) => ({ id, name, status: status[id] || fallback, hours: '', location: '', active: true })); }
function normalizeConfiguration(data) {
  data.staffTerminals ||= [];
  normalizeDocuments(data);
  data.notificationPolicy = { ...workPolicyDefaults, ...data.notificationPolicy }; data.pendingCallAlerts ||= []; data.defaultCheckoutTime ||= '10:00'; data.masterRevisions ||= {}; data.guideFacilities ||= initialGuideFacilities(data.facilityStatus);
  for (const room of data.rooms) { room.enabled ??= true; room.name ??= ''; }
  for (const facility of data.sharedFacilities) facility.active ??= true;
  for (const menu of data.menuItems) menu.drinkQuotaEligible ??= menu.category === 'ドリンク';
  return data;
}
function initialStore() {
  const slots = () => Array.from({ length: 10 }, (_, i) => {
    const format = n => `${String(Math.floor(n / 60)).padStart(2, '0')}:${String(n % 60).padStart(2, '0')}`;
    const start = 15 * 60 + i * 45;
    return { time: `${format(start)}〜${format(start + 45)}`, roomId: null, orderId: null };
  });
  return {
    schemaVersion: 2, notificationPolicy: { ...workPolicyDefaults }, pendingCallAlerts: [], supportedLocales: locales, documents: [], masterRevisions: {}, guideFacilities: initialGuideFacilities(), facilityReservations: [], advanceBookings: [], bookingSequence: 0,
    frontPin: '1234', defaultCheckoutTime: '10:00', roomMode: 'qr', defaultMealStyle: 'dining', vapidKeys: { publicKey: '' }, pushSubscriptions: [],
    facilityStatus: { bath: 'available', privateBath: 'available', dining: 'open' },
    guideInfo: { wifiSsid: 'Ryokan_Guest_FreeWiFi', wifiPass: 'omotenashi2026', houseRules: '館内は禁煙です。夜間はお静かにお過ごしください。', termsOfService: '宿泊約款はフロントで正式な内容に編集してください。' },
    pickupLocations: [{ id: 'loc_station', name: 'JR駅 お迎え', minutes: 10 }, { id: 'loc_airport', name: '空港 お迎え', minutes: 45 }],
    activePickups: [], arrivalAlerts: [], shuttleSchedules: [],
    sharedFacilities: [{ id: 'fac_hinoki', name: '家族風呂（檜の湯）', price: 0, slotDurationMins: 45, maxSlotsPerStay: 2, active: true, slots: slots() }, { id: 'fac_roten', name: '貸切露天風呂', price: 1500, slotDurationMins: 45, maxSlotsPerStay: 2, active: true, slots: slots() }],
    menuItems: [
      ...[['ice', '氷・冷水セット'], ['towel', '追加タオル'], ['yukata', '浴衣交換'], ['futon', '布団敷き'], ['noclean', '清掃不要']].map(([id, name]) => ({ id: `m_free_${id}`, category: '無料サービス', name, price: 0 })),
      { id: 'm_beer', category: 'ドリンク', name: '生ビール（中ジョッキ）', price: 880 },
      { id: 'm_juice', category: 'ドリンク', name: 'りんごジュース', price: 440 },
      { id: 'm_sashimi', category: '別注料理', name: '旬のお造り', price: 2200 },
      { id: 'm_late', category: 'オプション', name: 'レイトチェックアウト（1時間）', price: 2200 }
    ],
    rooms: Array.from({ length: 8 }, (_, i) => initialRoom(String(101 + i))),
    guestRegistryArchive: [], requests: [], chats: {}, missedCalls: [], callLogs: []
  };
}
const addDays = (date, days) => new Date(Date.parse(`${date}T00:00:00Z`) + days * 86400000).toISOString().slice(0, 10);
function sampleStore() {
  const s = initialStore(), today = dayInJapan(), tomorrow = addDays(today, 1);
  const month = new Date(`${today}T00:00:00Z`); month.setUTCDate(1); month.setUTCMonth(month.getUTCMonth() + 2); month.setUTCDate(Math.min(Number(today.slice(8)), new Date(Date.UTC(month.getUTCFullYear(), month.getUTCMonth() + 1, 0)).getUTCDate()));
  const future = month.toISOString().slice(0, 10);
  s.sampleCreatedOn = today;
  s.guideInfo = { wifiSsid: 'Ryokan_Sample_Guest', wifiPass: 'sample-stay-2026', houseRules: 'サンプルの利用規則です。館内は禁煙、夜間はお静かにお過ごしください。', termsOfService: 'サンプルの宿泊約款表示です。実際の宿泊契約には使用できません。' };
  for (const f of s.sharedFacilities) { f.nameTranslations = {}; for (const slot of f.slots) slot.id = uid(); }
  for (const m of s.menuItems) { m.nameTranslations = {}; m.active = true; m.drinkQuotaEligible = m.category === 'ドリンク'; }
  for (const r of s.rooms) Object.assign(r, { stay: null, advanceBookingId: null, mealSchedules: {}, housekeeping: {}, undatedMealSchedule: null });
  for (const [index, guestName, nights] of [[0, '山田（サンプル）', 3], [1, '鈴木（サンプル）', 1]]) {
    const r = s.rooms[index]; Object.assign(r, { active: true, stayId: uid(), token: token(), accessCode: 'DEMO101', checkedInAt: now(), stay: { arrivalDate: today, departureDate: addDays(today, nights), checkoutTime: '10:00', guestName, guestCount: 2, locale: 'ja', needsReview: false } });
  }
  const r = s.rooms[0];
  r.vipPerks = { label: 'ドリンク2杯付き', freeCategories: [], freeMenuIds: [], freeDrinkQuota: 2 }; r.freeDrinkUsed = 2;
  r.orders.push({ id: uid(), menuId: 'm_free_towel', name: '追加タオル', category: '無料サービス', quantity: 2, unitPrice: 0, freeQuantity: 0, subtotal: 0, vipApplied: false, served: false, createdAt: now() });
  r.orders.push({ id: uid(), menuId: 'm_beer', name: '生ビール（中ジョッキ）', category: 'ドリンク', quantity: 3, unitPrice: 880, freeQuantity: 2, subtotal: 880, vipApplied: false, served: false, createdAt: now() });
  r.mealSchedules[today] = { dinner: '18:30', breakfast: '', allergy: '卵（サンプル）' };
  r.mealSchedules[tomorrow] = { dinner: '19:00', breakfast: '08:00', allergy: '卵（サンプル）' };
  r.housekeeping[tomorrow] = { cleaning: 'none', towels: 2, note: '午後にタオルのお届けを希望（サンプル）' };
  for (const [facilityId, slotIndex] of [['fac_hinoki', 4], ['fac_roten', 6]]) {
    const f = s.sharedFacilities.find(x => x.id === facilityId), slot = f.slots[slotIndex];
    const reservation = { id: uid(), facilityId, slotId: slot.id, time: slot.time, date: tomorrow, roomId: r.roomId, stayId: r.stayId, orderId: null, needsDateConfirmation: false, unitPrice: f.price };
    chargeFacility(r, reservation, f.name, f.price); s.facilityReservations.push(reservation);
  }
  for (const [guestName, arrival, departure, slotIndex] of [['田中（2か月先のサンプル）', future, addDays(future, 3), 4], ['佐藤（本日到着のサンプル）', today, addDays(today, 2), 5]]) {
    const b = { id: uid(), reference: `R${String(++s.bookingSequence).padStart(6, '0')}`, status: 'reserved', stay: { arrivalDate: arrival, departureDate: departure, checkoutTime: '10:00', guestName, guestCount: 2, locale: 'ja', needsReview: false }, contact: 'サンプル連絡先', note: arrival === future ? '18時から貸切風呂を事前確保' : '到着時の客室選択・引継ぎを試せます', roomId: null, stayId: null, createdAt: now(), history: [] };
    bookingEvent(b, 'created');
    const f = s.sharedFacilities.find(x => x.id === 'fac_roten'), slot = f.slots[slotIndex];
    const reservation = { id: uid(), advanceBookingId: b.id, facilityId: f.id, facilityName: f.name, slotId: slot.id, time: slot.time, date: arrival === future ? arrival : tomorrow, unitPrice: f.price, roomId: null, stayId: null, orderId: null, needsDateConfirmation: false };
    bookingEvent(b, 'facility-reserved', { reservation }); s.advanceBookings.push(b); s.facilityReservations.push(reservation);
  }
  s.activePickups.push({ id: uid(), locationId: 'loc_station', locationName: 'JR駅 お迎え', minutes: 10, party: '送迎サンプル・2名', boardedAt: now(), eta: new Date(Date.now() + 8 * 60000).toISOString(), done: false });
  s.arrivalAlerts.push({ id: uid(), source: 'car', party: '到着サンプル・4名', createdAt: now(), done: false });
  s.shuttleSchedules.push({ id: uid(), time: '09:00', destination: 'JR駅', note: '要予約（サンプル）' });
  return s;
}

class Fault extends Error { constructor(message, status = 400) { super(message); this.status = status; } }
function check(condition, message, status) { if (!condition) throw new Fault(message, status); }
function str(value, max = 500) { check(typeof value === 'string' && value.length <= max, '入力文字数・形式を確認してください'); return value.trim(); }
function num(value, min, max) { check(Number.isSafeInteger(value) && value >= min && value <= max, '数値の範囲を確認してください'); return value; }
function roomBy(id) { const room = store.rooms.find(r => r.roomId === id); check(room, '客室がありません', 404); return room; }

function requireFront(p) { check(p.role === 'front', 'フロント権限が必要です', 403); }
function requireStaff(p) { check(['front', 'driver'].includes(p.role), 'スタッフ権限が必要です', 403); }
function requireRoom(p) { check(p.role === 'room', '客室から操作してください', 403); return roomBy(p.roomId); }

const presence=new Map(),calls=new Map();
function endCall(){throw Error('音声通話は本体サーバーでご利用ください');}
function notify(){}
async function push(){}
let store=normalizeConfiguration(initial || sampleStore());
const safeRoom = (r, staff = false) => { const { token: ignored, accessCode: ignored2, ...rest } = r; const clean = value => { if (!value || staff) return value; const { work, ...visible } = value; return visible; }; return { ...rest, orders: rest.orders.map(clean), checkoutNotice: clean(rest.checkoutNotice) }; };
function state(p) {
  const common = { defaultCheckoutTime: store.defaultCheckoutTime, guideFacilities: store.guideFacilities.filter(f => f.active), supportedLocales: locales, today: dayInJapan(), roomMode: store.roomMode, defaultMealStyle: store.defaultMealStyle, facilityStatus: store.facilityStatus, guideInfo: store.guideInfo, menuItems: p.role === 'front' ? store.menuItems : store.menuItems.filter(m => m.active), vapidPublicKey: store.vapidKeys.publicKey, iceServers: [] };
  if (p.role === 'front') {
    const { frontPin, vapidKeys, pushSubscriptions, rooms, ...rest } = store;
    const queue = workQueue(store), recentWork = workSources(store).map(workSummary).filter(item => item.state === 'done' && item.completedAt).sort((a,b) => Date.parse(b.completedAt)-Date.parse(a.completedAt)).slice(0,20);
    for (const c of calls.values()) if (c.target === 'front') queue.push({ key: 'call:' + c.id, kind: 'call', id: c.id, title: '内線着信', detail: c.fromLabel, from: c.fromLabel, roomId: c.fromLabel.startsWith('room:') ? c.fromLabel.slice(5) : null, state: c.status === 'ringing' ? 'waiting' : 'working', owner: c.owner || null, createdAt: c.startedAt, startedAt: c.answeredAt || null, revision: 0 });
    return { ...rest, ...common, staffSelf: staffRecord(p), staffReceptionSummary: receptionSummary(), staffTerminals: receptionRoster(), workQueue: queue, recentWork, operator: workOperator(p), serverTime: now(), guideFacilities: store.guideFacilities, rooms: rooms.map(r => safeRoom(r, true)), presence: [...presence.values()], ongoingCalls: [...calls.values()].map(c => ({ id: c.id, from: c.fromLabel, target: c.target, status: c.status })) };
  }
  if (p.role === 'driver') return { ...common, staffSelf: staffRecord(p), staffReceptionSummary: receptionSummary(), pickupLocations: store.pickupLocations, activePickups: store.activePickups, arrivalAlerts: store.arrivalAlerts, shuttleSchedules: store.shuttleSchedules, missedCalls: store.missedCalls.filter(c => c.target === 'driver'), callLogs: store.callLogs.filter(c => c.from === 'driver' || c.target === 'driver') };
  const r = requireRoom(p);
  return { ...common, documents: guestDocuments(store), room: safeRoom(r), sharedFacilities: store.sharedFacilities.filter(f => f.active !== false || store.facilityReservations.some(x => x.facilityId === f.id && x.roomId === r.roomId && x.stayId === r.stayId)).map(f => ({ ...f, slots: f.slots.map(s => ({ id: s.id, time: s.time, roomId: null })) })), facilityReservations: store.facilityReservations.filter(x => !x.date || (!r.stay?.needsReview && x.date >= r.stay.arrivalDate && x.date <= r.stay.departureDate)).map(x => x.stayId === r.stayId && x.roomId === r.roomId ? { ...x, orderId: undefined } : { facilityId: x.facilityId, slotId: x.slotId, date: x.date, roomId: 'occupied', needsDateConfirmation: x.needsDateConfirmation }), chats: store.chats[r.roomId] || [], requests: store.requests.filter(x => x.roomId === r.roomId).map(({work,...visible})=>visible), missedCalls: store.missedCalls.filter(c => c.target === `room:${r.roomId}` && c.stayId === r.stayId) };
}

function run(p,b){
  let result = { ok: true };
  const before = clone(store);
  try {
  switch (b.type) {
    case 'document': { result = changeDocument(p, b); break; }
    case 'work': {
      requireFront(p); const entry = workSources(store).find(item => item.key === b.key); check(entry, 'この依頼は滞在終了などで一覧から外れています', 404);
      result = { ok: true, item: changeWork(entry, p, b.operation, b.revision) }; break;
    }
    case 'staff-reception': { result = changeStaffTerminal(p, b); break; }
    case 'staff-profile': { result = changeStaffTerminal(p, b, true); break; }

    case 'booking-create': case 'booking-update': {
      requireFront(p); const existing = b.type === 'booking-update' ? pendingBooking(b.id, b.revision) : null;
      const stay = validateStay(b.stay); check(stay.departureDate >= dayInJapan(), '出発日が過去の宿泊予約は登録できません');
      const contact = str(b.contact || '', 200), note = str(b.note || '', 1000);
      if (b.type === 'booking-create') {
        const booking = { id: uid(), reference: `R${String(++store.bookingSequence).padStart(6, '0')}`, status: 'reserved', stay, contact, note, roomId: null, stayId: null, createdAt: now(), history: [] };
        bookingEvent(booking, 'created'); store.advanceBookings.push(booking); result = { ok: true, id: booking.id };
      } else {
        const booking = existing;
        const held = store.facilityReservations.filter(x => x.advanceBookingId === booking.id);
        const changes = b.facilityChanges || [];
        check(Array.isArray(changes) && changes.length <= held.length && new Set(changes.map(x => x.reservationId)).size === changes.length && changes.every(x => held.some(h => h.id === x.reservationId)), '変更する施設予約を確認してください');
        const proposed = held.map(previous => {
          const change = changes.find(x => x.reservationId === previous.id);
          if (!change) return { reservation: previous, changed: false };
          const { facility, slot } = facilitySlot(change);
          const reservation = { ...previous, facilityId: facility.id, facilityName: facility.name, slotId: slot.id, time: slot.time, date: change.date, unitPrice: facility.id === previous.facilityId ? previous.unitPrice : facility.price };
          return { reservation, changed: reservation.date !== previous.date || reservation.slotId !== previous.slotId || reservation.facilityId !== previous.facilityId };
        });
        for (const { reservation: x } of proposed) check(slotFits(stay, x.date, x), `${x.date} ${x.time} の施設予約があります。施設の予約日も新しい宿泊日程に合わせて変更してください`, 409);
        store.facilityReservations = store.facilityReservations.filter(x => x.advanceBookingId !== booking.id);
        for (const item of proposed.filter(x => !x.changed)) store.facilityReservations.push(item.reservation);
        for (const { reservation: x } of proposed.filter(x => x.changed)) {
          const facility = store.sharedFacilities.find(f => f.id === x.facilityId), slot = facility.slots.find(s => s.id === x.slotId);
          validateFacilityReservation({ ...booking, stay }, facility, slot, x.date); store.facilityReservations.push(x);
        }
        if (proposed.some(x => x.changed)) bookingEvent(booking, 'facilities-rescheduled', { previous: held, reservations: proposed.map(x => x.reservation) });
        bookingEvent(booking, 'updated', { previousStay: booking.stay, stay }); Object.assign(booking, { stay, contact, note });
      } break;
    }
    case 'booking-cancel': {
      requireFront(p); const booking = pendingBooking(b.id, b.revision); const released = store.facilityReservations.filter(x => x.advanceBookingId === booking.id);
      bookingEvent(booking, 'cancelled', { released }); booking.status = 'cancelled';
      store.facilityReservations = store.facilityReservations.filter(x => x.advanceBookingId !== booking.id); break;
    }
    case 'booking-reserve': case 'booking-reservation-update': {
      requireFront(p); const booking = pendingBooking(b.id, b.revision); const { facility, slot } = facilitySlot(b);
      const previous = b.type === 'booking-reservation-update' ? store.facilityReservations.find(x => x.id === b.reservationId && x.advanceBookingId === booking.id) : null;
      check(b.type !== 'booking-reservation-update' || previous, '変更する施設予約がありません', 404);
      validateFacilityReservation(booking, facility, slot, b.date, previous?.id);
      const unitPrice = previous?.facilityId === facility.id ? previous.unitPrice : facility.price;
      if (b.quotedPrice !== undefined) check(b.quotedPrice === unitPrice, '施設の料金が更新されています。料金を確認してもう一度予約してください', 409);
      const reservation = { id: previous?.id || uid(), advanceBookingId: booking.id, facilityId: facility.id, facilityName: facility.name, slotId: slot.id, time: slot.time, date: b.date, roomId: null, stayId: null, orderId: null, needsDateConfirmation: false, unitPrice };
      bookingEvent(booking, previous ? 'facility-changed' : 'facility-reserved', { previous, reservation });
      if (previous) store.facilityReservations[store.facilityReservations.indexOf(previous)] = reservation; else store.facilityReservations.push(reservation);
      result = { ok: true, reservationId: reservation.id }; break;
    }
    case 'booking-cancel-reservation': {
      requireFront(p); const booking = pendingBooking(b.id, b.revision); const reservation = store.facilityReservations.find(x => x.id === b.reservationId && x.advanceBookingId === booking.id); check(reservation, '施設予約がありません', 404);
      bookingEvent(booking, 'facility-cancelled', { reservation }); store.facilityReservations = store.facilityReservations.filter(x => x.id !== reservation.id); break;
    }
    case 'checkin': case 'booking-checkin': {
      requireFront(p); const r = roomBy(str(b.roomId, 20)); check(r.enabled !== false, 'この客室は利用停止中です', 409); check(!r.active, 'チェックイン済みです');
      const booking = b.type === 'booking-checkin' ? pendingBooking(b.id, b.revision) : null;
      const stay = validateStay(booking ? booking.stay : b.stay);
      check(dayInJapan() >= stay.arrivalDate && dayInJapan() <= stay.departureDate, '到着日になってから、滞在期間内にチェックインしてください', 409);
      Object.assign(r, { active: true, stay, advanceBookingId: booking?.id || null, token: token(), accessCode: 'DEMO101', stayId: uid(), checkedInAt: now(), mealStyle: store.defaultMealStyle, vipPerks: { label: '', freeCategories: [], freeMenuIds: [], freeDrinkQuota: 0 }, freeDrinkUsed: 0, currentGuest: null, mealSchedule: null, mealSchedules: {}, housekeeping: {}, undatedMealSchedule: null, orders: [], checkoutNotice: null });
      if (booking) {
        for (const reservation of store.facilityReservations.filter(x => x.advanceBookingId === booking.id)) {
          reservation.roomId = r.roomId; reservation.stayId = r.stayId;
          chargeFacility(r, reservation, reservation.facilityName, reservation.unitPrice);
        }
        Object.assign(booking, { status: 'checked-in', roomId: r.roomId, stayId: r.stayId }); bookingEvent(booking, 'checked-in', { roomId: r.roomId, stayId: r.stayId });
      }
      store.chats[r.roomId] = []; result = { ok: true, accessCode: r.accessCode }; break;
    }
    case 'stay-update': {
      requireFront(p); const r = roomBy(b.roomId); check(r.active, '未チェックインです'); const stay = validateStay(b.stay);
      for (const booking of store.facilityReservations.filter(x => x.roomId === r.roomId && x.stayId === r.stayId && x.date)) check(slotFits(stay, booking.date, booking), `${booking.date} ${booking.time} の施設予約があります。先に取消・変更してください`, 409);
      for (const date of Object.keys(r.mealSchedules)) {
        const meal = r.mealSchedules[date];
        check(date >= stay.arrivalDate && date <= stay.departureDate && (date !== stay.departureDate || !meal.dinner) && (date !== stay.arrivalDate || !meal.breakfast), `${date} の食事予定があります。先に変更してください`, 409);
      }
      for (const date of Object.keys(r.housekeeping)) check(date >= stay.arrivalDate && date < stay.departureDate, `${date} の清掃希望があります。先に変更してください`, 409);
      r.stay = stay;
      if (r.advanceBookingId) { const booking = advanceBookingBy(r.advanceBookingId); bookingEvent(booking, 'stay-updated', { previousStay: booking.stay, stay }); booking.stay = clone(stay); }
      break;
    }
    case 'access-code': { requireFront(p); const r = roomBy(b.roomId); check(r.active, '未チェックインです'); result = { accessCode: r.accessCode }; break; }
    case 'checkout': {
      requireFront(p); const r = roomBy(b.roomId); check(r.active, '未チェックインです');
      store.guestRegistryArchive.push({ id: uid(), advanceBookingId: r.advanceBookingId || null, roomId: r.roomId, stayId: r.stayId, checkedInAt: r.checkedInAt, checkedOutAt: now(), stay: clone(r.stay), currentGuest: clone(r.currentGuest), mealSchedule: null, mealSchedules: clone(r.mealSchedules), undatedMealSchedule: clone(r.undatedMealSchedule), housekeeping: clone(r.housekeeping), facilityReservations: clone(store.facilityReservations.filter(x => x.roomId === r.roomId && x.stayId === r.stayId)), orders: clone(r.orders), requests: clone(store.requests.filter(x => x.roomId === r.roomId)), checkoutNotice: clone(r.checkoutNotice), total: r.orders.reduce((s, o) => s + o.subtotal, 0) });
      if (r.advanceBookingId) { const booking = advanceBookingBy(r.advanceBookingId); booking.status = 'checked-out'; bookingEvent(booking, 'checked-out'); }
      store.facilityReservations = store.facilityReservations.filter(x => x.roomId !== r.roomId);
      for (const c of [...calls.values()]) if (c.fromLabel === `room:${r.roomId}` || c.target === `room:${r.roomId}`) endCall(c, 'checkout');
      store.pushSubscriptions = store.pushSubscriptions.filter(s => s.target !== `room:${r.roomId}`);
      for (const missed of store.missedCalls) if (missed.stayId === r.stayId) {
        missed.done = true; if (missed.work) { missed.work.state = 'done'; missed.work.revision++; missed.work.completedAt = now(); } missed.resolvedAt = now(); missed.resolvedReason = 'checkout';
      }
      store.requests = store.requests.filter(x => x.roomId !== r.roomId); delete store.chats[r.roomId];
      Object.assign(r, { active: false, stay: null, advanceBookingId: null, token: null, accessCode: null, currentGuest: null, mealSchedule: null, mealSchedules: {}, undatedMealSchedule: null, housekeeping: {}, orders: [], checkoutNotice: null, freeDrinkUsed: 0 }); break;
    }
    case 'room-settings': {
      requireFront(p); const r = roomBy(b.roomId); check(['dining', 'room'].includes(b.mealStyle), '食事区分が不正です');
      const v = b.vipPerks; check(v && Array.isArray(v.freeCategories) && Array.isArray(v.freeMenuIds), '優待形式が不正です');
      check(v.freeCategories.every(c => store.menuItems.some(m => m.category === c)) && v.freeMenuIds.every(id => store.menuItems.some(m => m.id === id)), '優待対象がありません');
      r.mealStyle = b.mealStyle; r.vipPerks = { label: str(v.label, 100), freeCategories: [...new Set(v.freeCategories)], freeMenuIds: [...new Set(v.freeMenuIds)], freeDrinkQuota: num(v.freeDrinkQuota, 0, 100) }; break;
    }
    case 'order': {
      const r = requireRoom(p); const m = store.menuItems.find(m => m.id === b.menuId && m.active); check(m, '現在提供していないメニューです'); const qty = num(b.qty, 1, 20);
      const perk = r.vipPerks.freeCategories.includes(m.category) || r.vipPerks.freeMenuIds.includes(m.id);
      const freeQty = !perk && m.drinkQuotaEligible === true && m.price > 0 ? Math.min(qty, Math.max(0, r.vipPerks.freeDrinkQuota - r.freeDrinkUsed)) : 0;
      r.freeDrinkUsed += freeQty;
      r.orders.push({ id: uid(), menuId: m.id, name: m.name, category: m.category, quantity: qty, unitPrice: m.price, freeQuantity: perk ? qty : freeQty, subtotal: perk ? 0 : (qty - freeQty) * m.price, vipApplied: perk, served: false, createdAt: now() });
      notify('新しい注文', `${r.roomId}号室 ${m.name} × ${qty}`); break;
    }
    case 'serve': case 'comp': {
      requireFront(p); const r = roomBy(b.roomId); const o = r.orders.find(o => o.id === b.id); check(o, '明細がありません');
      if (b.type === 'serve') { const entry = workSources(store).find(x => x.kind === 'order' && x.record === o); result = { ok: true, item: changeWork(entry, p, 'complete', b.revision, b.revision === undefined) }; } else { if (!o.serviceApplied) o.originalSubtotal = o.subtotal; o.subtotal = 0; o.serviceApplied = true; o.serviceAppliedAt = now(); } break;
    }
    case 'reserve': case 'cancel-reservation': {
      const r = requireRoom(p); const f = store.sharedFacilities.find(f => f.id === b.facilityId); check(f, '施設がありません');
      const s = f.slots[num(b.slotIndex, 0, f.slots.length - 1)];
      if (b.type === 'reserve') {
        stayDate(r, b.date); validateFacilityReservation(r, f, s, b.date);
        const booking = { id: uid(), facilityId: f.id, slotId: s.id, time: s.time, date: b.date, roomId: r.roomId, stayId: r.stayId, orderId: null, needsDateConfirmation: false, unitPrice: f.price };
        chargeFacility(r, booking, f.name, f.price);
        store.facilityReservations.push(booking);
        if (r.advanceBookingId) bookingEvent(advanceBookingBy(r.advanceBookingId), 'facility-reserved-during-stay', { reservation: booking });
        notify('施設予約', `${r.roomId}号室 ${f.name} ${b.date} ${s.time}`);
      } else {
        check(validDate(b.date), '予約の日付を指定してください');
        const booking = store.facilityReservations.find(x => x.facilityId === f.id && x.slotId === s.id && x.date === b.date && x.roomId === r.roomId && x.stayId === r.stayId);
        check(booking, '自室の予約のみ取消できます', 403); r.orders = r.orders.filter(o => o.id !== booking.orderId); store.facilityReservations = store.facilityReservations.filter(x => x.id !== booking.id);
        if (r.advanceBookingId) bookingEvent(advanceBookingBy(r.advanceBookingId), 'facility-cancelled-during-stay', { reservation: booking });
      } break;
    }
    case 'reservation-date': {
      requireFront(p); const booking = store.facilityReservations.find(x => x.id === b.id); check(booking?.needsDateConfirmation, '日付未確認の予約がありません');
      const r = roomBy(booking.roomId); check(r.active && r.stayId === booking.stayId, '予約の滞在が無効です', 409);
      if (b.cancel === true) { r.orders = r.orders.filter(o => o.id !== booking.orderId); store.facilityReservations = store.facilityReservations.filter(x => x.id !== booking.id); break; }
      const stay = stayDate(r, b.date); check(slotFits(stay, b.date, booking), '滞在期間外の予約です');
      check(!store.facilityReservations.some(x => x.id !== booking.id && x.facilityId === booking.facilityId && x.slotId === booking.slotId && (!x.date || x.date === b.date)), '同じ時間の予約があります', 409);
      booking.date = b.date; booking.needsDateConfirmation = false;
      const order = r.orders.find(o => o.id === booking.orderId); if (order) { order.serviceDate = b.date; order.reservationId = booking.id; } break;
    }
    case 'front-cancel-reservation': {
      requireFront(p); const booking = store.facilityReservations.find(x => x.id === b.id); check(booking, '施設予約がありません', 404);
      const r = roomBy(booking.roomId); check(r.active && r.stayId === booking.stayId, '予約の滞在が無効です', 409);
      r.orders = r.orders.filter(o => o.id !== booking.orderId); store.facilityReservations = store.facilityReservations.filter(x => x.id !== booking.id);
      if (r.advanceBookingId) bookingEvent(advanceBookingBy(r.advanceBookingId), 'facility-cancelled-during-stay', { reservation: booking });
      break;
    }
    case 'meal': case 'meal-clear': {
      const r = p.role === 'front' ? roomBy(b.roomId) : requireRoom(p); check(r.active, '未チェックインです'); const stay = stayDate(r, b.date);
      if (b.type === 'meal-clear') { delete r.mealSchedules[b.date]; break; }
      const dinner = str(b.dinner, 5), breakfast = str(b.breakfast, 5);
      check((dinner === '' || validTime(dinner)) && (breakfast === '' || validTime(breakfast)), '食事時間を入力してください');
      check(b.date !== stay.arrivalDate || !breakfast, '到着日の朝食は対象外です'); check(b.date !== stay.departureDate || !dinner, '出発日の夕食は対象外です');
      r.mealSchedules[b.date] = { dinner, breakfast, allergy: str(b.allergy, 1000) };
      if (b.confirmUndated === true) { requireFront(p); r.undatedMealSchedule = null; } break;
    }
    case 'housekeeping': case 'housekeeping-clear': {
      const r = p.role === 'front' ? roomBy(b.roomId) : requireRoom(p); check(r.active, '未チェックインです'); const stay = stayDate(r, b.date); check(b.date < stay.departureDate, '出発日は清掃希望の対象外です');
      if (b.type === 'housekeeping-clear') { delete r.housekeeping[b.date]; break; }
      check(['standard', 'none'].includes(b.cleaning), '清掃の希望を選んでください');
      r.housekeeping[b.date] = { cleaning: b.cleaning, towels: num(b.towels, 0, 20), note: str(b.note || '', 500) }; break;
    }
    case 'registry': {
      const r = requireRoom(p); const g = b.guest; check(g && typeof g === 'object', '名簿を入力してください');
      const clean = {}; for (const k of ['name', 'address', 'phone', 'occupation', 'nationality']) { clean[k] = str(g[k], 500); check(clean[k], '必須項目を入力してください'); }
      clean.overseasResident = g.overseasResident === true; clean.passport = str(g.passport || '', 100); check(!clean.overseasResident || clean.passport, '海外居住者はパスポート番号を入力してください');
      check(typeof g.signature === 'string' && g.signature.length < 250000 && /^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(g.signature) && atob(g.signature.split(',')[1]).slice(0,8) === String.fromCharCode(137,80,78,71,13,10,26,10), '手書きサインが必要です');
      r.currentGuest = { ...clean, signature: g.signature, registeredAt: now() }; break;
    }
    case 'chat': {
      check(p.role === 'front' || p.role === 'room', '権限がありません', 403); const r = p.role === 'room' ? requireRoom(p) : roomBy(b.roomId); check(r.active, '未チェックインです');
      const message = str(b.message, 1000); check(message, 'メッセージを入力してください');
      (store.chats[r.roomId] ||= []).push({ id: uid(), from: p.role, message, createdAt: now() });
      if (p.role === 'room') { store.requests.push({ id: uid(), roomId: r.roomId, message: `チャット: ${message}`, done: false, createdAt: now() }); notify('客室チャット', `${r.roomId}号室 ${message}`); }
      else void push(`room:${r.roomId}`, 'フロントからのメッセージ', message); break;
    }
    case 'request': { const r = requireRoom(p); const message = str(b.message, 500); check(message, 'ご用命を入力してください'); store.requests.push({ id: uid(), roomId: r.roomId, message, done: false, createdAt: now() }); notify('客室からのご用命', `${r.roomId}号室 ${message}`); break; }
    case 'checkout-notice': { const r = requireRoom(p); check(!r.checkoutNotice, '連絡済みです'); r.checkoutNotice = { createdAt: now(), done: false }; notify('チェックアウト事前連絡', `${r.roomId}号室`); break; }
    case 'boarded': {
      requireStaff(p); const loc = store.pickupLocations.find(l => l.id === b.locationId); check(loc, '乗車場所がありません');
      store.activePickups.push({ id: uid(), locationId: loc.id, locationName: loc.name, minutes: loc.minutes, party: str(b.party, 100), boardedAt: now(), eta: new Date(Date.now() + loc.minutes * 60000).toISOString(), done: false }); notify('送迎乗車・準備連絡', `${loc.name}から約${loc.minutes}分で到着予定`); break;
    }
    case 'arrival': { requireStaff(p); check(['shuttle', 'car'].includes(b.source), '到着種別が不正です'); addArrival(b.source, str(b.party, 100)); break; }
    case 'resolve': {
      requireFront(p); const entry = workSources(store).find(x => x.kind === b.kind && (b.kind === 'checkout' ? x.room?.roomId === b.id : x.record.id === b.id)); check(entry, '通知がありません', 404);
      result = { ok: true, item: changeWork(entry, p, 'complete', b.revision, b.revision === undefined) }; break;
    }
    case 'settings': {
      requireFront(p);
      if (b.roomMode !== undefined || b.defaultMealStyle !== undefined) {
        check(['tablet', 'qr'].includes(b.roomMode) && ['dining', 'room'].includes(b.defaultMealStyle), '設定値が不正です');
        store.roomMode = b.roomMode; store.defaultMealStyle = b.defaultMealStyle;
      }
      if (b.notificationPolicy !== undefined) { const policy = b.notificationPolicy; check(typeof policy.escalationEnabled === 'boolean', '時間超過の強調をONまたはOFFで指定してください'); store.notificationPolicy = { escalationEnabled: policy.escalationEnabled, ...Object.fromEntries(Object.keys(workPolicyDefaults).filter(key => key !== 'escalationEnabled').map(key => [key, num(policy[key], 1, 1440)])) }; }
      if (b.defaultCheckoutTime !== undefined) { check(validTime(b.defaultCheckoutTime), '標準チェックアウト時刻を入力してください'); store.defaultCheckoutTime = b.defaultCheckoutTime; }
      if (b.pin) { check(/^\d{4}$/.test(b.pin), 'PINは4桁です'); store.frontPin = b.pin; }
      if (b.guideInfo !== undefined) { const g = b.guideInfo; check(g && typeof g === 'object', '館内案内を入力してください'); store.guideInfo = Object.fromEntries(['wifiSsid','wifiPass','houseRules','termsOfService'].map(k => [k, str(g[k], 20000)])); }
      if (b.facilityStatus !== undefined) check(JSON.stringify(b.facilityStatus) === JSON.stringify(store.facilityStatus), '営業状態は管理設定の「館内施設・営業案内」から変更してください', 409);
      break;
    }
    case 'masters': {
      requireFront(p); const kind = b.kind; check(['rooms', 'guideFacilities', 'menuItems', 'pickupLocations', 'shuttleSchedules', 'sharedFacilities'].includes(kind), 'マスターが不正です'); check(Array.isArray(b.items) && b.items.length <= 200, '最大200件です');
      const revision = store.masterRevisions[kind] || 0; check(Number.isSafeInteger(b.revision) && b.revision === revision, '別の端末で設定が更新されています。編集内容を控え、保存済みの内容に戻して開き直してください', 409);
      const ids = new Set(); const items = b.items.map(x => {
        check(x && typeof x === 'object' && !Array.isArray(x), 'マスター項目を確認してください'); const id = str(x.id, 80); check(id && !ids.has(id), 'IDが空または重複しています'); ids.add(id);
        if (kind === 'rooms') {
          check(/^\d{1,6}$/.test(id), '客室番号は1〜6桁の数字で入力してください');
          const old = store.rooms.find(r => r.roomId === id), enabled = x.enabled !== false;
          check(enabled || !old?.active && !store.facilityReservations.some(r => r.roomId === id), '滞在中・施設予約が残る客室は利用停止にできません', 409);
          return { ...(old || initialRoom(id)), name: str(x.name || '', 100), enabled };
        }
        if (kind === 'guideFacilities') { const name = str(x.name, 100); check(name, '施設名を入力してください'); check(['available','unavailable','open','closed'].includes(x.status), '営業状態を選んでください'); return { id, name, status: x.status, hours: str(x.hours || '', 100), location: str(x.location || '', 200), active: x.active !== false }; }

        if (kind === 'menuItems') { const name = str(x.name, 100), category = str(x.category, 60); check(name && category, 'サービス名とカテゴリを入力してください'); return { id, name, nameTranslations: translatedNames(x.nameTranslations), active: x.active !== false, drinkQuotaEligible: x.drinkQuotaEligible === true || x.drinkQuotaEligible === undefined && x.category === 'ドリンク', category, price: num(x.price, 0, 1000000) }; }
        if (kind === 'pickupLocations') { const name = str(x.name, 100); check(name, '送迎場所を入力してください'); return { id, name, minutes: num(x.minutes, 1, 300) }; }
        if (kind === 'shuttleSchedules') { check(validTime(x.time), '出発時刻を入力してください'); const destination = str(x.destination, 100); check(destination, '行き先を入力してください'); return { id, time: x.time, destination, note: str(x.note || '', 300) }; }
        check(Array.isArray(x.slots) && x.slots.length > 0 && x.slots.length <= 96, '施設の時間枠が必要です');
        const duration = num(x.slotDurationMins, 5, 180); const max = num(x.maxSlotsPerStay, 1, 20); const old = store.sharedFacilities.find(f => f.id === id);
        const seen = new Set(); let lastEnd = -1;
        const slots = x.slots.map(s => { const time = str(s.time, 30); const m = /^(\d{2}):(\d{2})〜(\d{2}):(\d{2})$/.exec(time); check(m, '時間枠は15:00〜15:45形式です'); const [h1, n1, h2, n2] = m.slice(1).map(Number); check(h1 <= 23 && h2 <= 24 && n1 < 60 && n2 < 60 && (h2 < 24 || n2 === 0), '時間枠が不正です'); const start = h1 * 60 + n1; const end = h2 * 60 + n2; check(end - start === duration && start >= lastEnd && !seen.has(time), '枠の長さ・順序・重複を確認してください'); seen.add(time); lastEnd = end; const prev = old?.slots.find(s => s.time === time); return { id: prev?.id || uid(), time, roomId: null, orderId: null }; });
        check(!store.facilityReservations.some(s => s.facilityId === id && !seen.has(s.time)), '予約中の時間枠は削除できません');
        check(!store.rooms.some(r => store.facilityReservations.filter(s => s.facilityId === id && s.roomId === r.roomId && s.stayId === r.stayId).length > max), '既存予約より少ない上限にはできません');
        check(!store.advanceBookings.some(b => b.status === 'reserved' && store.facilityReservations.filter(s => s.facilityId === id && s.advanceBookingId === b.id).length > max), '事前予約より少ない上限にはできません');
        const name = str(x.name, 100); check(name, '施設名を入力してください');
        return { id, name, active: x.active !== false, nameTranslations: translatedNames(x.nameTranslations), price: num(x.price, 0, 1000000), slotDurationMins: duration, maxSlotsPerStay: max, slots };
      });
      if (kind === 'sharedFacilities') check(!store.facilityReservations.some(s => !ids.has(s.facilityId)), '予約中の施設は削除できません');
      if (kind === 'rooms') for (const old of store.rooms) if (!ids.has(old.roomId)) { check(!old.active && !store.facilityReservations.some(r => r.roomId === old.roomId), '滞在中・施設予約が残る客室は削除できません', 409); items.push({ ...old, enabled: false }); }
      if (kind === 'guideFacilities') for (const old of store.guideFacilities) if (!ids.has(old.id)) items.push({ ...old, active: false });
      if (kind === 'sharedFacilities') for (const old of store.sharedFacilities) if (!ids.has(old.id)) items.push({ ...old, active: false });
      if (kind === 'menuItems') {
        for (const old of store.menuItems) if (!ids.has(old.id)) items.push({ ...old, active: false });
        for (const room of store.rooms.filter(r => r.active)) for (const old of store.menuItems) if (room.vipPerks.freeCategories.includes(old.category) && items.some(m => m.id === old.id && m.category !== old.category) && !room.vipPerks.freeMenuIds.includes(old.id)) room.vipPerks.freeMenuIds.push(old.id);
      }
      store[kind] = items; store.masterRevisions[kind] = revision + 1;
      if (kind === 'guideFacilities') store.facilityStatus = Object.fromEntries(store.guideFacilities.filter(f => ['bath','privateBath','dining'].includes(f.id)).map(f => [f.id, f.status]));
      break;
    }
    default: throw new Fault('操作が不明です');
  }
  return result;
  } catch (error) { store = before; throw error; }
}
function addArrival(source, party) { store.arrivalAlerts.push({ id: uid(), source, party, createdAt: now(), done: false }); notify('お客様到着・即時お出迎え', `${{ shuttle: '送迎車', car: '自家用車・タクシー', entrance: '玄関QR' }[source]} ${party}`); }

return {enroll:(p,status)=>registerStaffTerminal(p,status),presence:values=>{presence.clear();for(const value of values)presence.set(value.id,value);},upload:(p,b,file)=>{const before=clone(store);try{return registerDocumentDraft(p,b,file);}catch(error){store=before;throw error;}},file:(p,id)=>clone(readableDocument(p,id)),state:p=>clone(state(p)),run,read:()=>clone(store),reset:()=>{store=sampleStore();return clone(store);},arrival:(party)=>{addArrival('entrance',str(party||'玄関でお待ちです',100));return {ok:true};}};
};
