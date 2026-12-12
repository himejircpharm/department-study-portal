/**
 * 部内勉強会 動画ポータル 閲覧状況・進捗集計用 Google Apps Script
 *
 * 使い方:
 * 1. Google スプレッドシートを新規作成し、「拡張機能」→「Apps Script」を開く
 * 2. このファイルの内容を貼り付けて保存する
 * 3. 「デプロイ」→「新しいデプロイ」→ 種類「ウェブアプリ」を選択
 *    - 次のユーザーとして実行: 自分
 *    - アクセスできるユーザー: 全員
 * 4. 発行されたウェブアプリ URL を public/data/portal-config.json の trackingEndpoint に設定する
 */

var SUMMARY_SHEET = 'サマリー';
var PROGRESS_SHEET = '進捗一覧';
var LOG_SHEET = '操作ログ';
var ALLOWED_MEMBERS_SHEET = '許可メンバー';

// ポータルデータの復号キー（private/encryption-key.txt の内容を設定するか、
// Apps Script のスクリプトプロパティ「DATA_DECRYPTION_KEY」に設定してください）
var DATA_DECRYPTION_KEY = 'REPLACE_WITH_DECRYPTION_KEY';

function doGet() {
  return ContentService.createTextOutput(
    JSON.stringify({
      status: 'ok',
      message: 'Study Portal API is running (auth + auto-recalc enabled)'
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

  var lock = LockService.getScriptLock();
  lock.waitLock(15000);

  try {
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    ensureSheets_(ss);

    var now = new Date();
    var clientId = String(data.clientId || 'unknown');
    var userName = String(data.userName || '').trim() || '未設定';
    var eventType = String(data.eventType || 'visit');
    var videoId = String(data.videoId || '');
    var videoTitle = String(data.videoTitle || '');
    var category = String(data.category || '');
    var watchedCount = Number(data.watchedCount || 0);
    var totalVideos = Number(data.totalVideos || 0);
    var progressPct = totalVideos > 0 ? Math.round((watchedCount / totalVideos) * 100) : 0;
    var watchedIdsText = Array.isArray(data.watchedIds) ? data.watchedIds.join(', ') : '';

    var summarySheet = ss.getSheetByName(SUMMARY_SHEET);
    ensureSummaryTotalRow_(summarySheet, totalVideos);

    var progressSheet = ss.getSheetByName(PROGRESS_SHEET);
    updateProgressSheet_(
      progressSheet,
      clientId,
      userName,
      watchedCount,
      now,
      watchedIdsText
    );
    syncExistingProgressFormulas_(progressSheet);

    appendLogSheet_(
      ss.getSheetByName(LOG_SHEET),
      now,
      eventType,
      clientId,
      userName,
      videoId,
      videoTitle,
      category,
      watchedCount,
      progressPct
    );

    return ContentService.createTextOutput(
      JSON.stringify({ status: 'ok' })
    ).setMimeType(ContentService.MimeType.JSON);
  } catch (err) {
    return ContentService.createTextOutput(
      JSON.stringify({ status: 'error', message: String(err) })
    ).setMimeType(ContentService.MimeType.JSON);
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
      '視聴済み動画ID一覧'
    ]);
    progressSheet.setFrozenRows(1);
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

  var membersSheet = ss.getSheetByName(ALLOWED_MEMBERS_SHEET);
  if (!membersSheet) {
    membersSheet = ss.insertSheet(ALLOWED_MEMBERS_SHEET);
    membersSheet.appendRow(['職員番号（6桁）', '備考（任意・画面非表示）']);
    membersSheet.setFrozenRows(1);
    membersSheet.getRange('A:A').setNumberFormat('@');
  }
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

function isAllowedStaffId_(sheet, staffId) {
  if (!sheet) return false;
  var lastRow = sheet.getLastRow();
  if (lastRow < 2) return false;

  var values = sheet.getRange(2, 1, lastRow - 1, 1).getValues();
  for (var i = 0; i < values.length; i++) {
    var cell = values[i][0];
    if (cell === '' || cell === null || cell === undefined) continue;
    var candidate = normalizeStaffId_(cell);
    // スプレッドシート上で数値として入力され先頭0が落ちた場合の補完
    if (/^\d{1,5}$/.test(candidate)) {
      candidate = ('000000' + candidate).slice(-6);
    }
    if (candidate === staffId) {
      return true;
    }
  }
  return false;
}

function handleAuth_(data) {
  try {
    var cache = CacheService.getScriptCache();
    var failCount = Number(cache.get('auth_fail_count') || '0');
    if (failCount >= 30) {
      return jsonOutput_({
        status: 'denied',
        reason: 'rate_limited',
        message: '試行回数が上限に達しました。1分ほど待ってから再度お試しください。'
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
      cache.put('auth_fail_count', String(failCount + 1), 60);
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

    return jsonOutput_({
      status: 'ok',
      staffId: staffId,
      decryptionKey: key
    });
  } catch (err) {
    return jsonOutput_({
      status: 'error',
      message: '認証処理中にエラーが発生しました: ' + String(err)
    });
  }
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

function updateProgressSheet_(
  sheet,
  clientId,
  userName,
  watchedCount,
  now,
  watchedIdsText
) {
  var lastRow = sheet.getLastRow();
  var targetRow = -1;

  if (lastRow >= 2) {
    var ids = sheet.getRange(2, 1, lastRow - 1, 1).getValues();
    for (var i = 0; i < ids.length; i++) {
      if (String(ids[i][0]) === clientId) {
        targetRow = i + 2;
        break;
      }
    }
  }

  if (targetRow === -1) {
    targetRow = lastRow + 1;
  }

  var totalFormula = "='サマリー'!$B$7";
  var pctFormula = "=IFERROR(MIN(100,ROUND(C" + targetRow + "/'サマリー'!$B$7*100,0)),0)";

  sheet.getRange(targetRow, 1, 1, 7).setValues([[
    clientId,
    userName,
    watchedCount,
    totalFormula,
    pctFormula,
    now,
    watchedIdsText
  ]]);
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
