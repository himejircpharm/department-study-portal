/**
 * 部内勉強会 動画ポータル 閲覧状況・進捗集計・クラウド同期用 Google Apps Script
 *
 * 使い方:
 * 1. Google スプレッドシートを新規作成し、「拡張機能」→「Apps Script」を開く
 * 2. このファイルの内容を貼り付けて保存する
 * 3. 「デプロイ」→「新しいデプロイ」（更新時は「デプロイを管理」→編集→新バージョン）→ 種類「ウェブアプリ」を選択
 *    - 次のユーザーとして実行: 自分
 *    - アクセスできるユーザー: 全員
 * 4. 発行されたウェブアプリ URL を public/data/portal-config.json の trackingEndpoint に設定する
 */

var SUMMARY_SHEET = 'サマリー';
var PROGRESS_SHEET = '進捗一覧';
var LOG_SHEET = '操作ログ';
var ALLOWED_MEMBERS_SHEET = '許可メンバー';
var CONTENT_STATS_SHEET = 'コンテンツ別集計';

// 認証ロックアウト設定
var CLIENT_AUTH_FAIL_LIMIT = 5;
var CLIENT_AUTH_FAIL_TTL_SEC = 300;
var CLIENT_AUTH_LOCK_SHORT_SEC = 60;
var CLIENT_AUTH_LOCK_LONG_SEC = 300;
var GLOBAL_AUTH_FAIL_LIMIT = 100;
var GLOBAL_AUTH_LOCK_SEC = 60;

// セル文字数上限（50,000文字）に対する安全マージン
var MAX_CELL_JSON_LENGTH = 45000;
var MAX_RECENT_ITEMS = 12;

// ポータルデータの復号キー（private/encryption-key.txt の内容を設定するか、
// Apps Script のスクリプトプロパティ「DATA_DECRYPTION_KEY」に設定してください）
var DATA_DECRYPTION_KEY = 'REPLACE_WITH_DECRYPTION_KEY';

function doGet() {
  return ContentService.createTextOutput(
    JSON.stringify({
      status: 'ok',
      message: 'Study Portal API is running (auth-lockout + cloud-sync + staff-dedup + content-stats enabled)'
    })
  ).setMimeType(ContentService.MimeType.JSON);
}

function doPost(e) {
  var raw = e && e.postData && e.postData.contents ? e.postData.contents : '{}';
  var data;
  try {
    data = JSON.parse(raw);
  } catch (parseErr) {
    return jsonOutput_({ status: 'error', message: '不正なリクエスト形式です。' });
  }

  if (data && data.action === 'auth') {
    return handleAuth_(data);
  }

  if (data && data.action === 'sync_pull') {
    return handleSyncPull_(data);
  }

  var lock = LockService.getScriptLock();
  lock.waitLock(15000);

  try {
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    ensureSheets_(ss);

    var now = new Date();
    var clientId = String(data.clientId || 'unknown');
    var normalizedStaff = normalizeProgressStaffKey_(data.userName);
    var userName = normalizedStaff || '未設定';
    var eventType = String(data.eventType || 'visit');
    var syncMode = data.syncMode === 'replace' ? 'replace' : 'merge';
    var videoId = String(data.videoId || '');
    var videoTitle = String(data.videoTitle || '');
    var category = String(data.category || '');
    var totalVideos = Number(data.totalVideos || 0);

    var incomingWatched = sanitizeIdArray_(data.watchedIds);
    var hasFavoriteField = Array.isArray(data.favoriteIds);
    var incomingFavorites = hasFavoriteField ? sanitizeIdArray_(data.favoriteIds) : null;
    var hasNotesField = Boolean(data.notes && typeof data.notes === 'object' && !Array.isArray(data.notes));
    var incomingNotes = hasNotesField ? sanitizeNotesMap_(data.notes) : null;
    var hasRecentField = Array.isArray(data.recentHistory);
    var incomingRecent = hasRecentField ? sanitizeRecentList_(data.recentHistory) : null;

    var summarySheet = ss.getSheetByName(SUMMARY_SHEET);
    ensureSummaryTotalRow_(summarySheet, totalVideos);

    var progressSheet = ss.getSheetByName(PROGRESS_SHEET);
    var mergedResult = updateProgressSheet_(
      progressSheet,
      clientId,
      userName,
      now,
      syncMode,
      incomingWatched,
      incomingFavorites,
      incomingNotes,
      incomingRecent
    );
    syncExistingProgressFormulas_(progressSheet);

    var finalWatchedCount = mergedResult.watchedIds.length;
    var progressPct = totalVideos > 0 ? Math.round((finalWatchedCount / totalVideos) * 100) : 0;

    appendLogSheet_(
      ss.getSheetByName(LOG_SHEET),
      now,
      eventType,
      clientId,
      userName,
      videoId,
      videoTitle,
      category,
      finalWatchedCount,
      progressPct
    );

    if (
      eventType === 'video_open' ||
      eventType === 'watched' ||
      eventType === 'unwatched' ||
      eventType === 'progress_sync'
    ) {
      refreshContentStatsSheet_(ss);
    }

    return jsonOutput_({
      status: 'ok',
      watchedCount: finalWatchedCount
    });
  } catch (err) {
    return jsonOutput_({ status: 'error', message: String(err) });
  } finally {
    lock.releaseLock();
  }
}

function ensureSheets_(ss) {
  var progressSheet = ss.getSheetByName(PROGRESS_SHEET);
  if (!progressSheet) {
    progressSheet = ss.insertSheet(PROGRESS_SHEET);
    progressSheet.appendRow([
      '利用者ID',
      '職員番号',
      '視聴済み本数',
      '全動画数',
      '進捗率(%)',
      '最終アクセス日時',
      '視聴済み動画ID一覧',
      'お気に入りID一覧',
      'メモデータ(JSON)',
      '閲覧履歴(JSON)'
    ]);
    progressSheet.setFrozenRows(1);
    progressSheet.getRange('B:B').setNumberFormat('@');
  } else {
    ensureProgressColumns_(progressSheet);
  }

  var logSheet = ss.getSheetByName(LOG_SHEET);
  if (!logSheet) {
    logSheet = ss.insertSheet(LOG_SHEET);
    logSheet.appendRow([
      '日時',
      'イベント',
      '利用者ID',
      '職員番号',
      '動画ID',
      '動画タイトル',
      'カテゴリ',
      '視聴済み本数',
      '進捗率(%)'
    ]);
    logSheet.setFrozenRows(1);
  }

  var summarySheet = ss.getSheetByName(SUMMARY_SHEET);
  if (!summarySheet) {
    summarySheet = ss.insertSheet(SUMMARY_SHEET, 0);
    summarySheet.getRange('A1:B7').setValues([
      ['指標', '値'],
      ['総閲覧者数（ユニーク人数）', '=COUNTA(\'進捗一覧\'!A2:A)'],
      ['職員番号登録済み人数', '=COUNTIFS(\'進捗一覧\'!A2:A,"<>",\'進捗一覧\'!B2:B,"<>未設定")'],
      ['平均進捗率(%)', '=IFERROR(ROUND(AVERAGE(\'進捗一覧\'!E2:E),1),0)'],
      ['全動画完了者数(100%)', '=COUNTIF(\'進捗一覧\'!E2:E,100)'],
      ['累計操作イベント数', '=COUNTA(\'操作ログ\'!A2:A)'],
      ['現在の全動画数', 0]
    ]);
    summarySheet.setFrozenRows(1);
  }
  ensureSummaryPopularRows_(summarySheet);

  var membersSheet = ss.getSheetByName(ALLOWED_MEMBERS_SHEET);
  if (!membersSheet) {
    membersSheet = ss.insertSheet(ALLOWED_MEMBERS_SHEET);
    membersSheet.appendRow(['職員番号（6桁）', '備考（任意・画面非表示）']);
    membersSheet.setFrozenRows(1);
    membersSheet.getRange('A:A').setNumberFormat('@');
  }

  var statsSheet = ss.getSheetByName(CONTENT_STATS_SHEET);
  if (!statsSheet) {
    statsSheet = ss.insertSheet(CONTENT_STATS_SHEET);
    statsSheet.appendRow([
      '順位',
      'コンテンツID',
      'タイトル',
      'カテゴリ',
      '完了人数',
      '完了率(%)',
      '閲覧人数（ユニーク）',
      '累計アクセス回数',
      'お気に入り登録数',
      '最終閲覧日時'
    ]);
    statsSheet.setFrozenRows(1);
  }
}

function ensureSummaryPopularRows_(summarySheet) {
  if (!summarySheet) return;
  var label8 = summarySheet.getRange('A8').getValue();
  if (!label8) {
    summarySheet.getRange('A8:B8').setValues([
      ['最も完了数が多いコンテンツ', '=IFERROR(INDEX(\'コンテンツ別集計\'!C2:C,1),"-")']
    ]);
  }
  var label9 = summarySheet.getRange('A9').getValue();
  if (!label9) {
    summarySheet.getRange('A9:B9').setValues([
      ['集計対象コンテンツ数', '=COUNTA(\'コンテンツ別集計\'!B2:B)']
    ]);
  }
}

function ensureProgressColumns_(sheet) {
  var lastCol = Math.max(sheet.getLastColumn(), 7);
  var headers = sheet.getRange(1, 1, 1, Math.max(lastCol, 10)).getValues()[0];
  var expectedExtra = [
    { col: 8, label: 'お気に入りID一覧' },
    { col: 9, label: 'メモデータ(JSON)' },
    { col: 10, label: '閲覧履歴(JSON)' }
  ];
  for (var i = 0; i < expectedExtra.length; i++) {
    var item = expectedExtra[i];
    if (!headers[item.col - 1]) {
      sheet.getRange(1, item.col).setValue(item.label);
    }
  }
  sheet.getRange('B:B').setNumberFormat('@');
}

function jsonOutput_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(
    ContentService.MimeType.JSON
  );
}

function getDecryptionKey_() {
  var propKey = PropertiesService.getScriptProperties().getProperty('DATA_DECRYPTION_KEY');
  if (propKey && String(propKey).trim() !== '') {
    return String(propKey).trim();
  }
  if (
    DATA_DECRYPTION_KEY &&
    DATA_DECRYPTION_KEY !== 'REPLACE_WITH_DECRYPTION_KEY' &&
    String(DATA_DECRYPTION_KEY).trim() !== ''
  ) {
    return String(DATA_DECRYPTION_KEY).trim();
  }
  return '';
}

function normalizeStaffId_(raw) {
  var s = String(raw === undefined || raw === null ? '' : raw).trim();
  // 全角数字を半角に変換
  s = s.replace(/[０-９]/g, function (ch) {
    return String.fromCharCode(ch.charCodeAt(0) - 0xfee0);
  });
  return s;
}

/**
 * 進捗一覧シート用の職員番号正規化。
 * スプレッドシート上で先頭0が落ちた数値セル（1〜5桁）も6桁に補完する。
 */
function normalizeProgressStaffKey_(raw) {
  var s = normalizeStaffId_(raw);
  if (!s || s === '未設定') return '';
  if (/^\d{1,5}$/.test(s)) {
    return ('000000' + s).slice(-6);
  }
  return s;
}

function isAllowedStaffId_(sheet, staffId) {
  if (!sheet) return false;
  var lastRow = sheet.getLastRow();
  if (lastRow < 2) return false;

  var values = sheet.getRange(2, 1, lastRow - 1, 1).getValues();
  for (var i = 0; i < values.length; i++) {
    var cell = values[i][0];
    if (cell === '' || cell === null || cell === undefined) continue;
    var candidate = normalizeProgressStaffKey_(cell);
    if (candidate === staffId) {
      return true;
    }
  }
  return false;
}

function normalizeClientKey_(raw) {
  var s = String(raw === undefined || raw === null ? '' : raw).trim();
  s = s.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
  return s || 'anonymous';
}

function maskStaffIdForLog_(raw) {
  var s = normalizeStaffId_(raw);
  if (!s) return '未設定';
  if (s.length <= 2) return '****';
  return s.slice(0, 2) + '****';
}

function checkAuthRateLimit_(cache, clientKey) {
  var nowMs = Date.now();
  var lockUntilRaw = cache.get('auth_lock_until_' + clientKey);
  if (lockUntilRaw) {
    var lockUntilMs = Number(lockUntilRaw);
    if (lockUntilMs > nowMs) {
      return {
        limited: true,
        scope: 'client',
        retryAfterSeconds: Math.max(1, Math.ceil((lockUntilMs - nowMs) / 1000))
      };
    }
  }

  var globalFail = Number(cache.get('auth_global_fail_count') || '0');
  if (globalFail >= GLOBAL_AUTH_FAIL_LIMIT) {
    return {
      limited: true,
      scope: 'global',
      retryAfterSeconds: GLOBAL_AUTH_LOCK_SEC
    };
  }

  return { limited: false, retryAfterSeconds: 0 };
}

function recordAuthFailure_(cache, clientKey) {
  var failKey = 'auth_fail_' + clientKey;
  var clientFail = Number(cache.get(failKey) || '0') + 1;
  cache.put(failKey, String(clientFail), CLIENT_AUTH_FAIL_TTL_SEC);

  var globalFail = Number(cache.get('auth_global_fail_count') || '0') + 1;
  cache.put('auth_global_fail_count', String(globalFail), GLOBAL_AUTH_LOCK_SEC);

  var retryAfterSeconds = 0;
  if (clientFail >= CLIENT_AUTH_FAIL_LIMIT * 2) {
    retryAfterSeconds = CLIENT_AUTH_LOCK_LONG_SEC;
    cache.put(
      'auth_lock_until_' + clientKey,
      String(Date.now() + retryAfterSeconds * 1000),
      retryAfterSeconds
    );
  } else if (clientFail >= CLIENT_AUTH_FAIL_LIMIT) {
    retryAfterSeconds = CLIENT_AUTH_LOCK_SHORT_SEC;
    cache.put(
      'auth_lock_until_' + clientKey,
      String(Date.now() + retryAfterSeconds * 1000),
      retryAfterSeconds
    );
  } else if (globalFail >= GLOBAL_AUTH_FAIL_LIMIT) {
    retryAfterSeconds = GLOBAL_AUTH_LOCK_SEC;
  }

  return {
    clientFailCount: clientFail,
    globalFailCount: globalFail,
    retryAfterSeconds: retryAfterSeconds
  };
}

function clearClientAuthFailures_(cache, clientKey) {
  cache.remove('auth_fail_' + clientKey);
  cache.remove('auth_lock_until_' + clientKey);
}

function appendAuthAuditLog_(ss, eventType, clientKey, rawStaffId, reason) {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(3000)) {
    return;
  }
  try {
    var logSheet = ss.getSheetByName(LOG_SHEET);
    if (!logSheet) return;
    appendLogSheet_(
      logSheet,
      new Date(),
      eventType,
      clientKey,
      maskStaffIdForLog_(rawStaffId),
      '',
      '',
      reason,
      0,
      0
    );
  } catch (e) {
    // 監査ログ書き込み失敗時も認証応答は妨げない
  } finally {
    lock.releaseLock();
  }
}

function handleAuth_(data) {
  try {
    var cache = CacheService.getScriptCache();
    var clientKey = normalizeClientKey_(data && data.clientId);
    var rateCheck = checkAuthRateLimit_(cache, clientKey);
    if (rateCheck.limited) {
      var ssRate = SpreadsheetApp.getActiveSpreadsheet();
      ensureSheets_(ssRate);
      appendAuthAuditLog_(ssRate, 'auth_rate_limited', clientKey, data && data.staffId, rateCheck.scope || 'client');
      return jsonOutput_({
        status: 'denied',
        reason: 'rate_limited',
        retryAfterSeconds: rateCheck.retryAfterSeconds,
        message: '試行回数が上限に達しました。約' + rateCheck.retryAfterSeconds + '秒後に再度お試しください。'
      });
    }

    var staffId = normalizeStaffId_(data.staffId);
    if (!/^\d{6}$/.test(staffId)) {
      return jsonOutput_({
        status: 'denied',
        reason: 'invalid_format',
        message: '職員番号は6桁の数字で入力してください。'
      });
    }

    var ss = SpreadsheetApp.getActiveSpreadsheet();
    ensureSheets_(ss);

    var membersSheet = ss.getSheetByName(ALLOWED_MEMBERS_SHEET);
    if (!isAllowedStaffId_(membersSheet, staffId)) {
      var failInfo = recordAuthFailure_(cache, clientKey);
      appendAuthAuditLog_(
        ss,
        failInfo.retryAfterSeconds > 0 ? 'auth_rate_limited' : 'auth_denied',
        clientKey,
        staffId,
        'not_found'
      );
      if (failInfo.retryAfterSeconds > 0) {
        return jsonOutput_({
          status: 'denied',
          reason: 'rate_limited',
          retryAfterSeconds: failInfo.retryAfterSeconds,
          message: '試行回数が上限に達しました。約' + failInfo.retryAfterSeconds + '秒後に再度お試しください。'
        });
      }
      return jsonOutput_({
        status: 'denied',
        reason: 'not_found',
        message: '入力された職員番号は登録されていません。管理担当者までお問い合わせください。'
      });
    }

    var key = getDecryptionKey_();
    if (!key) {
      return jsonOutput_({
        status: 'error',
        message: 'サーバー側の復号キーが未設定です。管理担当者にお知らせください。'
      });
    }

    clearClientAuthFailures_(cache, clientKey);
    var remoteProgress = getStaffProgress_(ss.getSheetByName(PROGRESS_SHEET), staffId);

    return jsonOutput_({
      status: 'ok',
      staffId: staffId,
      decryptionKey: key,
      remoteProgress: remoteProgress
    });
  } catch (err) {
    return jsonOutput_({
      status: 'error',
      message: '認証処理中にエラーが発生しました: ' + String(err)
    });
  }
}

function handleSyncPull_(data) {
  try {
    var cache = CacheService.getScriptCache();
    var clientKey = normalizeClientKey_(data && data.clientId);
    var rateCheck = checkAuthRateLimit_(cache, clientKey);
    if (rateCheck.limited) {
      return jsonOutput_({
        status: 'denied',
        reason: 'rate_limited',
        retryAfterSeconds: rateCheck.retryAfterSeconds,
        message: '試行回数が上限に達しました。約' + rateCheck.retryAfterSeconds + '秒後に再度お試しください。'
      });
    }

    var staffId = normalizeProgressStaffKey_(data.staffId);
    if (!staffId) {
      return jsonOutput_({
        status: 'denied',
        reason: 'invalid_format',
        message: '職員番号が指定されていません。'
      });
    }

    var ss = SpreadsheetApp.getActiveSpreadsheet();
    ensureSheets_(ss);

    var membersSheet = ss.getSheetByName(ALLOWED_MEMBERS_SHEET);
    if (membersSheet && membersSheet.getLastRow() >= 2) {
      if (!/^\d{6}$/.test(staffId) || !isAllowedStaffId_(membersSheet, staffId)) {
        var failInfo = recordAuthFailure_(cache, clientKey);
        if (failInfo.retryAfterSeconds > 0) {
          return jsonOutput_({
            status: 'denied',
            reason: 'rate_limited',
            retryAfterSeconds: failInfo.retryAfterSeconds,
            message: '試行回数が上限に達しました。約' + failInfo.retryAfterSeconds + '秒後に再度お試しください。'
          });
        }
        return jsonOutput_({
          status: 'denied',
          reason: 'not_found',
          message: '登録されていない職員番号です。'
        });
      }
    }

    clearClientAuthFailures_(cache, clientKey);
    var remoteProgress = getStaffProgress_(ss.getSheetByName(PROGRESS_SHEET), staffId);
    return jsonOutput_({
      status: 'ok',
      staffId: staffId,
      remoteProgress: remoteProgress
    });
  } catch (err) {
    return jsonOutput_({
      status: 'error',
      message: '進捗データの取得中にエラーが発生しました: ' + String(err)
    });
  }
}

function sanitizeIdArray_(arr) {
  if (!Array.isArray(arr)) return [];
  var seen = {};
  var out = [];
  for (var i = 0; i < arr.length; i++) {
    var id = String(arr[i] || '').trim();
    if (id && !seen[id]) {
      seen[id] = true;
      out.push(id);
    }
  }
  return out;
}

function parseCsvIds_(text) {
  if (!text) return [];
  var parts = String(text).split(',');
  return sanitizeIdArray_(parts);
}

function unionIdArrays_(a, b) {
  return sanitizeIdArray_((a || []).concat(b || []));
}

function sanitizeNotesMap_(rawObj) {
  var result = {};
  if (!rawObj || typeof rawObj !== 'object' || Array.isArray(rawObj)) {
    return result;
  }
  var keys = Object.keys(rawObj);
  for (var i = 0; i < keys.length; i++) {
    var k = String(keys[i] || '').trim();
    var val = rawObj[k];
    if (!k || !val || typeof val !== 'object') continue;
    var text = typeof val.text === 'string' ? val.text : '';
    if (text.trim() === '') continue;
    var updatedAt = typeof val.updatedAt === 'string' && val.updatedAt
      ? val.updatedAt
      : new Date().toISOString();
    result[k] = { text: text, updatedAt: updatedAt };
  }
  return result;
}

function parseNotesCell_(cellValue) {
  if (!cellValue || typeof cellValue !== 'string') return {};
  var trimmed = cellValue.trim();
  if (!trimmed) return {};
  try {
    return sanitizeNotesMap_(JSON.parse(trimmed));
  } catch (e) {
    return {};
  }
}

function mergeNotesMaps_(baseMap, incomingMap) {
  var out = {};
  var base = baseMap || {};
  var inc = incomingMap || {};
  var keys = unionIdArrays_(Object.keys(base), Object.keys(inc));
  for (var i = 0; i < keys.length; i++) {
    var k = keys[i];
    var a = base[k];
    var b = inc[k];
    if (a && !b) {
      out[k] = a;
    } else if (!a && b) {
      out[k] = b;
    } else if (a && b) {
      var ta = Date.parse(a.updatedAt || '') || 0;
      var tb = Date.parse(b.updatedAt || '') || 0;
      out[k] = tb >= ta ? b : a;
    }
  }
  return out;
}

function serializeNotesCell_(notesMap) {
  var keys = Object.keys(notesMap || {});
  if (keys.length === 0) return '';
  var json = JSON.stringify(notesMap);
  if (json.length <= MAX_CELL_JSON_LENGTH) {
    return json;
  }
  // セル上限を超える場合は更新日時が新しいメモから優先保持する
  keys.sort(function (a, b) {
    var ta = Date.parse((notesMap[a] && notesMap[a].updatedAt) || '') || 0;
    var tb = Date.parse((notesMap[b] && notesMap[b].updatedAt) || '') || 0;
    return tb - ta;
  });
  var trimmedMap = {};
  for (var i = 0; i < keys.length; i++) {
    var k = keys[i];
    trimmedMap[k] = notesMap[k];
    if (JSON.stringify(trimmedMap).length > MAX_CELL_JSON_LENGTH) {
      delete trimmedMap[k];
      break;
    }
  }
  return JSON.stringify(trimmedMap);
}

function sanitizeRecentList_(rawList) {
  if (!Array.isArray(rawList)) return [];
  var map = {};
  for (var i = 0; i < rawList.length; i++) {
    var item = rawList[i];
    if (!item || typeof item !== 'object') continue;
    var vid = String(item.videoId || '').trim();
    if (!vid) continue;
    var openedAt = typeof item.openedAt === 'string' && item.openedAt
      ? item.openedAt
      : new Date().toISOString();
    var prev = map[vid];
    if (!prev || (Date.parse(openedAt) || 0) >= (Date.parse(prev.openedAt) || 0)) {
      map[vid] = { videoId: vid, openedAt: openedAt };
    }
  }
  var list = Object.keys(map).map(function (k) {
    return map[k];
  });
  list.sort(function (a, b) {
    return (Date.parse(b.openedAt) || 0) - (Date.parse(a.openedAt) || 0);
  });
  return list.slice(0, MAX_RECENT_ITEMS);
}

function parseRecentCell_(cellValue) {
  if (!cellValue || typeof cellValue !== 'string') return [];
  var trimmed = cellValue.trim();
  if (!trimmed) return [];
  try {
    return sanitizeRecentList_(JSON.parse(trimmed));
  } catch (e) {
    return [];
  }
}

function mergeRecentLists_(a, b) {
  return sanitizeRecentList_((a || []).concat(b || []));
}

function serializeRecentCell_(recentList) {
  if (!recentList || recentList.length === 0) return '';
  var json = JSON.stringify(recentList.slice(0, MAX_RECENT_ITEMS));
  return json.length <= MAX_CELL_JSON_LENGTH ? json : '';
}

/**
 * 指定された職員番号の複数行（過去端末分を含む）を横断して進捗データを統合取得する。
 */
function getStaffProgress_(sheet, staffId) {
  var targetKey = normalizeProgressStaffKey_(staffId);
  var empty = {
    watchedIds: [],
    favoriteIds: [],
    notes: {},
    recentHistory: []
  };
  if (!sheet || !targetKey) return empty;

  var lastRow = sheet.getLastRow();
  if (lastRow < 2) return empty;

  var numCols = Math.max(sheet.getLastColumn(), 10);
  var rows = sheet.getRange(2, 1, lastRow - 1, numCols).getValues();

  var watched = [];
  var favorites = [];
  var notes = {};
  var recent = [];
  var latestMs = 0;

  for (var i = 0; i < rows.length; i++) {
    var row = rows[i];
    var rowStaff = normalizeProgressStaffKey_(row[1]);
    if (rowStaff !== targetKey) continue;

    watched = unionIdArrays_(watched, parseCsvIds_(row[6]));
    favorites = unionIdArrays_(favorites, parseCsvIds_(row[7]));
    notes = mergeNotesMaps_(notes, parseNotesCell_(row[8]));
    recent = mergeRecentLists_(recent, parseRecentCell_(row[9]));

    var rowDate = row[5] instanceof Date ? row[5].getTime() : (Date.parse(String(row[5] || '')) || 0);
    if (rowDate > latestMs) {
      latestMs = rowDate;
    }
  }

  return {
    watchedIds: watched,
    favoriteIds: favorites,
    notes: notes,
    recentHistory: recent,
    updatedAt: latestMs > 0 ? new Date(latestMs).toISOString() : undefined
  };
}

function ensureSummaryTotalRow_(summarySheet, totalVideos) {
  if (!summarySheet) return;
  var label = summarySheet.getRange('A7').getValue();
  if (label !== '現在の全動画数') {
    summarySheet.getRange('A7').setValue('現在の全動画数');
  }
  if (totalVideos > 0) {
    summarySheet.getRange('B7').setValue(totalVideos);
  }
}

/**
 * 職員番号が設定されている場合は職員番号を主キーとして名寄せ（重複行の統合・削除）を行い、
 * 未設定の場合のみ clientId 単位で更新する。
 */
function updateProgressSheet_(
  sheet,
  clientId,
  userName,
  now,
  syncMode,
  incomingWatched,
  incomingFavorites,
  incomingNotes,
  incomingRecent
) {
  var lastRow = sheet.getLastRow();
  var staffKey = normalizeProgressStaffKey_(userName);
  var matchedRows = [];
  var existingWatched = [];
  var existingFavorites = [];
  var existingNotes = {};
  var existingRecent = [];

  if (lastRow >= 2) {
    var numCols = Math.max(sheet.getLastColumn(), 10);
    var values = sheet.getRange(2, 1, lastRow - 1, numCols).getValues();

    for (var i = 0; i < values.length; i++) {
      var row = values[i];
      var rowClientId = String(row[0] || '');
      var rowStaffKey = normalizeProgressStaffKey_(row[1]);

      var isMatch = false;
      if (staffKey) {
        // 同一職員番号の行、または同一ブラウザで職員番号未設定だった行を名寄せ対象にする
        if (rowStaffKey === staffKey || (!rowStaffKey && rowClientId === clientId)) {
          isMatch = true;
        }
      } else {
        if (!rowStaffKey && rowClientId === clientId) {
          isMatch = true;
        }
      }

      if (isMatch) {
        matchedRows.push(i + 2);
        existingWatched = unionIdArrays_(existingWatched, parseCsvIds_(row[6]));
        existingFavorites = unionIdArrays_(existingFavorites, parseCsvIds_(row[7]));
        existingNotes = mergeNotesMaps_(existingNotes, parseNotesCell_(row[8]));
        existingRecent = mergeRecentLists_(existingRecent, parseRecentCell_(row[9]));
      }
    }
  }

  var finalWatched = syncMode === 'replace'
    ? incomingWatched
    : unionIdArrays_(existingWatched, incomingWatched);

  var finalFavorites = incomingFavorites === null
    ? existingFavorites
    : syncMode === 'replace'
      ? incomingFavorites
      : unionIdArrays_(existingFavorites, incomingFavorites);

  var finalNotes = incomingNotes === null
    ? existingNotes
    : syncMode === 'replace'
      ? incomingNotes
      : mergeNotesMaps_(existingNotes, incomingNotes);

  var finalRecent = incomingRecent === null
    ? existingRecent
    : mergeRecentLists_(existingRecent, incomingRecent);

  var targetRow = matchedRows.length > 0 ? matchedRows[0] : lastRow + 1;
  var totalFormula = "='サマリー'!$B$7";
  var pctFormula = "=IFERROR(MIN(100,ROUND(C" + targetRow + "/'サマリー'!$B$7*100,0)),0)";

  sheet.getRange(targetRow, 2).setNumberFormat('@');
  sheet.getRange(targetRow, 1, 1, 10).setValues([[
    clientId,
    staffKey || '未設定',
    finalWatched.length,
    totalFormula,
    pctFormula,
    now,
    finalWatched.join(', '),
    finalFavorites.join(', '),
    serializeNotesCell_(finalNotes),
    serializeRecentCell_(finalRecent)
  ]]);

  // 複数端末利用で発生していた同一職員番号の重複行を下から削除して1行に集約する
  if (matchedRows.length > 1) {
    for (var d = matchedRows.length - 1; d >= 1; d--) {
      sheet.deleteRow(matchedRows[d]);
    }
  }

  return {
    watchedIds: finalWatched,
    favoriteIds: finalFavorites
  };
}

function syncExistingProgressFormulas_(sheet) {
  var lastRow = sheet.getLastRow();
  if (lastRow < 2) return;

  var formulas = sheet.getRange(2, 4, lastRow - 1, 2).getFormulas();
  var updates = [];
  var needsUpdate = false;

  for (var i = 0; i < formulas.length; i++) {
    var rowNum = i + 2;
    var expectedD = "='サマリー'!$B$7";
    var expectedE = "=IFERROR(MIN(100,ROUND(C" + rowNum + "/'サマリー'!$B$7*100,0)),0)";
    if (formulas[i][0] !== expectedD || formulas[i][1] !== expectedE) {
      needsUpdate = true;
    }
    updates.push([expectedD, expectedE]);
  }

  if (needsUpdate) {
    sheet.getRange(2, 4, lastRow - 1, 2).setFormulas(updates);
  }
}

function appendLogSheet_(
  sheet,
  now,
  eventType,
  clientId,
  userName,
  videoId,
  videoTitle,
  category,
  watchedCount,
  progressPct
) {
  sheet.appendRow([
    now,
    eventType,
    clientId,
    userName,
    videoId,
    videoTitle,
    category,
    watchedCount,
    progressPct
  ]);
}

function getOrCreateStatsEntry_(statsMap, videoId) {
  if (!statsMap[videoId]) {
    statsMap[videoId] = {
      videoId: videoId,
      title: '',
      category: '',
      completedUsers: {},
      viewerUsers: {},
      favoriteUsers: {},
      accessCount: 0,
      lastViewedMs: 0,
      lastViewedDate: ''
    };
  }
  return statsMap[videoId];
}

function refreshContentStatsSheet_(ss) {
  var statsSheet = ss.getSheetByName(CONTENT_STATS_SHEET);
  if (!statsSheet) return;

  var statsMap = {};

  // 既存集計シートのタイトル・カテゴリを退避（操作ログに無い古い完了データのメタ情報保持用）
  var existingLastRow = statsSheet.getLastRow();
  if (existingLastRow >= 2) {
    var existingRows = statsSheet.getRange(2, 1, existingLastRow - 1, 4).getValues();
    for (var ex = 0; ex < existingRows.length; ex++) {
      var exId = String(existingRows[ex][1] || '').trim();
      if (!exId) continue;
      var exEntry = getOrCreateStatsEntry_(statsMap, exId);
      if (existingRows[ex][2]) exEntry.title = String(existingRows[ex][2]);
      if (existingRows[ex][3]) exEntry.category = String(existingRows[ex][3]);
    }
  }

  // 進捗一覧から完了者・お気に入り・閲覧履歴ユーザーを集計
  var progressSheet = ss.getSheetByName(PROGRESS_SHEET);
  if (progressSheet && progressSheet.getLastRow() >= 2) {
    var pCols = Math.max(progressSheet.getLastColumn(), 10);
    var pRows = progressSheet.getRange(2, 1, progressSheet.getLastRow() - 1, pCols).getValues();
    for (var p = 0; p < pRows.length; p++) {
      var pRow = pRows[p];
      var userKey = normalizeProgressStaffKey_(pRow[1]) || String(pRow[0] || '').trim();
      if (!userKey) continue;

      var watchedIds = parseCsvIds_(pRow[6]);
      for (var w = 0; w < watchedIds.length; w++) {
        var wEntry = getOrCreateStatsEntry_(statsMap, watchedIds[w]);
        wEntry.completedUsers[userKey] = true;
        wEntry.viewerUsers[userKey] = true;
      }

      var favIds = parseCsvIds_(pRow[7]);
      for (var f = 0; f < favIds.length; f++) {
        var fEntry = getOrCreateStatsEntry_(statsMap, favIds[f]);
        fEntry.favoriteUsers[userKey] = true;
      }

      var recentItems = parseRecentCell_(pRow[9]);
      for (var r = 0; r < recentItems.length; r++) {
        var rItem = recentItems[r];
        var rEntry = getOrCreateStatsEntry_(statsMap, rItem.videoId);
        rEntry.viewerUsers[userKey] = true;
        var rMs = Date.parse(rItem.openedAt || '') || 0;
        if (rMs > rEntry.lastViewedMs) {
          rEntry.lastViewedMs = rMs;
          rEntry.lastViewedDate = new Date(rMs);
        }
      }
    }
  }

  // 操作ログから最新メタ情報・累計アクセス回数・ユニーク閲覧人数・最終閲覧日時を集計
  var logSheet = ss.getSheetByName(LOG_SHEET);
  if (logSheet && logSheet.getLastRow() >= 2) {
    var lRows = logSheet.getRange(2, 1, logSheet.getLastRow() - 1, 7).getValues();
    for (var l = 0; l < lRows.length; l++) {
      var lRow = lRows[l];
      var vid = String(lRow[4] || '').trim();
      if (!vid) continue;

      var entry = getOrCreateStatsEntry_(statsMap, vid);
      var title = String(lRow[5] || '').trim();
      var category = String(lRow[6] || '').trim();
      if (title) entry.title = title;
      if (category) entry.category = category;

      var evt = String(lRow[1] || '').trim();
      var lUserKey = normalizeProgressStaffKey_(lRow[3]) || String(lRow[2] || '').trim();

      if (evt === 'video_open') {
        entry.accessCount += 1;
      }
      if ((evt === 'video_open' || evt === 'watched') && lUserKey) {
        entry.viewerUsers[lUserKey] = true;
      }

      if (evt === 'video_open' || evt === 'watched') {
        var lDate = lRow[0];
        var lMs = lDate instanceof Date ? lDate.getTime() : (Date.parse(String(lDate || '')) || 0);
        if (lMs > entry.lastViewedMs) {
          entry.lastViewedMs = lMs;
          entry.lastViewedDate = new Date(lMs);
        }
      }
    }
  }

  // ソート用配列の生成（完了人数降順 -> 閲覧人数降順 -> 累計アクセス回数降順 -> お気に入り数降順 -> ID昇順）
  var entries = Object.keys(statsMap).map(function (id) {
    var e = statsMap[id];
    var completedCount = Object.keys(e.completedUsers).length;
    var viewerCount = Object.keys(e.viewerUsers).length;
    var favCount = Object.keys(e.favoriteUsers).length;
    return {
      videoId: e.videoId,
      title: e.title,
      category: e.category,
      completedCount: completedCount,
      viewerCount: Math.max(viewerCount, completedCount),
      accessCount: e.accessCount,
      favCount: favCount,
      lastViewedDate: e.lastViewedDate
    };
  }).filter(function (item) {
    return item.completedCount > 0 || item.viewerCount > 0 || item.accessCount > 0 || item.favCount > 0;
  });

  entries.sort(function (a, b) {
    if (b.completedCount !== a.completedCount) return b.completedCount - a.completedCount;
    if (b.viewerCount !== a.viewerCount) return b.viewerCount - a.viewerCount;
    if (b.accessCount !== a.accessCount) return b.accessCount - a.accessCount;
    if (b.favCount !== a.favCount) return b.favCount - a.favCount;
    return a.videoId.localeCompare(b.videoId);
  });

  var outputRows = [];
  for (var i = 0; i < entries.length; i++) {
    var rowNum = i + 2;
    var item = entries[i];
    var rateFormula = "=IFERROR(MIN(100,ROUND(E" + rowNum + "/MAX(1,'サマリー'!$B$2)*100,1)),0)";
    outputRows.push([
      i + 1,
      item.videoId,
      item.title,
      item.category,
      item.completedCount,
      rateFormula,
      item.viewerCount,
      item.accessCount,
      item.favCount,
      item.lastViewedDate
    ]);
  }

  if (outputRows.length > 0) {
    statsSheet.getRange(2, 1, outputRows.length, 10).setValues(outputRows);
  }

  var newLastRow = outputRows.length + 1;
  if (existingLastRow > newLastRow) {
    statsSheet.getRange(newLastRow + 1, 1, existingLastRow - newLastRow, 10).clearContent();
  }
}

/**
 * Apps Script エディタから手動実行して、既存の進捗一覧・操作ログから
 * 「コンテンツ別集計」シートを即座に再構築するための関数。
 */
function rebuildContentStats() {
  var lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    ensureSheets_(ss);
    refreshContentStatsSheet_(ss);
  } finally {
    lock.releaseLock();
  }
}
