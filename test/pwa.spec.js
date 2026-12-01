import {test,expect} from '@playwright/test';
import {readFileSync} from 'node:fs';
const text=readFileSync(new URL('./fixtures/report.txt',import.meta.url),'utf8');
const vmg=`BEGIN:VMSG\nBEGIN:VBODY\nMessage-ID: <e2e>\nContent-Type: text/plain; charset=UTF-8\nContent-Transfer-Encoding: base64\n\n${Buffer.from(text).toString('base64')}\nEND:VBODY\nEND:VMSG`;
test('スマホ起動・同期・総合一覧・貸玉比較・CSV・オフライン再起動',async({page,context})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');await page.locator('#latestTime').selectOption('11');await page.locator('#summaryAggregation').selectOption('time');await page.locator('#summaryScope').selectOption('selected');await page.locator('details').filter({has:page.locator('#connectionMode')}).locator('summary').click();await page.locator('#connectionMode').selectOption('server');await expect(page.locator('#syncBtn')).toBeVisible();
 await page.locator('#syncBtn').click();await expect(page.locator('#kLatest')).toHaveText('129');
 await expect(page.locator('#syncStatus')).toContainText('新規');await expect(page.locator('#tableWrap')).toContainText('129');
 await page.locator('[data-tab="records"]').click();await page.locator('#store').selectOption('');await page.locator('#detailCategory').selectOption('7.5円S');await expect(page.locator('#detailChartContext')).toContainText('7.5円S');
 const download=page.waitForEvent('download');await page.locator('#csvBtn').click();expect((await download).suggestedFilename()).toContain('records');
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth)).toBeTruthy();
 await page.evaluate(()=>navigator.serviceWorker.ready);await page.reload();await page.locator('#latestTime').selectOption('11');await page.locator('#summaryAggregation').selectOption('time');await page.locator('#summaryScope').selectOption('selected');
 await context.setOffline(true);await page.reload();await page.locator('#latestTime').selectOption('11');await page.locator('#summaryAggregation').selectOption('time');await page.locator('#summaryScope').selectOption('selected');await expect(page.locator('#networkStatus')).toContainText('最終取得データを表示中');await expect(page.locator('#kLatest')).toHaveText('129');
 await expect(page.locator('#syncBtn')).toBeDisabled();await context.setOffline(false);await expect(page.locator('#syncBtn')).toBeEnabled();
 expect(errors).toEqual([]);
});
test('VMG・JSON復元・重複・オフラインVMG保留と復帰',async({page,context})=>{
 await page.goto('/');await page.locator('#latestTime').selectOption('11');await page.locator('#summaryAggregation').selectOption('time');await page.locator('#summaryScope').selectOption('selected');await page.locator('details').filter({has:page.locator('#connectionMode')}).locator('summary').click();await page.locator('#connectionMode').selectOption('server');await page.evaluate(()=>navigator.serviceWorker.ready);await page.reload();await page.locator('#latestTime').selectOption('11');await page.locator('#summaryAggregation').selectOption('time');await page.locator('#summaryScope').selectOption('selected');
 await context.setOffline(true);
 await page.locator('#file').setInputFiles({name:'report.vmg',mimeType:'text/plain',buffer:Buffer.from(vmg)});
 await expect(page.locator('#kLatest')).toHaveText('129');await expect(page.locator('#status')).toContainText('読み込み完了');
 await context.setOffline(false);await expect(page.locator('#pendingStatus')).toContainText('未送信 0');
 const backupDownload=page.waitForEvent('download');await page.locator('#backupBtn').click();const backup=await backupDownload;
 const path=await backup.path();expect(path).toBeTruthy();
 await page.locator('#restoreFile').setInputFiles(path);await expect(page.locator('#status')).toContainText('復元しました');await expect(page.locator('#kLatest')).toHaveText('129');
 await page.locator('#syncBtn').click();await expect(page.locator('#kEmails')).toHaveText('1');
});
test('バックアップ内の不正な数値フィールドをHTMLとして実行しない',async({page})=>{
 await page.goto('/');await page.locator('#latestTime').selectOption('11');await page.locator('#summaryAggregation').selectOption('time');await page.locator('#summaryScope').selectOption('selected');
 const row={date:'2026-10-06',time:11,store:'イーグル スクエア帯広店',customers:1,util:1,share:null,storeTotal:'<img src=x onerror="window.__injected=true">',mailId:'backup'};
 await page.locator('#restoreFile').setInputFiles({name:'backup.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({summaries:[row],records:[],specials:[],mailKeys:['backup'],emails:1}))});
 await expect(page.locator('#status')).toContainText('復元しました');
 await expect(page.locator('#tableWrap img')).toHaveCount(0);
 expect(await page.evaluate(()=>window.__injected)).toBeUndefined();
});
test('サーバーなしでメール本文を貼り付け・重複除外・オフライン保存',async({page,context})=>{
 const requests=[];page.on('request',r=>{if(r.url().includes('/api/'))requests.push(r.url());});
 await page.goto('http://127.0.0.1:3102/');await page.locator('#latestTime').selectOption('11');await page.locator('#summaryAggregation').selectOption('time');await page.locator('#summaryScope').selectOption('selected');await expect(page.locator('#connectionMode')).toHaveValue('manual');
 await page.locator('#mailText').fill(text);await page.locator('#pasteImportBtn').click();await expect(page.locator('#kLatest')).toHaveText('129');
 await page.locator('#mailText').fill(text);await page.locator('#pasteImportBtn').click();await expect(page.locator('#pasteStatus')).toContainText('重複');await expect(page.locator('#kEmails')).toHaveText('1');
 await page.evaluate(()=>navigator.serviceWorker.ready);await page.reload();await page.locator('#latestTime').selectOption('11');await page.locator('#summaryAggregation').selectOption('time');await page.locator('#summaryScope').selectOption('selected');await context.setOffline(true);await page.reload();await page.locator('#latestTime').selectOption('11');await page.locator('#summaryAggregation').selectOption('time');await page.locator('#summaryScope').selectOption('selected');await expect(page.locator('#kLatest')).toHaveText('129');
 await expect(page.locator('#pasteImportBtn')).toBeEnabled();expect(requests).toEqual([]);
});
test('破損メッセージを含むVMGのローカル取込は原子的',async({page,context})=>{
 await page.goto('/');await page.locator('#latestTime').selectOption('11');await page.locator('#summaryAggregation').selectOption('time');await page.locator('#summaryScope').selectOption('selected');await context.setOffline(true);
 const malformed=vmg+'\nBEGIN:VMSG\nBEGIN:VBODY\n壊れた本文\nEND:VBODY\nEND:VMSG';
 await page.locator('#file').setInputFiles({name:'broken.vmg',mimeType:'text/plain',buffer:Buffer.from(malformed)});
 await expect(page.locator('#status')).toContainText('失敗');await expect(page.locator('#kEmails')).toHaveText('0');await expect(page.locator('#kLatest')).toHaveText('-');
});
test('保留送信が拒否されてもサーバーの最新データを表示',async({page,context})=>{
 await page.goto('/');await page.locator('#latestTime').selectOption('11');await page.locator('#summaryAggregation').selectOption('time');await page.locator('#summaryScope').selectOption('selected');await page.request.post('/api/sync');await context.setOffline(true);await page.locator('#mailText').fill(text.replaceAll('2026/10/06','2026/09/01'));await page.locator('#pasteImportBtn').click();await expect(page.locator('#kLatest')).toHaveText('129');
 await context.setOffline(false);await page.route('**/api/import/email',route=>route.fulfill({status:400,contentType:'application/json',body:JSON.stringify({error:'import failed'})}));
 await page.locator('details').filter({has:page.locator('#connectionMode')}).locator('summary').click();await page.locator('#connectionMode').selectOption('server');
 await expect(page.locator('#tableWrap')).toContainText('2026-10-06');await expect(page.locator('#syncError')).toContainText('import failed');
});
test('競合店の客数と稼働率を同時に表示して店舗を切り替える',async({page})=>{
 await page.goto('http://127.0.0.1:3102/');await page.locator('#latestTime').selectOption('11');await page.locator('#summaryAggregation').selectOption('time');await page.locator('#summaryScope').selectOption('selected');
 await page.locator('#mailText').fill(text);await page.locator('#pasteImportBtn').click();
 await expect(page.locator('#chartStores input')).toHaveCount(2);
 await expect(page.locator('#chartStores input:checked')).toHaveCount(2);
 await expect(page.locator('#utilChart')).toBeVisible();
 await expect(page.locator('#chart')).toHaveAttribute('aria-label',/2店舗/);
 await page.locator('#chartStores input').last().uncheck();
 await expect(page.locator('#chart')).toHaveAttribute('aria-label',/1店舗/);
 await page.locator('#rate').selectOption('7.5円S');
 await expect(page.locator('#chartLabel')).toContainText('7.5円S');
 await expect(page.locator('#chartStores')).toContainText('競合店');
 await expect(page.locator('#chartStores')).not.toContainText('イーグル');
 await page.locator('#chartStores input').check();
 await expect(page.locator('#utilChart')).toHaveAttribute('aria-label',/1店舗.*7.5円S/);
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBeTruthy();
});
test('12.5円Sを20Sカテゴリーとして表示する',async({page})=>{
 await page.goto('http://127.0.0.1:3102/');await page.locator('#latestTime').selectOption('11');await page.locator('#summaryAggregation').selectOption('time');await page.locator('#summaryScope').selectOption('selected');await page.locator('#mailText').fill(text);await page.locator('#pasteImportBtn').click();
 await page.locator('#rate').selectOption({label:'20S'});
 await expect(page.locator('#chartStores')).toContainText('イーグル');
 await page.locator('[data-tab="records"]').click();
 await page.locator('#detailCategory').selectOption('20S');await expect(page.locator('#detailChartValues')).toContainText('34');
});
test('機種別の全店シェアと勝っている店舗のイベントを表示・再取込で補完',async({page})=>{
 const report=text.replace('スマスロ【30台】 10名 33%','ジャグラー【30台】 6名20%\n4.5 9時開店 来店ポイント交換会').replace('総合計12名 12%','総合計212名 21%\n客数シェア 30%\nジャグラー【60台】 18名30%\n新台入替');
 await page.goto('http://127.0.0.1:3102/');await page.locator('#latestTime').selectOption('11');await page.locator('#summaryAggregation').selectOption('time');await page.locator('#summaryScope').selectOption('selected');await page.locator('#mailText').fill(report);await page.locator('#pasteImportBtn').click();
 await expect(page.locator('#shareChart')).toBeVisible();await expect(page.locator('#eventCompare')).toContainText('新台入替');
 await page.locator('#chartGroup').selectOption('ジャグラー');
 await expect(page.locator('#chart')).toHaveAttribute('aria-label',/2店舗.*ジャグラー/);
 await expect(page.locator('#chartValues')).toContainText('75%');
 await expect(page.locator('#eventCompare')).toContainText('新台入替');
 await page.locator('#mailText').fill(report);await page.locator('#pasteImportBtn').click();await expect(page.locator('#pasteStatus')).toContainText('重複');
 await page.reload();await page.locator('#latestTime').selectOption('11');await page.locator('#summaryAggregation').selectOption('time');await page.locator('#summaryScope').selectOption('selected');await expect(page.locator('#eventCompare')).toContainText('新台入替');
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBeTruthy();
});
test('サーバー連携でも重複メールのイベント補完を送信する',async({page})=>{
 const report=text.replace('総合計12名 12%','総合計212名 21%\n客数シェア 30%\n新台入替');
 await page.goto('/');await page.locator('#latestTime').selectOption('11');await page.locator('#summaryAggregation').selectOption('time');await page.locator('#summaryScope').selectOption('selected');await page.locator('details').filter({has:page.locator('#connectionMode')}).locator('summary').click();await page.locator('#connectionMode').selectOption('server');
 await page.locator('#mailText').fill(report);await page.locator('#pasteImportBtn').click();await expect(page.locator('#pendingStatus')).toContainText('本文未送信 0');
 let refreshed=false;
 await page.route('**/api/import/email',async route=>{refreshed=true;await route.continue();});
 await page.route('**/api/data',async route=>{const response=await route.fetch();const data=await response.json();if(!refreshed)for(const row of data.summaries)row.event='';await route.fulfill({response,json:data});});
 await page.locator('#mailText').fill(report);await page.locator('#pasteImportBtn').click();await expect.poll(()=>refreshed).toBeTruthy();
 await expect(page.locator('#eventCompare')).toContainText('新台入替');await page.unrouteAll({behavior:'wait'});
});
test('スマホの拡大グラフ・日付選択と客数からのシェア計算',async({page})=>{
 const rows=Array.from({length:20},(_,i)=>['イーグル スクエア帯広店','競合店'].map((store,j)=>({date:`2026-09-${String(i+1).padStart(2,'0')}`,time:11,store,customers:j?75:25,util:j?15:5,share:j?1:99,event:j?'新台入替':'',mailId:'visual'}))).flat();
 await page.goto('http://127.0.0.1:3102/');await page.locator('#latestTime').selectOption('11');await page.locator('#summaryAggregation').selectOption('time');await page.locator('#summaryScope').selectOption('selected');await page.locator('#restoreFile').setInputFiles({name:'chart.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({summaries:rows,records:[],specials:[],mailKeys:['visual']}))});
 await expect(page.locator('#chartValues')).toContainText('25%');await expect(page.locator('#chartValues')).toContainText('75%');
 await page.locator('#chartZoom').selectOption('wide');
 await expect.poll(()=>page.locator('#shareChart').evaluate(el=>el.clientWidth>el.parentElement.clientWidth)).toBeTruthy();
 await page.locator('#marketDate').selectOption('2026-09-01');await expect(page.locator('#chartValues')).toContainText('2026-09-01');await expect(page.locator('#eventCompare')).toContainText('新台入替');
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBeTruthy();
 await page.locator('#chartZoom').selectOption('fit');await page.locator('#shareChart').scrollIntoViewIfNeeded();await page.screenshot({path:'/tmp/obihiro-chart-mobile.png'});
});
test('6.25Sと5.61Sの競合店舗を5スロとして同時表示する',async({page})=>{
 await page.goto('http://127.0.0.1:3102/');await page.locator('#latestTime').selectOption('11');await page.locator('#summaryAggregation').selectOption('time');await page.locator('#summaryScope').selectOption('selected');await page.locator('#mailText').fill(text.replace('12.5円S','6.25S').replace('7.5円S','5.61S'));await page.locator('#pasteImportBtn').click();
 await page.locator('#rate').selectOption('5スロ');await expect(page.locator('#chartStores input')).toHaveCount(2);
 await expect(page.locator('#chartValues')).toContainText('73.9%');await expect(page.locator('#chartValues')).toContainText('26.1%');
});
test('時間別表示と別に3時刻の平均を確認しグラフに切り替える',async({page})=>{
 const report=[11,15,19].map((time,i)=>text.replace('2026/10/06 11時',`2026/10/06 ${time}時`).replace('総合計129名 25%',`総合計${[30,60,90][i]}名 25%`)).join('\n');
 await page.goto('http://127.0.0.1:3102/');await page.locator('#latestTime').selectOption('11');await page.locator('#summaryAggregation').selectOption('time');await page.locator('#summaryScope').selectOption('selected');await page.locator('#mailText').fill(report);await page.locator('#pasteImportBtn').click();
 await expect(page.locator('#dailyAverage')).toContainText('60名');await expect(page.locator('#chartLabel')).toContainText('11時');
 await page.locator('#chartAggregation').selectOption('average');await expect(page.locator('#chartLabel')).toContainText('11・15・19時平均');await expect(page.locator('#chartValues')).toContainText('60名');
});
test('パチンコの近い貸玉を1パチ・4パチで比較する',async({page})=>{
 await page.goto('http://127.0.0.1:3102/');await page.locator('#latestTime').selectOption('11');await page.locator('#summaryAggregation').selectOption('time');await page.locator('#summaryScope').selectOption('selected');await page.locator('#mailText').fill(text.replace('7.5円S','4.21P'));await page.locator('#pasteImportBtn').click();
 await page.locator('#rate').selectOption('4パチ');await expect(page.locator('#chartStores input')).toHaveCount(2);await expect(page.locator('#chartValues')).toContainText('92.3%');
 await page.locator('#rate').selectOption('1パチ');await expect(page.locator('#chartStores')).toContainText('イーグル');await expect(page.locator('#chartLabel')).toContainText('1パチ');
});
test('スマホの先頭で市場客数・自店シェア・順位・競合イベントが分かる',async({page})=>{
 const report=text.replace('総合計12名 12%','総合計212名 21%\n新台入替');
 await page.goto('http://127.0.0.1:3102/');await page.locator('#latestTime').selectOption('11');await page.locator('#summaryAggregation').selectOption('time');await page.locator('#summaryScope').selectOption('selected');await page.locator('#mailText').fill(report);await page.locator('#pasteImportBtn').click();
 await expect(page.locator('#marketOverview')).toContainText('341名');await expect(page.locator('#marketOverview')).toContainText('2位');await expect(page.locator('#marketOverview')).toContainText('新台入替');
 expect(await page.locator('.wrap > .card:visible').first().getAttribute('id')).toBe('marketInsights');
 await page.evaluate(()=>scrollTo(0,0));await page.screenshot({path:'/tmp/obihiro-market-overview.png'});
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBeTruthy();
});
test('週間・月間のシェア表示へ切り替えられる',async({page})=>{
 const report=[text,text.replaceAll('2026/10/06','2026/10/07')].join('\n');
 await page.goto('http://127.0.0.1:3102/');await page.locator('#latestTime').selectOption('11');await page.locator('#summaryAggregation').selectOption('time');await page.locator('#summaryScope').selectOption('selected');await page.locator('#mailText').fill(report);await page.locator('#pasteImportBtn').click();
 await page.locator('#chartPeriod').selectOption('week');await expect(page.locator('#chartLabel')).toContainText('週間');await expect(page.locator('#chartValues')).toContainText('2日');
 await page.locator('#chartPeriod').selectOption('month');await expect(page.locator('#chartLabel')).toContainText('月間');await expect(page.locator('#marketDate')).toHaveValue('2026-10-01');
});
test('店舗選択で時間帯比較の店舗とデータを切り替える',async({page})=>{
 await page.goto('http://127.0.0.1:3102/');await page.locator('#latestTime').selectOption('11');await page.locator('#summaryAggregation').selectOption('time');await page.locator('#summaryScope').selectOption('selected');await page.locator('#mailText').fill(text);await page.locator('#pasteImportBtn').click();
 await page.locator('#store').selectOption('競合店');await expect(page.locator('#timeCompareTitle')).toContainText('競合店');await expect(page.locator('#latestCompare .box').first()).toContainText('12');
 await expect(page.locator('#latestCompare')).not.toContainText('129');
 await page.locator('#store').selectOption('イーグル スクエア帯広店');await expect(page.locator('#latestCompare')).toContainText('129');
});
test('自由な比較日を時間帯・貸玉・市場概要に反映する',async({page})=>{
 const previous=text.replaceAll('2026/10/06','2026/09/01').replace('総合計129名 25%','総合計100名 19%').replace('合計1名 2%','合計0名 0%').replace('男1名 女0名','男0名 女0名').replace('合計34名 20%','合計6名 4%').replace('男34名 女0名','男6名 女0名');
 await page.goto('http://127.0.0.1:3102/');await page.locator('#latestTime').selectOption('11');await page.locator('#summaryAggregation').selectOption('time');await page.locator('#summaryScope').selectOption('selected');await page.locator('#mailText').fill(text+'\n'+previous);await page.locator('#pasteImportBtn').click();
 await page.locator('#compareDate').fill('2026-09-01');await expect(page.locator('#base')).toHaveValue('custom');
 await expect(page.locator('#latestCompare')).toContainText('2026-09-01');await expect(page.locator('#latestCompare')).toContainText('+29名');await expect(page.locator('#rateCompare')).toContainText('+1名');await expect(page.locator('#marketOverview')).toContainText('+29名');
 await page.locator('#compareDate').fill('2025-01-01');await expect(page.locator('#latestCompare')).toContainText('比較なし');
});
test('市場概要から過去の市場データを選び前後へ移動できる',async({page})=>{
 const older=text.replaceAll('2026/10/06','2026/09/01').replace('総合計129名 25%','総合計100名 19%');
 await page.goto('http://127.0.0.1:3102/');await page.locator('#latestTime').selectOption('11');await page.locator('#summaryAggregation').selectOption('time');await page.locator('#summaryScope').selectOption('selected');await page.locator('#mailText').fill(older+'\n'+text);await page.locator('#pasteImportBtn').click();
 await page.locator('#marketDate').selectOption('2026-09-01');await expect(page.locator('#marketOverview')).toContainText('112名');await expect(page.locator('#marketDate')).toHaveValue('2026-09-01');
 await page.locator('[data-market-shift="1"]').click();await expect(page.locator('#marketOverview')).toContainText('141名');
 await page.locator('#from').fill('2026-10-06');await page.locator('#marketDate').selectOption('2026-09-01');await expect(page.locator('#marketOverview')).toContainText('112名');
});
test('最新客数欄で各時間と全体平均を選び店舗選択も反映する',async({page})=>{
 const report=[11,15,19].map((time,i)=>text.replace('2026/10/06 11時',`2026/10/06 ${time}時`).replace('総合計129名 25%',`総合計${[30,60,90][i]}名 25%`)).join('\n');
 await page.goto('http://127.0.0.1:3102/');await page.locator('#latestTime').selectOption('11');await page.locator('#summaryAggregation').selectOption('time');await page.locator('#summaryScope').selectOption('selected');await page.locator('#mailText').fill(report);await page.locator('#pasteImportBtn').click();
 await expect(page.locator('#latestTime')).toBeVisible();await page.locator('#latestTime').selectOption('15');await expect(page.locator('#kLatest')).toHaveText('60');
 await page.locator('#latestTime').selectOption('19');await expect(page.locator('#kLatest')).toHaveText('90');
 await page.locator('#latestTime').selectOption('average');await expect(page.locator('#kLatest')).toHaveText('60');await expect(page.locator('#latestCustomerInfo')).toContainText('2026-10-06');
 await page.locator('#store').selectOption('競合店');await expect(page.locator('#kLatest')).toHaveText('12');await expect(page.locator('#latestCustomerInfo')).toContainText('競合店');
});

test('貸玉比較に選択店舗の種別台数と総台数を表示する',async({page})=>{
 await page.goto('http://127.0.0.1:3102/');await page.locator('#latestTime').selectOption('11');await page.locator('#summaryAggregation').selectOption('time');await page.locator('#summaryScope').selectOption('selected');await page.locator('#mailText').fill(text);await page.locator('#pasteImportBtn').click();
 const table=page.locator('#rateCompare');await expect(table).toContainText('総台数 516台');await expect(table.locator('thead')).toContainText('台数');await expect(table.locator('tbody')).toContainText('64台');
 await page.locator('#rate').selectOption('4パチ');await expect(table).toContainText('総台数 516台');
 await page.locator('#rate').selectOption('');await page.locator('#store').selectOption('競合店');await expect(table).toContainText('総台数 100台');await expect(table.locator('tbody')).toContainText('100台');await expect(table).not.toContainText('516台');
});

test('グラフをタッチすると店舗名と値が表示される',async({page})=>{
 await page.goto('http://127.0.0.1:3102/');await page.locator('#latestTime').selectOption('11');await page.locator('#summaryAggregation').selectOption('time');await page.locator('#summaryScope').selectOption('selected');await page.locator('#mailText').fill(text);await page.locator('#pasteImportBtn').click();
 await page.locator('#chart').click({position:{x:150,y:45}});await expect(page.locator('#chart').locator('..').getByRole('status')).toContainText('イーグル スクエア帯広店');await expect(page.locator('#chart').locator('..').getByRole('status')).toContainText('129名');
 await page.locator('#chart').click({position:{x:150,y:265}});await expect(page.locator('#chart').locator('..').getByRole('status')).toContainText('競合店');await expect(page.locator('#chart').locator('..').getByRole('status')).toContainText('12名');
 await page.locator('#shareChart').click({position:{x:150,y:45}});await expect(page.locator('#shareChart').locator('..').getByRole('status')).toContainText('%');
});

test('店舗総合を全店舗の日別3回平均で表示しCSVにも反映する',async({page})=>{
 const reports=[text,text.replaceAll('2026/10/06 11時','2026/10/06 15時').replace('総合計129名','総合計159名'),text.replaceAll('2026/10/06 11時','2026/10/06 19時').replace('総合計129名','総合計189名'),text.replaceAll('2026/10/06','2026/10/07')].join('\n');
 await page.goto('http://127.0.0.1:3102/');await page.locator('#latestTime').selectOption('11');await page.locator('#summaryAggregation').selectOption('time');await page.locator('#summaryScope').selectOption('selected');await page.locator('#mailText').fill(reports);await page.locator('#pasteImportBtn').click();
 await page.locator('#summaryAggregation').selectOption('average');await page.locator('#summaryScope').selectOption('all');
 const rows=page.locator('#tableWrap tbody tr');await expect(rows).toHaveCount(2);await expect(rows.filter({hasText:'2026-10-06'}).locator('td[data-store="イーグル スクエア帯広店"]')).toContainText('159');await expect(rows.filter({hasText:'2026-10-06'}).locator('td[data-store="競合店"]')).toContainText('12');await expect(rows.filter({hasText:'2026-10-07'}).first()).toContainText('未取得');
 await page.locator('#time').selectOption('15');await expect(rows).toHaveCount(2);
 const pending=page.waitForEvent('download');await page.locator('#csvBtn').click();const download=await pending;const csv=readFileSync(await download.path(),'utf8');expect(csv).toContain('1日平均');expect(csv).toContain('競合店');
 await page.locator('#summaryScope').selectOption('selected');await expect(rows).toHaveCount(2);await page.locator('#summaryAggregation').selectOption('time');await page.locator('#summaryHour').selectOption('15');await expect(rows).toHaveCount(1);await expect(rows.first()).toContainText('15時');
});

test('全店舗ランキングは時間・貸玉・順位基準を反映して店舗選択に依存しない',async({page})=>{
 const summaries=[],records=[];
 for(const time of [11,15,19])for(const [store,total,customers] of [['イーグル スクエア帯広店',100,time===15?60:40],['競合店',20,time===15?15:10]]){
  summaries.push({date:'2026-10-06',time,store,storeTotal:total,customers,util:customers/total*100});
  records.push({date:'2026-10-06',time,store,rate:'1.12円P',machines:total,customers:store==='競合店'?18:10,util:store==='競合店'?90:10});
 }
 await page.goto('http://127.0.0.1:3102/');await page.locator('#latestTime').selectOption('11');await page.locator('#summaryAggregation').selectOption('time');await page.locator('#summaryScope').selectOption('selected');await page.locator('#restoreFile').setInputFiles({name:'ranking.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({summaries,records,specials:[]}))});
 const rows=page.locator('#ranking tbody tr');await expect(rows).toHaveCount(2);await page.locator('#time').selectOption('');await expect(page.locator('#rankingContext')).toContainText('1日平均');await expect(rows.first()).toContainText('46.7');
 await page.locator('#time').selectOption('15');await expect(rows.first()).toContainText('60');await expect(page.locator('#rankingContext')).toContainText('15時');await expect(rows.first()).toContainText('80%');
 await page.locator('#rankingMetric').selectOption('util');await expect(rows.first()).toContainText('競合店');await expect(rows.first()).toContainText('75%');
 await page.locator('#store').selectOption('競合店');await expect(rows).toHaveCount(2);
 await page.locator('#rankingMetric').selectOption('share');await expect(rows.first()).toContainText('イーグル');
 await page.locator('#rate').selectOption('1パチ');await expect(page.locator('#rankingContext')).toContainText('1パチ');await expect(rows.first()).toContainText('競合店');await expect(rows.first()).toContainText('64.3%');
 await page.locator('#rankingMetric').selectOption('customers');await expect(rows.first()).toContainText('18');await page.locator('#rate').selectOption('');await expect(rows.first()).toContainText('60');
});

test('時間選択を貸玉比較とグラフに連動しすべては3回平均を表示する',async({page})=>{
 const report=[text,text.replace('2026/10/06 11時','2026/10/06 15時').replace('合計1名 2%','合計7名 11%'),text.replace('2026/10/06 11時','2026/10/06 19時').replace('合計1名 2%','合計10名 16%')].join('\n');
 await page.goto('http://127.0.0.1:3102/');await page.locator('#latestTime').selectOption('11');await page.locator('#summaryAggregation').selectOption('time');await page.locator('#summaryScope').selectOption('selected');await page.locator('#mailText').fill(report);await page.locator('#pasteImportBtn').click();
 await page.locator('#time').selectOption('15');await expect(page.locator('#rateCompare')).toContainText('15時');await expect(page.locator('#chartLabel')).toContainText('15時');await expect(page.locator('#rateCompare tbody tr').filter({hasText:'2.5円P'})).toContainText('7');
 await page.locator('#time').selectOption('');await expect(page.locator('#rateCompare')).toContainText('11・15・19時平均');await expect(page.locator('#chartLabel')).toContainText('11・15・19時平均');await expect(page.locator('#rateCompare tbody tr').filter({hasText:'2.5円P'})).toContainText('6');
 await page.locator('#time').selectOption('19');await expect(page.locator('#rateCompare')).toContainText('19時');await expect(page.locator('#chartLabel')).toContainText('19時');
});

test('最新客数・貸玉比較・共通時間のどこで変更しても全表示が連動する',async({page})=>{
 const report=[text,text.replace('2026/10/06 11時','2026/10/06 15時'),text.replace('2026/10/06 11時','2026/10/06 19時')].join('\n');
 await page.goto('http://127.0.0.1:3102/');await page.locator('#latestTime').selectOption('11');await page.locator('#summaryAggregation').selectOption('time');await page.locator('#summaryScope').selectOption('selected');await page.locator('#mailText').fill(report);await page.locator('#pasteImportBtn').click();
 await page.locator('#latestTime').selectOption('15');await expect(page.locator('#time')).toHaveValue('15');await expect(page.locator('#rateCompareTime')).toHaveValue('15');await expect(page.locator('#rateCompare')).toContainText('15時');await expect(page.locator('#chartLabel')).toContainText('15時');await expect(page.locator('#rankingContext')).toContainText('15時');
 await page.locator('#rateCompareTime').selectOption('19');await expect(page.locator('#latestTime')).toHaveValue('19');await expect(page.locator('#chartLabel')).toContainText('19時');
 await page.locator('#time').selectOption('');await expect(page.locator('#latestTime')).toHaveValue('average');await expect(page.locator('#rateCompareTime')).toHaveValue('');await expect(page.locator('#rateCompare')).toContainText('11・15・19時平均');
 await page.locator('#chartAggregation').selectOption('time');await expect(page.locator('#latestTime')).toHaveValue('11');await expect(page.locator('#rateCompareTime')).toHaveValue('11');
});

test('対象期間と比較期間を自由指定して期間平均を比較する',async({page})=>{
 const reports=[text,text.replaceAll('2026/10/06','2026/10/07').replace('総合計129名','総合計169名').replace('合計1名 2%','合計5名 8%'),text.replaceAll('2026/10/06','2026/09/01').replace('総合計129名','総合計100名'),text.replaceAll('2026/10/06','2026/09/02').replace('総合計129名','総合計120名')].join('\n');
 await page.goto('http://127.0.0.1:3102/');await page.locator('#latestTime').selectOption('11');await page.locator('#summaryAggregation').selectOption('time');await page.locator('#summaryScope').selectOption('selected');await page.locator('#mailText').fill(reports);await page.locator('#pasteImportBtn').click();
 await page.locator('#from').fill('2026-10-06');await page.locator('#to').fill('2026-10-07');await page.locator('#compareDate').fill('2026-09-01');await page.locator('#compareEnd').fill('2026-09-02');
 await expect(page.locator('#base')).toHaveValue('range');await expect(page.locator('#timeCompareTitle')).toContainText('指定期間の平均');await expect(page.locator('#latestCompare .box').first()).toContainText('149');await expect(page.locator('#latestCompare .box').first()).toContainText('+39名');await expect(page.locator('#latestCompare .box').first()).toContainText('2日取得');
 await expect(page.locator('#rateCompare')).toContainText('期間平均');await expect(page.locator('#rateCompare tbody tr').filter({hasText:'2.5円P'})).toContainText('+2名');await expect(page.locator('#rankingContext')).toContainText('期間平均');await expect(page.locator('#marketOverview')).toContainText('2026-09-01〜2026-09-02');
 await page.locator('#base').selectOption('7');await expect(page.locator('#timeCompareTitle')).toContainText('最新日');
});

test('数値イベント確認日の選択欄を削除しグラフタッチを維持する',async({page})=>{
 await page.goto('http://127.0.0.1:3102/');await page.locator('#latestTime').selectOption('11');await page.locator('#summaryAggregation').selectOption('time');await page.locator('#summaryScope').selectOption('selected');await page.locator('#mailText').fill(text);await page.locator('#pasteImportBtn').click();await expect(page.locator('#chartDate')).toHaveCount(0);await expect(page.getByText('数値・イベントの確認日',{exact:true})).toHaveCount(0);await page.locator('#chart').click({position:{x:150,y:45}});await expect(page.locator('#chart').locator('..').getByRole('status')).toContainText('129名');
});

test('注目機種群と貸玉別にカテゴリー・期間指定の3指標グラフを表示する',async({page})=>{
 const summaries=[],records=[],specials=[];
 for(const date of ['2026-10-06','2026-10-07'])for(const time of [11,15,19])for(const store of ['イーグル スクエア帯広店','競合店']){
  const own=store.startsWith('イーグル'),later=date.endsWith('07');summaries.push({date,time,store,storeTotal:100,customers:40,util:40});
  records.push({date,time,store,rate:own?'1.12円P':'1円P',machines:100,customers:later?20:own?10:30,util:later?20:own?10:30},{date,time,store,rate:'12.5円S',machines:50,customers:own?5:15,util:own?10:30});
  specials.push({date,time,store,group:'スマスロ',machines:30,customers:later?15:own?10:20,util:later?50:own?33.3:66.7},{date,time,store,group:'ジャグラー',machines:30,customers:own?5:15,util:own?16.7:50});
 }
 await page.goto('http://127.0.0.1:3102/');await page.locator('#latestTime').selectOption('11');await page.locator('#summaryAggregation').selectOption('time');await page.locator('#summaryScope').selectOption('selected');await page.locator('#restoreFile').setInputFiles({name:'categories.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({summaries,records,specials}))});
 await page.locator('[data-tab="specials"]').click();await page.locator('#detailCategory').selectOption('スマスロ');await expect(page.locator('#detailCharts')).toBeVisible();await expect(page.locator('#detailShare')).toHaveAttribute('aria-label',/スマスロ/);await expect(page.locator('#detailChartValues')).toContainText('33.3%');await expect(page.locator('#detailChartValues tbody tr')).toHaveCount(2);
 await page.locator('#detailFrom').fill('2026-10-07');await expect(page.locator('#detailChartValues tbody tr')).toHaveCount(1);await expect(page.locator('#detailChartValues tbody tr td:first-child')).toContainText('2026-10-07');await expect(page.locator('#detailChartValues')).toContainText('50%');
 await page.locator('#detailCategory').selectOption('ジャグラー');await expect(page.locator('#detailChartValues')).toContainText('25%');
 await page.locator('[data-tab="records"]').click();await page.locator('#detailCategory').selectOption('1パチ');await expect(page.locator('#detailChartValues')).toContainText('50%');await page.locator('#detailScope').selectOption('selected');await expect(page.locator('#detailChartValues tbody tr')).toHaveCount(1);await expect(page.locator('#detailChartValues')).toContainText('50%');
 await page.locator('#detailCategory').selectOption('20S');await expect(page.locator('#detailChartValues')).toContainText('25%');await page.locator('#detailTime').selectOption('average');await page.locator('#detailPeriod').selectOption('week');await expect(page.locator('#detailChartContext')).toContainText('週間');await expect(page.locator('#detailChartContext')).toContainText('11・15・19時平均');
 await page.locator('#detailCustomers').click({position:{x:150,y:100}});await expect(page.locator('#detailCustomers').locator('..').getByRole('status')).toContainText('イーグル');expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBeTruthy();
 await page.locator('[data-tab="summary"]').click();await expect(page.locator('#detailCharts')).toBeHidden();
});

test('初期設定は3回平均と7月4日で月間の前月差を色分けする',async({page})=>{
 const summaries=[],records=[],specials=[];
 for(const date of ['2026-08-01','2026-09-01'])for(const time of [11,15,19])for(const store of ['イーグル スクエア帯広店','競合店']){const own=store.startsWith('イーグル'),customers=date.includes('-08-')?10:own?20:5;summaries.push({date,time,store,storeTotal:100,customers,util:customers});records.push({date,time,store,rate:'2.5円P',machines:100,customers,util:customers});specials.push({date,time,store,group:'スマスロ',machines:100,customers,util:customers});}
 await page.goto('http://127.0.0.1:3102/');await expect(page.locator('#latestTime')).toHaveValue('average');await expect(page.locator('#time')).toHaveValue('');
 await page.locator('#restoreFile').setInputFiles({name:'monthly.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({summaries,records,specials}))});await expect(page.locator('#from')).toHaveValue('2026-07-04');await expect(page.locator('#to')).toHaveValue('2026-09-01');await expect(page.locator('#rateCompare')).toContainText('2.5円P');
 await page.locator('[data-tab="specials"]').click();await page.locator('#detailPeriod').selectOption('month');await page.locator('#detailFrom').fill('2026-09-01');
 const own=page.locator('#detailChartValues tbody td[data-store="イーグル スクエア帯広店"]'),other=page.locator('#detailChartValues tbody td[data-store="競合店"]');await expect(own).toContainText('+10名');await expect(own).toContainText('+30pt');await expect(own.locator('span').first()).toHaveCSS('color','rgb(23, 32, 51)');await expect(other).toContainText('-5名');await expect(other.locator('span').first()).toHaveCSS('color','rgb(193, 61, 61)');
});

test('店舗を横列に並べその直下に指定期間の平均値を表示する',async({page})=>{
 const summaries=[],specials=[];
 for(const date of ['2026-09-01','2026-09-02'])for(const time of [11,15,19])for(const store of ['イーグル スクエア帯広店','競合店']){const customers=store==='競合店'?30:date.endsWith('01')?10:20;summaries.push({date,time,store,customers,util:customers,storeTotal:100});specials.push({date,time,store,group:'スマスロ',customers,util:customers,machines:100});}
 await page.goto('http://127.0.0.1:3102/');await page.locator('#restoreFile').setInputFiles({name:'matrix.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({summaries,records:[],specials}))});await page.locator('[data-tab="specials"]').click();
 await expect(page.locator('#detailChartValues thead tr').first()).toContainText('イーグル');await expect(page.locator('#detailChartValues thead tr').first()).toContainText('競合店');const own=page.locator('#detailChartValues .period-average td[data-store="イーグル スクエア帯広店"]');await expect(own).toContainText('15名');await expect(own).toContainText('33.3%');await expect(own).toContainText('15%');await expect(own).toContainText('取得 2日');await expect(page.locator('#detailChartValues tbody tr')).toHaveCount(2);
});

test('下の全タブに縦並び店舗一覧を残さない',async({page})=>{
 await page.goto('http://127.0.0.1:3102/');await page.locator('#mailText').fill(text);await page.locator('#pasteImportBtn').click();await page.locator('#summaryScope').selectOption('all');await expect(page.locator('#tableWrap thead tr').first()).toContainText('競合店');await page.locator('#summaryAggregation').selectOption('range');await expect(page.locator('#tableWrap .period-average')).toContainText('指定期間の平均');
 for(const tab of ['records','specials']){await page.locator(`[data-tab="${tab}"]`).click();await expect(page.locator('#tableWrap')).toBeHidden();await expect(page.locator('#detailChartValues .store-matrix')).toBeVisible();await expect(page.locator('#detailChartValues .period-average')).toContainText('指定期間の平均');}
});

test('店舗表は実貸玉表記でカテゴリーは11.25Sと21.74Sを20Sに統合する',async({page})=>{
 const records=[],summaries=[];
 for(const time of [11,15,19])for(const [store,rate,customers] of [['イーグル スクエア帯広店','11.25円S',10],['競合店','21.74円S',30]]){records.push({date:'2026-10-08',time,store,rate,machines:100,customers,util:customers});summaries.push({date:'2026-10-08',time,store,storeTotal:100,customers,util:customers});}
 await page.goto('http://127.0.0.1:3102/');await page.locator('#restoreFile').setInputFiles({name:'rates.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({records,summaries,specials:[]}))});
 await expect(page.locator('#rateCompare')).toContainText('11.25円S');await expect(page.locator('#rate option')).toHaveText(['すべて','20S']);await page.locator('#rate').selectOption('20S');await expect(page.locator('#ranking tbody tr')).toHaveCount(2);await expect(page.locator('#ranking')).toContainText('75%');
 await page.locator('#store').selectOption('競合店');await expect(page.locator('#rateCompare')).toContainText('21.74円S');await expect(page.locator('#rateCompare')).not.toContainText('11.25円S');
});

test('帯広店の貸玉と機種の連続低下を起動・取込時に通知し欠測は判定不可とする',async({page})=>{
 const records=[],specials=[],summaries=[];
 for(const [i,date] of ['2026-10-06','2026-10-07','2026-10-08'].entries())for(const time of [11,15,19])for(const store of ['イーグル スクエア帯広店','競合店']){const customers=store.startsWith('イーグル')?30-i*10:70+i*10,row={date,time,store,customers,util:customers,machines:100};records.push({...row,rate:'11.25円S'});specials.push({...row,group:'ジャグラー'});summaries.push({...row,storeTotal:100});}
 const backup={records,specials,summaries};await page.goto('http://127.0.0.1:3102/');await page.locator('#restoreFile').setInputFiles({name:'alerts.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(backup))});
 await expect(page.locator('#shareAlertContent')).toContainText('危険：貸玉種別 20S');await expect(page.locator('#shareAlertContent')).toContainText('危険：機種群 ジャグラー');await expect(page.locator('#shareAlertContent')).toContainText('−20pt');await expect(page.locator('#shareAlertContent')).toContainText('30%');await expect(page.locator('#shareAlertContent')).toContainText('30人 → 10人（20人減）');await expect(page.locator('#shareAlertContent')).toContainText('2026-10-07：20% / 20人');await expect(page.locator('#shareAlertContent')).toContainText('客数（11・15・19時平均）');
 await page.locator('#store').selectOption('競合店');await page.locator('#from').fill('2026-10-08');await expect(page.locator('#shareAlertContent')).toContainText('危険：貸玉種別 20S');await page.locator('#alertTime').selectOption('15');await expect(page.locator('#shareAlertContent')).toContainText('危険：機種群 ジャグラー');await expect(page.locator('#shareAlertContent')).toContainText('客数（15時）');
 await page.reload();await expect(page.locator('#shareAlertContent')).toContainText('危険：貸玉種別 20S');
 backup.records=records.filter(r=>!(r.date==='2026-10-07'&&r.time===15&&r.store.startsWith('イーグル')));await page.locator('#restoreFile').setInputFiles({name:'missing.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(backup))});await expect(page.locator('#shareAlertContent')).not.toContainText('危険：貸玉種別');await expect(page.locator('#shareAlertContent')).toContainText('判定できないカテゴリー 1件');
});

test('店舗総合で指定期間のみの平均と各月平均を選択してCSVへ出す',async({page})=>{
 const summaries=[];for(const [date,customers] of [['2026-08-01',10],['2026-08-02',30],['2026-09-01',50]])for(const time of [11,15,19])for(const store of ['イーグル スクエア帯広店','競合店'])summaries.push({date,time,store,customers:store==='競合店'?20:customers,util:store==='競合店'?20:customers,storeTotal:100});
 await page.goto('http://127.0.0.1:3102/');await page.locator('#restoreFile').setInputFiles({name:'summary-months.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({summaries,records:[],specials:[]}))});await page.locator('#summaryScope').selectOption('all');await page.locator('#summaryAggregation').selectOption('month');
 const rows=page.locator('#tableWrap tbody tr');await expect(page.locator('#tableWrap .period-average')).toHaveCount(0);await page.locator('#summaryAggregation').selectOption('month');await expect(rows).toHaveCount(2);await expect(rows.first()).toContainText('2026-08 月平均');await expect(rows.first().locator('td[data-store="イーグル スクエア帯広店"]')).toContainText('20名');await expect(rows.last().locator('td[data-store="イーグル スクエア帯広店"]')).toContainText('50名');
 const pending=page.waitForEvent('download');await page.locator('#csvBtn').click();const download=await pending;expect(readFileSync(await download.path(),'utf8')).toContain('月平均');
 await page.locator('#summaryAggregation').selectOption('range');await expect(rows).toHaveCount(0);await expect(page.locator('#tableWrap .period-average')).toHaveCount(1);await expect(page.locator('#tableWrap .period-average td[data-store="イーグル スクエア帯広店"]')).toContainText('30名');await page.locator('#summaryAggregation').selectOption('average');await expect(rows).toHaveCount(3);await expect(page.locator('#tableWrap .period-average')).toHaveCount(0);await page.locator('#summaryAggregation').selectOption('time');await expect(rows).toHaveCount(3);await expect(page.locator('#tableWrap .period-average')).toHaveCount(0);await page.locator('#summaryAggregation').selectOption('month');await expect(rows).toHaveCount(2);await expect(page.locator('#tableWrap .period-average')).toHaveCount(0);
});

test('店舗総合は全店日平均を初期表示し月平均との差と個別時間を表示する',async({page})=>{
 const summaries=[];for(const [date,customers] of [['2026-08-01',30],['2026-09-01',40]])for(const time of [11,15,19])for(const store of ['イーグル スクエア帯広店','競合店']){const count=store.startsWith('イーグル')?customers:date.includes('-08-')?70:60;summaries.push({date,time,store,customers:count,util:count,storeTotal:100});}
 await page.goto('http://127.0.0.1:3102/');await expect(page.locator('#summaryAggregation')).toHaveValue('average');await expect(page.locator('#summaryScope')).toHaveValue('all');await expect(page.locator('#summaryHourField')).toBeHidden();await page.locator('#restoreFile').setInputFiles({name:'summary-delta.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({summaries,records:[],specials:[]}))});
 await page.locator('#from').fill('2026-09-01');await page.locator('#summaryAggregation').selectOption('month');const cell=page.locator('#tableWrap tbody td[data-store="イーグル スクエア帯広店"]');await expect(cell).toContainText('客数差 +10名');await expect(cell).toContainText('シェア差 +10pt');await expect(cell).toContainText('稼働率差 +10pt');await expect(page.locator('#tableWrap tbody td[data-store="競合店"]')).toContainText('客数差 -10名');
 for(const hour of ['11','15','19']){await page.locator('#summaryAggregation').selectOption('time');await page.locator('#summaryHour').selectOption(hour);await expect(page.locator('#tableWrap tbody tr')).toHaveCount(1);await expect(page.locator('#tableWrap tbody tr')).toContainText(hour+'時');}
 await page.locator('#summaryAggregation').selectOption('month');await page.locator('#store').selectOption('競合店');await expect(page.locator('#summaryAggregation')).toHaveValue('month');await expect(page.locator('#tableWrap tbody tr')).toHaveCount(1);await expect(page.locator('#tableWrap thead th')).toHaveCount(3);
});

test('選択変更でカテゴリー欄を作り直さず選択内容を維持する',async({page})=>{
 await page.goto('http://127.0.0.1:3102/');await page.locator('#mailText').fill(text);await page.locator('#pasteImportBtn').click();await page.locator('[data-tab="specials"]').click();await page.evaluate(()=>{window.__option=document.querySelector('#detailCategory option');});
 for(const period of ['month','day','week','day'])await page.locator('#detailPeriod').selectOption(period);
 expect(await page.evaluate(()=>window.__option===document.querySelector('#detailCategory option'))).toBeTruthy();await expect(page.locator('#detailCategory')).toHaveValue('スマスロ');
});

test('選択後にフォーカスを外してから更新しアプリ更新でも勝手に再読込しない',async({page})=>{
 await page.goto('http://127.0.0.1:3102/');await page.locator('#mailText').fill(text);await page.locator('#pasteImportBtn').click();await page.evaluate(()=>navigator.serviceWorker.ready);await page.reload();
 await page.locator('#summaryAggregation').focus();await page.locator('#summaryAggregation').selectOption('month');await expect.poll(()=>page.evaluate(()=>document.activeElement?.id)).not.toBe('summaryAggregation');await expect(page.locator('#summaryAggregation')).toHaveValue('month');expect(await page.evaluate(()=>document.querySelector('#summaryAggregation').dispatchEvent(new MouseEvent('click',{bubbles:true,cancelable:true})))).toBeFalsy();
 await page.evaluate(()=>{window.__retained=true;navigator.serviceWorker.dispatchEvent(new Event('controllerchange'));});await expect(page.locator('#appUpdate')).toBeVisible();expect(await page.evaluate(()=>window.__retained)).toBeTruthy();await expect(page.locator('#summaryAggregation')).toHaveValue('month');
});

test('市場客数は全店舗の全種別とカテゴリー別で期間と時間に連動する',async({page})=>{
 const summaries=[],records=[];
 for(const [date,factor] of [['2026-10-06',1],['2026-10-07',2]])for(const time of [11,15,19])for(const store of ['イーグル スクエア帯広店','競合店']){
  summaries.push({date,time,store,customers:time===11?100*factor:200*factor,storeTotal:500});
  for(const [rate,customers] of [['12.5円S',10],['21.74円S',20],['1.12円P',5]])records.push({date,time,store,rate,customers:customers*factor,machines:100});
 }
 await page.goto('http://127.0.0.1:3102/');await page.locator('#restoreFile').setInputFiles({name:'market-size.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({summaries,records,specials:[]}))});
 const total=page.locator('#marketSize tr[data-category="全種別"]'),slots=page.locator('#marketSize tr[data-category="20S"]');
 await expect(total).toContainText('500名');await expect(slots).toContainText('90名');await expect(page.locator('#marketSize')).toContainText('11・15・19時平均');
 await page.locator('#store').selectOption('競合店');await page.locator('#rate').selectOption('1パチ');await expect(total).toContainText('500名');await expect(slots).toContainText('90名');
 await page.locator('#time').selectOption('11');await expect(total).toContainText('300名');await expect(page.locator('#marketSizeContext')).toContainText('11時');
 await page.locator('#from').fill('2026-10-07');await expect(total).toContainText('400名');await expect(slots).toContainText('120名');await expect(page.locator('#marketSize')).toContainText('集計 1日');
 await page.locator('#latestTime').selectOption('average');await expect(total).toContainText('666.7名');
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBeTruthy();
});

test('市場客数の月別前月比を増加は黒・減少は赤で表示し時間選択を反映する',async({page})=>{
 const summaries=[],records=[];
 for(const [month,customers,slots] of [['08',100,50],['09',120,70],['10',90,60]])for(const time of [11,15,19])for(const store of ['イーグル スクエア帯広店','競合店']){
  const date=`2026-${month}-01`,factor=time===11?1:2;
  summaries.push({date,time,store,customers:customers*factor,storeTotal:500});records.push({date,time,store,rate:store.startsWith('イーグル')?'12.5円S':'21.74円S',customers:slots*factor,machines:100});
 }
 await page.goto('http://127.0.0.1:3102/');await page.locator('#restoreFile').setInputFiles({name:'market-month.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({summaries,records,specials:[]}))});
 await page.locator('#marketSizePeriod').selectOption('month');
 const sep=page.locator('#marketSize tr[data-period="2026-09"][data-category="全種別"]'),oct=page.locator('#marketSize tr[data-period="2026-10"][data-category="全種別"]');
 await expect(sep).toContainText('400名');await expect(sep).toContainText('前月比 +66.7名');await expect(sep).toContainText('+20%');await expect(sep.locator('.market-delta')).toHaveCSS('color','rgb(23, 32, 51)');
 await expect(oct).toContainText('前月比 -100名');await expect(oct).toContainText('-25%');await expect(oct.locator('.market-delta')).toHaveCSS('color','rgb(193, 61, 61)');
 await expect(page.locator('#marketSize tr[data-period="2026-09"][data-category="20S"]')).toContainText('前月比 +66.7名');
 await page.locator('#time').selectOption('11');await expect(sep).toContainText('240名');await expect(sep).toContainText('前月比 +40名');
 await page.locator('#from').fill('2026-09-01');await page.locator('#to').fill('2026-09-01');await page.locator('#marketSizePeriod').selectOption('range');
 const total=page.locator('#marketSize tr[data-category="全種別"]');await expect(total).toContainText('前月比 +40名');await expect(page.locator('#marketSize')).toContainText('前月比較：2026-08-01〜2026-08-01');
 await page.locator('#from').fill('2026-08-01');await page.locator('#to').fill('2026-08-01');await expect(total).toContainText('前月データ未取得');
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBeTruthy();
});

test('CSVをスマホで取り込み機種と貸玉・市場客数を表示し再取込でも重複しない',async({page,context})=>{
 const head='対象店舗名,調査日,種別,貸玉(円),機種コード,機種名,設置台数,11:00(客数),15:00(客数),19:00(客数)';
 const csv=head+'\nイーグル  スクエア帯広店,2026/08/01,パチンコ,2.500,1,機種A,5,1,3,2\nイーグル  スクエア帯広店,2026/08/01,スロット,12.500,2,機種B,10,4,5,6\n競合店,2026/08/01,パチンコ,4.000,3,機種A,10,0,0,0';
 const upload=()=>page.locator('#file').setInputFiles({name:'survey.csv',mimeType:'text/csv',buffer:Buffer.from(csv)});
 await page.goto('http://127.0.0.1:3102/');await upload();await expect(page.locator('#status')).toContainText('CSV');await expect(page.locator('#kStores')).toHaveText('2');await expect(page.locator('#kLatest')).toHaveText('7');await expect(page.locator('#kEmails')).toHaveText('0');await expect(page.locator('#kRecords')).toHaveText('9');
 await expect(page.locator('#marketSize tr[data-category="全種別"]')).toContainText('7名');await expect(page.locator('#rateCompare')).toContainText('2.5円P');await expect(page.locator('#rate')).toContainText('20S');
 await upload();await expect(page.locator('#kRecords')).toHaveText('9');
 await page.locator('[data-tab="specials"]').click();await page.locator('#detailCategory').selectOption('機種A');await expect(page.locator('#detailCustomers')).toHaveAttribute('aria-label',/機種A.*2店舗/);
 await page.evaluate(()=>navigator.serviceWorker.ready);await page.reload();await context.setOffline(true);await page.reload();await expect(page.locator('#kLatest')).toHaveText('7');
 await page.locator('#file').setInputFiles({name:'broken.csv',mimeType:'text/csv',buffer:Buffer.from(csv+'\nイーグル スクエア帯広店,2026/08/02,パチンコ,2.500,1,機種A,5,abc,3,2')});await expect(page.locator('#status')).toContainText('失敗');await expect(page.locator('#kRecords')).toHaveText('9');
 await context.setOffline(false);
});

test('注目機種群の客数だけが減った場合も通知し時間変更と客数増減を正しく表示する',async({page})=>{
 const summaries=[],specials=[];
 for(const [i,date] of ['2026-10-06','2026-10-07','2026-10-08'].entries())for(const time of [11,15,19])for(const store of ['イーグル スクエア帯広店','競合店']){
  const own=store.startsWith('イーグル');const row={date,time,store,customers:own?[30,20,10][i]:[70,30,10][i],machines:100};specials.push({...row,group:'ジャグラー'});summaries.push({...row,storeTotal:100});
 }
 await page.goto('http://127.0.0.1:3102/');const restore=()=>page.locator('#restoreFile').setInputFiles({name:'customer-alert.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({summaries,records:[],specials}))});
 await restore();await expect(page.locator('#shareAlertContent')).toContainText('危険：機種群 ジャグラー');await expect(page.locator('#shareAlertContent')).toContainText('3日間で客数連続減少');await expect(page.locator('#shareAlertContent')).toContainText('30人 → 10人（20人減）');await expect(page.locator('#shareAlertContent')).toContainText('50% / 10人');
 for(const r of specials){const i=Number(r.date.slice(-2))-6;r.customers=r.store.startsWith('イーグル')?[10,20,30][i]:[10,40,90][i];}
 await restore();await expect(page.locator('#shareAlertContent')).toContainText('10人 → 30人（20人増）');
 for(const r of specials){const i=Number(r.date.slice(-2))-6;r.customers=r.store.startsWith('イーグル')?30:70+i*50;}
 await restore();await expect(page.locator('#shareAlertContent')).toContainText('30人 → 30人（増減なし）');
});

test('月平均で客数が増えた店を一覧上のランキングと店舗欄の印ですぐ見分ける',async({page})=>{
 const summaries=[];for(const [date,counts] of [['2026-09-01',[100,200,50]],['2026-10-15',[130,190,60]]])for(const time of [11,15,19])for(const [i,store] of ['ひまわり帯広店','イーグル スクエア帯広店','競合店'].entries())summaries.push({date,time,store,customers:counts[i],storeTotal:500,util:counts[i]/5});
 await page.goto('http://127.0.0.1:3102/');await page.locator('#restoreFile').setInputFiles({name:'growth.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({summaries,records:[],specials:[]}))});await page.locator('#summaryAggregation').selectOption('month');
 const panel=page.locator('#monthlyCustomerGrowth');await expect(panel).toBeVisible();await expect(panel).toContainText('2026-10 客数増加ランキング');await expect(panel).toContainText('前月 2026-09');await expect(panel).toContainText('月の一部');await expect(panel.locator('[data-growth-store]').first()).toContainText('ひまわり帯広店');await expect(panel.locator('[data-growth-store]').first()).toContainText('+30名');await expect(panel.locator('[data-growth-store]').first()).toContainText('+30%');await expect(panel.locator('[data-growth-store]')).toHaveCount(2);
 const cell=page.locator('#tableWrap tbody tr').last().locator('td[data-store="ひまわり帯広店"]');await expect(cell.locator('.growth-badge')).toContainText('★ 客数増加 +30名');await expect(cell).toHaveCSS('background-color','rgb(237, 245, 255)');await expect(page.locator('#tableWrap tbody tr').last().locator('td[data-store="イーグル スクエア帯広店"] .growth-badge')).toHaveCount(0);
 await page.locator('#summaryScope').selectOption('selected');await expect(panel.locator('[data-growth-store]')).toHaveCount(0);await expect(panel).toContainText('客数が増加した店舗はありません');await page.locator('#store').selectOption('ひまわり帯広店');await expect(panel.locator('[data-growth-store]')).toHaveCount(1);
 await page.locator('#summaryAggregation').selectOption('average');await expect(panel).toBeHidden();await page.locator('#summaryAggregation').selectOption('month');await expect(panel).toBeVisible();await page.locator('[data-tab="specials"]').click();await expect(panel).toBeHidden();
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBeTruthy();
});

test('客数増加店舗に上昇した貸玉種別の客数差と種別内シェア差を示す',async({page})=>{
 const summaries=[],records=[];for(const [date,counts] of [['2026-09-01',[10,10,20,80]],['2026-10-15',[20,40,10,10]]])for(const time of [11,15,19]){
  for(const [i,[store,rate]] of [['ひまわり帯広店','21.74円S'],['イーグル スクエア帯広店','12.5円S'],['ひまわり帯広店','1.12円P'],['イーグル スクエア帯広店','1円P']].entries())records.push({date,time,store,rate,customers:counts[i],machines:100});
  summaries.push({date,time,store:'ひまわり帯広店',customers:date.includes('-09-')?30:40,storeTotal:200},{date,time,store:'イーグル スクエア帯広店',customers:date.includes('-09-')?90:50,storeTotal:200});
 }
 await page.goto('http://127.0.0.1:3102/');await page.locator('#restoreFile').setInputFiles({name:'rate-growth.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({summaries,records,specials:[]}))});await page.locator('#summaryAggregation').selectOption('month');
 const store=page.locator('#monthlyCustomerGrowth [data-growth-store="ひまわり帯広店"]'),slot=store.locator('[data-growth-category="20S"]'),p=store.locator('[data-growth-category="1パチ"]');
 await expect(slot).toContainText('21.74円S');await expect(slot).toContainText('客数上昇');await expect(slot).toContainText('客数 20名（前月比 +10名）');await expect(slot).toContainText('シェア 33.3%（前月比 -16.7pt）');await expect(p).toContainText('シェア上昇');await expect(p).toContainText('客数 10名（前月比 -10名）');await expect(p).toContainText('シェア 50%（前月比 +30pt）');
 const cell=page.locator('#tableWrap tbody tr').last().locator('td[data-store="ひまわり帯広店"]');await expect(cell.locator('[data-growth-category="20S"]')).toContainText('+10名');await page.locator('#summaryScope').selectOption('selected');await page.locator('#store').selectOption('ひまわり帯広店');await expect(slot).toContainText('33.3%');
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBeTruthy();
});

test('最新月の客数相関を正負で切り替え相関店舗の客数シェアと種別を表示する',async({page})=>{
 const summaries=[],records=[];for(const [i,date] of ['2026-10-01','2026-10-02','2026-10-03','2026-10-04'].entries())for(const time of [11,15,19])for(const [store,customers] of [['イーグル スクエア帯広店',[10,20,30,40][i]],['連動店',[20,40,60,80][i]],['逆行店',[40,30,20,10][i]]]){
  const row={date,time,store,customers,storeTotal:100};summaries.push(row);records.push({...row,rate:store.startsWith('イーグル')?'12.5円S':'21.74円S',machines:100});
 }
 await page.goto('http://127.0.0.1:3102/');await page.locator('#restoreFile').setInputFiles({name:'correlation.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({summaries,records,specials:[]}))});await page.locator('#summaryAggregation').selectOption('month');
 const panel=page.locator('#storeCorrelation'),all=panel.locator('[data-correlation-category="店舗全体"]');await expect(panel).toBeVisible();await expect(all).toContainText('連動店');await expect(all).toContainText('+1.000');await expect(all).toContainText('平均客数 50名');await expect(all).toContainText('シェア 50%');await expect(all).toContainText('4日');await expect(panel.locator('[data-correlation-category="20S"]')).toContainText('21.74円S');
 await page.locator('#correlationDirection').selectOption('negative');await expect(all).toContainText('逆行店');await expect(all).toContainText('-1.000');await expect(all).toContainText('平均客数 25名');await expect(all).toContainText('シェア 25%');
 await page.locator('#store').selectOption('連動店');await expect(all).toContainText('逆行店');await expect(panel).toContainText('帯広店');await page.locator('#summaryAggregation').selectOption('average');await expect(panel).toBeHidden();
});
test('市場要約・店舗種別マトリクス・曜日比較・グラフへの移動',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto('/');
 const d={summaries:[],records:[],specials:[]};
 for(const [date,a,b] of [['2026-09-03',40,60],['2026-09-10',40,60],['2026-09-17',40,60],['2026-09-24',40,60],['2026-10-01',30,90]])for(const time of [11,15,19])for(const [store,customers] of [['イーグル スクエア帯広店',a],['ひまわり帯広店',b]]){const r={date,time,store,customers,event:date==='2026-10-01'?'ポイント交換会':''};d.summaries.push(r);d.records.push({...r,rate:'12.5円S',machines:100});d.specials.push({...r,group:'ジャグラー',machines:100})}
 await page.locator('#restoreFile').setInputFiles({name:'insights.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(d))});
 const content=page.locator('#insightContent');await expect(content).toContainText('市場の平均客数は 120人');await expect(content).toContainText('↓ −10人');await expect(content).toContainText('ポイント交換会');await expect(content.locator('thead')).toContainText('ひまわり帯広店');
 await page.locator('#insightMode').selectOption('weekday');await expect(content).toContainText('比較 4日平均');await expect(page.locator('#insightMode')).toHaveValue('weekday');
 await content.locator('[data-insight-category="20S"]').first().click();await expect(page.locator('#rate')).toHaveValue('20S');await expect(page.locator('#chartGroup')).toHaveValue('');
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBeTruthy();expect(errors).toEqual([]);
});
test('注目機種群の台数推移と前月差・減台時の優先確認',async({page})=>{
 await page.goto('/');const d={summaries:[],records:[],specials:[]};
 for(const [date,machines,customers] of [['2026-09-01',40,20],['2026-10-01',20,10]])for(const time of [11,15,19])for(const store of ['イーグル スクエア帯広店','ひまわり帯広店']){const r={date,time,store,customers,util:50};d.summaries.push(r);d.specials.push({...r,group:'ジャグラー',machines})}
 await page.locator('#restoreFile').setInputFiles({name:'capacity.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(d))});
 await expect(page.locator('#insightContent')).toContainText('平均台数 40台 → 20台');await expect(page.locator('#insightContent')).toContainText('減台と客数減少');
 await page.locator('[data-tab="specials"]').click();await page.locator('#detailPeriod').selectOption('month');
 await expect(page.locator('#detailMachines')).toBeVisible();await expect(page.locator('#detailChartValues')).toContainText('比較元台数 40台');await expect(page.locator('#detailChartValues')).toContainText('台数差 -20台');await expect(page.locator('#detailChartValues')).toContainText('台数範囲 20台〜20台');
});
test('市場要約の前日・前週切替が比較日と客数差に連動し選択を維持する',async({page})=>{
 await page.goto('/');const d={summaries:[],records:[],specials:[]};
 for(const [date,n] of [['2026-09-24',10],['2026-09-30',20],['2026-10-01',40]])for(const time of [11,15,19])for(const store of ['イーグル スクエア帯広店','ひまわり帯広店']){const r={date,time,store,customers:n,machines:100,event:'ポイント交換会'};d.summaries.push(r);d.records.push({...r,rate:'20S'})}
 await page.locator('#restoreFile').setInputFiles({name:'comparison.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(d))});
 const content=page.locator('#insightContent');await page.locator('#insightMode').selectOption('day');await expect(content).toContainText('比較：2026-09-30');await expect(content).toContainText('↑ ＋20人');await expect(content).toContainText('各日を前日と比較');
 await page.locator('#insightMode').selectOption('week');await expect(content).toContainText('比較：2026-09-24');await expect(content).toContainText('↑ ＋30人');await expect(content).toContainText('各日を前週の同じ曜日と比較');await expect(page.locator('#insightMode')).toHaveValue('week');
});
test('スマホからPCへ連携JSONを渡し既存データ・設定を保持し再読込で重複しない',async({page,browser})=>{
 await page.goto('/');const row={date:'2026-10-01',time:11,store:'イーグル スクエア帯広店',customers:20,event:'交換会',machines:40};
 await page.locator('#restoreFile').setInputFiles({name:'source.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({summaries:[row],records:[{...row,rate:'12.5円S'}],specials:[{...row,group:'ジャグラー'}],pendingEmails:[{id:'private',text:'未送信本文'}],mailKeys:['m1'],connectionMode:'manual'}))});
 const downloadEvent=page.waitForEvent('download');await page.locator('#transferExport').click();const download=await downloadEvent,path=await download.path();const data=JSON.parse(readFileSync(path,'utf8'));expect(data.pendingEmails).toBeUndefined();expect(data.connectionMode).toBeUndefined();expect(data.specials[0].machines).toBe(40);
 const pcContext=await browser.newContext({viewport:{width:1440,height:900}});try{const pc=await pcContext.newPage();await pc.goto('/');
 await pc.locator('#restoreFile').setInputFiles({name:'existing.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({summaries:[{...row,customers:99},{...row,date:'2026-09-01'}],records:[],specials:[],mailKeys:[]}))});
 await pc.locator('#transferFile').setInputFiles(path);await expect(pc.locator('#transferStatus')).toContainText('店舗総合 0件・貸玉 1件・機種群 1件');await pc.locator('#transferFile').setInputFiles(path);await expect(pc.locator('#transferStatus')).toContainText('店舗総合 0件・貸玉 0件・機種群 0件');
 await pc.reload();const savedEvent=pc.waitForEvent('download');await pc.locator('#transferExport').click();const saved=JSON.parse(readFileSync(await (await savedEvent).path(),'utf8'));expect(saved.summaries).toHaveLength(2);expect(saved.summaries.find(r=>r.date===row.date).customers).toBe(99);expect(saved.specials[0].group).toBe('ジャグラー');
 await pc.locator('#transferFile').setInputFiles({name:'bad.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({summaries:[{...row,customers:-1}],records:[],specials:[]}))});await expect(pc.locator('#transferStatus')).toContainText('不正なデータ');await expect(pc.locator('#kDays')).toHaveText('2');
 }finally{await pcContext.close()}
});
test('曜日別平均客数は全店舗を比較し月別・指定期間・時間・店舗を切り替える',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto('/');const d={summaries:[],records:[],specials:[]};
 for(const [date,a,b] of [['2026-09-07',100,10],['2026-10-05',10,40],['2026-10-12',30,60],['2026-10-06',30,20]])for(const time of [11,15,19])for(const [store,n] of [['イーグル スクエア帯広店',a],['ひまわり帯広店',b]])d.summaries.push({date,time,store,customers:n+(time===19?6:0)});
 await page.locator('#restoreFile').setInputFiles({name:'weekday.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(d))});
 await page.locator('#weekdayMonth').selectOption('2026-10');await expect(page.locator('#weekdayContext')).toContainText('2026-10-01〜2026-10-31');await expect(page.locator('#weekdayPeaks')).toContainText('★ 火曜 32人');await expect(page.locator('#weekdayPeaks')).toContainText('★ 月曜 52人');await expect(page.locator('#weekdayTable')).toContainText('取得 2日');await expect(page.locator('#weekdayTable')).toContainText('未取得');
 await expect(page.locator('#weekdayPeaks')).toContainText('弱い曜日：▼ 月曜 22人');await expect(page.locator('#weekdayTable')).toContainText('▼ 弱い');await expect(page.locator('#weekdayTable')).toContainText('期間平均比');
 await page.locator('#weekdayStore').selectOption('ひまわり帯広店');await expect(page.locator('#weekdayBars')).toContainText('ひまわり帯広店');await expect(page.locator('#weekdayBars')).toContainText('52人');
 await page.locator('#time').selectOption('11');await expect(page.locator('#weekdayPeaks')).toContainText('★ 火曜 30人');await expect(page.locator('#weekdayStore')).toHaveValue('ひまわり帯広店');await expect(page.locator('#weekdayMonth')).toHaveValue('2026-10');
 await page.locator('#weekdayMonth').selectOption('2026-09');await expect(page.locator('#weekdayPeaks')).toContainText('★ 月曜 100人');await page.locator('#weekdayMonth').selectOption('');await expect(page.locator('#weekdayContext')).toContainText('2026-07-04〜2026-10-12');expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBeTruthy();expect(errors).toEqual([]);
});
test('11時未報告は15・19時平均で市場・比較・月・曜日へ反映し再読込後も維持',async({page})=>{
 await page.goto('/');const d={summaries:[],records:[],specials:[]};
 for(const date of ['2026-11-18','2026-11-19'])for(const time of [11,15,19])for(const store of ['イーグル スクエア帯広店','ひまわり帯広店']){if(date==='2026-11-19'&&store==='ひまわり帯広店'&&time===11)continue;const r={date,time,store,customers:store==='イーグル スクエア帯広店'?100:time===15?246:191,util:50,machines:100};d.summaries.push(r);d.records.push({...r,rate:'20S'});d.specials.push({...r,group:'ジャグラー'})}
 await page.locator('#restoreFile').setInputFiles({name:'delayed-open.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(d))});
 await page.locator('#store').selectOption('ひまわり帯広店');await expect(page.locator('#kLatest')).toHaveText('218.5');await expect(page.locator('#latestCustomerInfo')).toContainText('15・19時平均');
 await page.locator('#from').fill('2026-11-19');await page.locator('#from').dispatchEvent('change');await expect(page.locator('#marketSizeRows').locator('tr').filter({hasText:'全種別'})).toContainText('318.5名');
 await page.locator('#insightMode').selectOption('day');await expect(page.locator('#insightContent')).toContainText('市場の平均客数は 318.5人');await expect(page.locator('#tableWrap')).toContainText('15・19時平均');
 await page.locator('#weekdayMonth').selectOption('2026-11');await expect(page.locator('#weekdayPeaks')).toContainText('木曜 218.5人');
 await page.locator('#summaryAggregation').selectOption('month');await expect(page.locator('#tableWrap')).toContainText('15・19時平均を1日含む');
 await page.reload();await page.locator('#store').selectOption('ひまわり帯広店');await expect(page.locator('#kLatest')).toHaveText('218.5');
});
