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

function doGet() {
  return ContentService.createTextOutput(
    JSON.stringify({
      status: 'ok',
      message: 'Study Portal Tracking API is running (auto-recalc enabled)'
    })
  ).setMimeType(ContentService.MimeType.JSON);
}

function doPost(e) {
  var lock = LockService.getScriptLock();
  lock.waitLock(15000);

  try {
    var raw = e && e.postData && e.postData.contents ? e.postData.contents : '{}';
    var data = JSON.parse(raw);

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
