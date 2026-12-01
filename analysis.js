export function capacityStats(rows){
 const valid=rows.length&&rows.every(r=>Number.isFinite(r.machines));
 return valid?{machines:Math.round(rows.reduce((sum,r)=>sum+r.machines,0)/rows.length*10)/10,machinesMin:Math.min(...rows.map(r=>r.machinesMin??r.machines)),machinesMax:Math.max(...rows.map(r=>r.machinesMax??r.machines))}:{machines:null,machinesMin:null,machinesMax:null};
}
export function comparisonDate(date,period,customDate=''){
 const d=new Date(`${date}T00:00:00Z`);
 if(!Number.isFinite(d.getTime()))return null;
 if(period==='custom'){
  if(!/^\d{4}-\d{2}-\d{2}$/.test(customDate))return null;
  const selected=new Date(`${customDate}T00:00:00Z`);return Number.isFinite(selected.getTime())&&selected.toISOString().slice(0,10)===customDate?customDate:null;
 }
 if(period==='month'){
  const day=d.getUTCDate();d.setUTCDate(1);d.setUTCMonth(d.getUTCMonth()-1);
  const month=d.getUTCMonth();d.setUTCDate(day);if(d.getUTCMonth()!==month)return null;
 }else{const days=Number(period);if(![1,7,28].includes(days))return null;d.setUTCDate(d.getUTCDate()-days);}
 return d.toISOString().slice(0,10);
}
export function compareRows(current,previous){
 const delta=key=>current?.[key]!=null&&previous?.[key]!=null?Math.round((current[key]-previous[key])*10)/10:null;
 return {customers:delta('customers'),util:delta('util'),share:delta('share')};
}
export function monthlyCustomerGrowth(rows,history){
 const month=rows.map(r=>r.date).sort().at(-1)||null,previousMonth=month?comparisonDate(month,'month'):null;
 const current=rows.filter(r=>r.date===month),prior=new Map(history.filter(r=>r.date===previousMonth).map(r=>[r.store,r]));
 const compared=current.filter(r=>Number.isFinite(r.customers)&&Number.isFinite(prior.get(r.store)?.customers));
 const gainers=compared.map(r=>{const p=prior.get(r.store);return {...r,previousCustomers:p.customers,previousDays:p.days||0,delta:compareRows(r,p).customers,changePercent:p.customers>0?Math.round((r.customers/p.customers-1)*1000)/10:null};}).filter(r=>r.delta>0).sort((a,b)=>b.delta-a.delta);
 let rank=0,previousDelta=null;gainers.forEach((r,i)=>{if(r.delta!==previousDelta){rank=i+1;previousDelta=r.delta;}r.rank=rank;});
 const dates=[...new Set(current.flatMap(r=>r.coverageDates||[r.date]))].sort(),from=dates[0]||month,to=dates.at(-1)||month;
 return {month,previousMonth,gainers,comparedStores:compared.length,from,to,partial:Boolean(month&&(from!==month||to!==periodBounds(month,'month').end))};
}
export function monthlyRateChanges(data,{from='',to=''}={}){
 const records=data.records||[],categories=[...new Set(records.map(r=>rateCategory(r.rate)))],result=[];
 for(const category of categories){
  const categoryRecords=records.filter(r=>rateCategory(r.rate)===category);
  const daily=averageTrendRows(data,{rate:category}),history=periodTrendRows(daily,'month');
  const current=periodTrendRows(daily.filter(r=>(!from||r.date>=from)&&(!to||r.date<=to)),'month');
  for(const row of current){
   const previousDate=comparisonDate(row.date,'month'),previous=history.find(r=>r.date===previousDate&&r.store===row.store),delta=compareRows(row,previous);
   const rates=[...new Set(categoryRecords.filter(r=>r.store===row.store&&r.date>=row.date&&r.date<=row.periodEnd&&(!from||r.date>=from)&&(!to||r.date<=to)).map(r=>r.rate))].sort();
   result.push({...row,category,rates,previousDate,previousCustomers:previous?.customers??null,previousShare:previous?.share??null,customerDelta:delta.customers,shareDelta:delta.share,customerUp:delta.customers>0,shareUp:delta.share>0});
  }
 }
 return result;
}
export function storeCustomerCorrelations(data,{target,from='',to='',direction='positive'}={}){
 const categories=['店舗全体',...[...new Set((data.records||[]).map(r=>rateCategory(r.rate)))].sort()];
 return categories.map(category=>{
  const rows=averageTrendRows(data,{from,to,...(category==='店舗全体'?{}:{rate:category})}).filter(r=>Number.isFinite(r.customers));
  const own=new Map(rows.filter(r=>r.store===target).map(r=>[r.date,r.customers])),stores=[...new Set(rows.map(r=>r.store))].filter(s=>s!==target),candidates=[];
  for(const store of stores){
   const paired=rows.filter(r=>r.store===store&&own.has(r.date));if(paired.length<3)continue;
   const x=paired.map(r=>own.get(r.date)),y=paired.map(r=>r.customers),mx=x.reduce((a,b)=>a+b,0)/x.length,my=y.reduce((a,b)=>a+b,0)/y.length;
   let xx=0,yy=0,xy=0;for(let i=0;i<x.length;i++){xx+=(x[i]-mx)**2;yy+=(y[i]-my)**2;xy+=(x[i]-mx)*(y[i]-my);}
   if(xx===0||yy===0)continue;
   const coefficient=Math.max(-1,Math.min(1,xy/Math.sqrt(xx*yy)));if(direction==='negative'?coefficient>=-1e-12:coefficient<=1e-12)continue;
   const dates=paired.map(r=>r.date).sort(),matched=new Set(dates),market=rows.filter(r=>matched.has(r.date)).reduce((sum,r)=>sum+r.customers,0),sum=y.reduce((a,b)=>a+b,0);
   const rates=category==='店舗全体'?[]:[...new Set((data.records||[]).filter(r=>r.store===store&&matched.has(r.date)&&rateCategory(r.rate)===category).map(r=>r.rate))].sort();
   candidates.push({store,coefficient,days:paired.length,dates,customers:Math.round(my*10)/10,share:market>0?Math.round(sum/market*1000)/10:null,rates});
  }
  candidates.sort((a,b)=>(direction==='negative'?a.coefficient-b.coefficient:b.coefficient-a.coefficient)||b.days-a.days||a.store.localeCompare(b.store,'ja'));
  const winner=candidates[0]||null,tied=winner?candidates.filter(r=>Math.abs(r.coefficient-winner.coefficient)<1e-12):[];
  return {category,winner,tied,comparedStores:candidates.length};
 });
}
export function mergeRows(local,incoming,kind){
 const key=r=>JSON.stringify([r.date,r.time,r.store,kind==='records'?r.rate:kind==='specials'?r.group:'']);
 const rows=new Map();for(const r of [...local,...incoming])rows.set(key(r),r);
 return [...rows.values()];
}
export function rateCategory(rate){
 const match=String(rate).normalize('NFKC').replace(/\s+/g,'').match(/^(\d+(?:\.\d+)?)円?([PS])$/i);
 if(!match)return rate==='20スロ'?'20S':rate;const price=Number(match[1]),kind=match[2].toUpperCase();
 if(kind==='P'){
  if([0.25,0.56].includes(price))return '0.56P';
  if(price>=1&&price<=1.25)return '1パチ';
  if(price>=2.5&&price<=4.5)return '4パチ';
 }else{
  if(price>=5&&price<=6.25)return '5スロ';
  if([11.24,11.25,12.5,20,21.73,21.74].includes(price))return '20S';
 }
 return rate;
}
// Market size is an average of daily market counts, never a sum across days.
// Average each store first; an absent 11:00 observation may use 15:00 and 19:00.
export function marketSizeRows(data,{from='',to='',time='average'}={}){
 if(from&&to&&from>to)return [];
 const inRange=r=>(!from||r.date>=from)&&(!to||r.date<=to),records=(data.records||[]).filter(inRange);
 const categories=[...new Set(records.map(r=>rateCategory(r.rate)))].sort((a,b)=>a.localeCompare(b,'ja'));
 const hours=time==='average'?[11,15,19]:[Number(time)];
 return ['全種別',...categories].map(category=>{
  const source=category==='全種別'?(data.summaries||[]).filter(inRange):records.filter(r=>rateCategory(r.rate)===category);
  const observations=new Map();
  for(const r of source)if(hours.includes(r.time))observations.set(JSON.stringify([r.date,r.time,r.store,category==='全種別'?'':r.rate]),r);
  const dates=new Map();
  for(const r of observations.values()){
   if(!dates.has(r.date))dates.set(r.date,new Map());const times=dates.get(r.date);
   if(!times.has(r.time))times.set(r.time,[]);times.get(r.time).push(r);
  }
  const valid=[];
  if(time==='average'){
   const daily=averageTrendRows(data,{from,to,...(category==='全種別'?{}:{rate:category})});
   for(const date of dates.keys()){const rows=daily.filter(r=>r.date===date);if(!rows.length||rows.some(r=>!Number.isFinite(r.customers)))continue;valid.push({date,customers:rows.reduce((sum,r)=>sum+r.customerMean,0),stores:rows.map(r=>r.store).sort()});}
  }else for(const [date,times] of dates){
   const samples=hours.map(hour=>times.get(hour)||[]),cohorts=samples.map(rows=>JSON.stringify([...new Set(rows.map(r=>r.store))].sort()));
   if(!samples.every(rows=>rows.length&&rows.every(r=>Number.isFinite(r.customers)))||!cohorts.every(c=>c===cohorts[0]))continue;
   valid.push({date,customers:samples.reduce((sum,rows)=>sum+rows.reduce((n,r)=>n+r.customers,0),0)/hours.length,stores:[...new Set(samples[0].map(r=>r.store))].sort()});
  }
  const meanCustomers=valid.length?valid.reduce((n,r)=>n+r.customers,0)/valid.length:null;
  return {category,meanCustomers,customers:meanCustomers==null?null:Math.round(meanCustomers*10)/10,days:valid.length,unavailableDays:dates.size-valid.length,storesMin:valid.length?Math.min(...valid.map(r=>r.stores.length)):0,storesMax:valid.length?Math.max(...valid.map(r=>r.stores.length)):0,coverage:valid.map(({date,stores})=>({date,stores})).sort((a,b)=>a.date.localeCompare(b.date))};
 });
}
export function marketSizeComparison(data,filters={}){
 const dates=[...(data.summaries||[]),...(data.records||[])].map(r=>r.date).sort(),from=filters.from||dates[0],to=filters.to||dates.at(-1);
 const shift=date=>{
  if(!comparisonDate(date,'custom',date))return null;
  const d=new Date(date+'T00:00:00Z'),day=d.getUTCDate();d.setUTCDate(1);d.setUTCMonth(d.getUTCMonth()-1);
  const last=new Date(Date.UTC(d.getUTCFullYear(),d.getUTCMonth()+1,0)).getUTCDate();d.setUTCDate(Math.min(day,last));return d.toISOString().slice(0,10);
 };
 const fullMonth=(start,end)=>start&&start.endsWith('-01')&&end===periodBounds(start,'month')?.end;
 const previousFrom=shift(from),previousTo=fullMonth(from,to)?periodBounds(previousFrom,'month').end:shift(to);
 const rows=marketSizeRows(data,{...filters,from,to}),previous=new Map((previousFrom&&previousTo?marketSizeRows(data,{...filters,from:previousFrom,to:previousTo}):[]).map(r=>[r.category,r]));
 const signature=(row,start)=>JSON.stringify(row.coverage.map(r=>[Math.round((Date.parse(r.date)-Date.parse(start))/86400000),r.stores]));
 const completeMonth=(row,start,end)=>fullMonth(start,end)&&row.days===Number(end.slice(-2));
 const stableStores=row=>{const names=row.coverage.map(r=>JSON.stringify(r.stores));return names.length&&names.every(n=>n===names[0])?names[0]:null;};
 return {from,to,previousFrom,previousTo,rows:rows.map(row=>{
  const prior=previous.get(row.category),hasData=Number.isFinite(row.customers)&&Number.isFinite(prior?.customers);
  const comparable=hasData&&(signature(row,from)===signature(prior,previousFrom)||(completeMonth(row,from,to)&&completeMonth(prior,previousFrom,previousTo)&&stableStores(row)&&stableStores(row)===stableStores(prior)));
  return {...row,previousCustomers:prior?.customers??null,previousDays:prior?.days||0,delta:comparable?Math.round((row.meanCustomers-prior.meanCustomers)*10)/10:null,changePercent:comparable&&prior.meanCustomers>0?Math.round((row.meanCustomers/prior.meanCustomers-1)*1000)/10:null,reason:!Number.isFinite(row.customers)?'当期データ未取得':!Number.isFinite(prior?.customers)?'前月データ未取得':!comparable?'報告店舗・取得日が異なるため比較不可':''};
 })};
}
export function trendRows(data,{group='',rate='',time=11,from='',to=''}={}){
 const source=(group?data.specials:rate?data.records:data.summaries)||[];
 const buckets=new Map();
 for(const row of source){
  if(row.time!==time||(from&&row.date<from)||(to&&row.date>to)||(group&&row.group!==group)||(rate&&rateCategory(row.rate)!==rate))continue;
  const key=JSON.stringify([row.date,row.time,row.store]);
  if(!buckets.has(key))buckets.set(key,[]);buckets.get(key).push(row);
 }
 const result=[...buckets.values()].map(rows=>{
  if(rows.length===1)return {...rows[0]};
  const customers=rows.reduce((sum,r)=>sum+r.customers,0),machines=rows.every(r=>Number.isFinite(r.machines))?rows.reduce((sum,r)=>sum+r.machines,0):null;
  return {...rows[0],customers,machines,util:machines>0?Math.round(customers/machines*1000)/10:null,share:null};
 });
 const totals=new Map();for(const row of result){const key=JSON.stringify([row.date,row.time]);totals.set(key,(totals.get(key)||0)+row.customers);}
 return result.map(row=>{const total=totals.get(JSON.stringify([row.date,row.time]));return {...row,share:total>0?Math.round(row.customers/total*1000)/10:null,shareSource:'calculated'};});
}

export function averageTrendRows(data,filters={}){
 const buckets=new Map();
 for(const time of [11,15,19])for(const row of trendRows(data,{...filters,time})){
  const key=JSON.stringify([row.date,row.store]);if(!buckets.has(key))buckets.set(key,[]);buckets.get(key).push(row);
 }
 const averages=[...buckets.values()].map(rows=>{
  const hours=rows.map(r=>r.time).sort((a,b)=>a-b),fallback=hours.length===2&&hours[0]===15&&hours[1]===19,complete=hours.length===3||fallback;
  const mean=key=>complete&&rows.every(r=>Number.isFinite(r[key]))?Math.round(rows.reduce((sum,r)=>sum+r[key],0)/rows.length*10)/10:null;
  return {...rows[0],time:'average',hours,complete,averageBasis:fallback?'15・19時平均':'11・15・19時平均',fallbackDays:fallback?1:0,customerMean:complete&&rows.every(r=>Number.isFinite(r.customers))?rows.reduce((sum,r)=>sum+r.customers,0)/rows.length:null,...capacityStats(complete?rows:[]),customers:mean('customers'),util:mean('util'),share:mean('share'),shareSource:'calculated'};
 });
 // Mixed observation counts need a shared denominator based on store averages.
 const mixedDates=new Set(averages.filter(r=>r.fallbackDays).map(r=>r.date));
 const markets=new Map();for(const row of averages)if(mixedDates.has(row.date)){const m=markets.get(row.date)||{total:0,valid:true};m.valid=m.valid&&Number.isFinite(row.customerMean);m.total+=row.customerMean||0;markets.set(row.date,m);}
 return averages.map(row=>{const m=markets.get(row.date);return m?{...row,share:m.valid&&m.total>0&&Number.isFinite(row.customerMean)?Math.round(row.customerMean/m.total*1000)/10:null}:row;});
}
export function periodBounds(date,period){
 const start=new Date(`${date}T00:00:00Z`);if(!Number.isFinite(start.getTime()))return null;
 if(period==='week')start.setUTCDate(start.getUTCDate()-(start.getUTCDay()+6)%7);
 if(period==='month')start.setUTCDate(1);
 const end=new Date(start);
 if(period==='week')end.setUTCDate(end.getUTCDate()+6);
 if(period==='month'){end.setUTCMonth(end.getUTCMonth()+1);end.setUTCDate(0);}
 return {start:start.toISOString().slice(0,10),end:end.toISOString().slice(0,10)};
}
export function periodTrendRows(rows,period='day'){
 if(period==='day')return rows;
 const buckets=new Map(),markets=new Map();
 for(const row of rows){
  const bounds=periodBounds(row.date,period);if(!bounds)continue;
  const key=JSON.stringify([bounds.start,row.store]);if(!buckets.has(key))buckets.set(key,[]);buckets.get(key).push(row);
  if(!markets.has(bounds.start))markets.set(bounds.start,{sum:0,dates:new Set()});
  if(Number.isFinite(row.customers)){const market=markets.get(bounds.start);market.sum+=row.customers;market.dates.add(row.date);}
 }
 return [...buckets.values()].map(source=>{
  const bounds=periodBounds(source[0].date,period),valid=source.filter(r=>Number.isFinite(r.customers)),market=markets.get(bounds.start);
  const sum=valid.reduce((n,r)=>n+r.customers,0),mean=key=>{const values=valid.map(r=>r[key]).filter(Number.isFinite);return values.length?Math.round(values.reduce((n,v)=>n+v,0)/values.length*10)/10:null;};
  return {...source[0],date:bounds.start,periodEnd:bounds.end,period,fallbackDays:valid.reduce((n,r)=>n+(r.fallbackDays||0),0),...capacityStats(valid),days:valid.length,reportedDays:source.length,coverageDates:valid.map(r=>r.date).sort(),periodDays:market.dates.size,complete:valid.length>0,customers:mean('customers'),util:mean('util'),share:valid.length&&market.sum>0?Math.round(sum/market.sum*1000)/10:null,shareSource:'calculated',marketTotal:market.dates.size?Math.round(market.sum/market.dates.size*10)/10:null};
 });
}
export function marketSnapshot(current,previous,target){
 const total=rows=>{if(!rows.some(r=>Number.isFinite(r.customers)))return null;const preset=rows.find(r=>Number.isFinite(r.marketTotal));return preset?preset.marketTotal:Math.round(rows.filter(r=>Number.isFinite(r.customers)).reduce((sum,r)=>sum+r.customers,0)*10)/10;};
 const coverage=r=>{
  const offsets=r.coverageDates?.map(day=>Math.round((Date.parse(day)-Date.parse(r.date))/86400000)).sort((a,b)=>a-b)||[];
  const fullDays=r.periodEnd?Math.round((Date.parse(r.periodEnd)-Date.parse(r.date))/86400000)+1:0;
  return r.period==='month'&&offsets.length===fullDays&&offsets.every((offset,i)=>offset===i)?'full-month':offsets;
 };
 const signature=rows=>JSON.stringify(rows.map(r=>[r.store,r.complete??true,r.time==='average'&&r.complete?'daily-average':r.hours||[],coverage(r)]).sort((a,b)=>a[0].localeCompare(b[0])));
 const comparable=previous.length>0&&signature(current)===signature(previous);
 const own=current.find(r=>r.store===target),prevOwn=previous.find(r=>r.store===target);
 const ranked=current.filter(r=>Number.isFinite(r.share)).sort((a,b)=>b.share-a.share);
 const delta=(a,b)=>Number.isFinite(a)&&Number.isFinite(b)?Math.round((a-b)*10)/10:null;
 return {total:total(current),totalDelta:comparable?delta(total(current),total(previous)):null,own,ownCustomerDelta:own&&prevOwn&&signature([own])===signature([prevOwn])?delta(own.customers,prevOwn.customers):null,ownShareDelta:comparable?delta(own?.share,prevOwn?.share):null,rank:Number.isFinite(own?.share)?ranked.filter(r=>r.share>own.share).length+1:null,leader:ranked[0]||null,reported:current.length,validStores:current.filter(r=>Number.isFinite(r.customers)).length,rankedStores:ranked.length,comparable};
}

export function rangeTrendRows(rows,from,to){
 if(!comparisonDate(from,'custom',from)||!comparisonDate(to,'custom',to)||from>to)return [];
 const source=rows.filter(r=>r.date>=from&&r.date<=to),buckets=new Map(),days=new Set();
 let marketSum=0;
 for(const r of source){const key=JSON.stringify([r.store,r.time,r.rate||'']);if(!buckets.has(key))buckets.set(key,[]);buckets.get(key).push(r);if(Number.isFinite(r.customers)){marketSum+=r.customers;days.add(r.date);}}
 return [...buckets.values()].map(group=>{
  const valid=group.filter(r=>Number.isFinite(r.customers)),sum=valid.reduce((n,r)=>n+r.customers,0);
  const mean=key=>{const values=valid.map(r=>r[key]).filter(Number.isFinite);return values.length?Math.round(values.reduce((a,b)=>a+b,0)/values.length*10)/10:null;};
  return {...group[0],date:from,periodEnd:to,period:'range',fallbackDays:valid.reduce((n,r)=>n+(r.fallbackDays||0),0),...capacityStats(valid),customers:mean('customers'),util:mean('util'),share:valid.length&&marketSum>0?Math.round(sum/marketSum*1000)/10:null,days:valid.length,reportedDays:group.length,coverageDates:valid.map(r=>r.date).sort(),periodDays:days.size,marketTotal:days.size?Math.round(marketSum/days.size*10)/10:null};
 });
}

export function shareDeclineAlerts(data,{target,time='average'}={}){
 const latest=[...(data.summaries||[]),...(data.records||[]),...(data.specials||[])].map(r=>r.date).filter(date=>comparisonDate(date,'custom',date)).sort().at(-1);
 if(!latest)return {latest:null,dates:[],alerts:[],unavailable:[],checked:0};
 const yesterday=comparisonDate(latest,'1'),dates=[comparisonDate(yesterday,'1'),yesterday,latest],hours=time==='average'?[11,15,19]:[Number(time)],alerts=[],unavailable=[];
 const categories=[...new Set((data.records||[]).filter(r=>r.store===target).map(r=>rateCategory(r.rate)))].map(name=>({kind:'貸玉種別',name,filters:{rate:name}}));
 const monitoredGroups=new Set((data.specials||[]).filter(r=>r.store===target&&r.dataSource!=='csv').map(r=>r.group));
 const groups=[...new Set((data.specials||[]).filter(r=>r.store===target).map(r=>r.group))].map(name=>({kind:'機種群',name,filters:{group:name}}));
 const recentRates=new Map(),recentGroups=new Map();
 for(const [rows,index,name] of [[data.records||[],recentRates,r=>rateCategory(r.rate)],[data.specials||[],recentGroups,r=>r.group]])for(const row of rows){
  if(row.date<dates[0]||row.date>latest)continue;const key=name(row);if(!index.has(key))index.set(key,[]);index.get(key).push(row);
 }
 let checked=0;
 for(const item of [...categories,...groups]){
  const source={records:recentRates.get(item.name)||[],specials:recentGroups.get(item.name)||[]};
  const samples=time==='average'?[averageTrendRows(source,{...item.filters,from:dates[0],to:latest})]:hours.map(hour=>trendRows(source,{...item.filters,time:hour,from:dates[0],to:latest}));
  const cohorts=dates.map(date=>JSON.stringify(samples.map(rows=>rows.filter(r=>r.date===date&&Number.isFinite(r.customers)).map(r=>r.store).sort())));
  const enough=samples.every(rows=>dates.every(date=>rows.filter(r=>r.date===date&&Number.isFinite(r.customers)).length>=2&&rows.some(r=>r.date===date&&r.store===target&&Number.isFinite(r.share))));
  if(!enough){unavailable.push({...item,reason:'3日分の自店・競合データが不足'});continue;}
  if(!cohorts.every(value=>value===cohorts[0])){unavailable.push({...item,reason:'日ごとに報告店舗が異なる'});continue;}
  const shares=dates.map(date=>samples.reduce((sum,rows)=>sum+rows.find(r=>r.date===date&&r.store===target).share,0)/samples.length).map(v=>Math.round(v*10)/10);
  checked++;
  const means=dates.map(date=>samples.reduce((sum,rows)=>sum+rows.find(r=>r.date===date&&r.store===target).customers,0)/samples.length);
  const shareDeclining=shares[0]>shares[1]&&shares[1]>shares[2],customerDeclining=item.kind==='機種群'&&monitoredGroups.has(item.name)&&means[0]>means[1]&&means[1]>means[2];
  if(shareDeclining||customerDeclining){
   const customers=means.map(v=>Math.round(v*10)/10),customerChange=Math.round((means[2]-means[0])*10)/10;
   alerts.push({kind:item.kind,name:item.name,dates,shares,customers,customerChange,shareDeclining,customerDeclining,drop:Math.round((shares[0]-shares[2])*10)/10});
  }
 }
 alerts.sort((a,b)=>Number(b.shareDeclining)-Number(a.shareDeclining)||(a.shareDeclining?b.drop-a.drop:a.customerChange-b.customerChange)||a.name.localeCompare(b.name,'ja'));
 return {latest,dates,alerts,unavailable,checked};
}
