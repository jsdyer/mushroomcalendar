import {MONTHS,filterRecords,seasonal,summary,topTaxa,cells,toCSV} from './model.mjs?v=season2';
const $=id=>document.getElementById(id),fmt=n=>n.toLocaleString('en-CA'),NS='http://www.w3.org/2000/svg';
let previousArea,data,history,latest,filtered=[],limit=50,month=null,taxon=null,cell=null;
function el(tag,text,className){const node=document.createElement(tag);if(text!==undefined)node.textContent=text;if(className)node.className=className;return node;}
function svg(tag,attrs={},text){const n=document.createElementNS(NS,tag);for(const[k,v]of Object.entries(attrs))n.setAttribute(k,String(v));if(text!==undefined)n.textContent=text;return n;}
function filters(){return Object.fromEntries(['area','year','quality','search','privacy','accuracy','license'].map(k=>[k,$(k).value]).concat([['wild',$('wild').checked],['month',month],['taxon',taxon],['cell',cell]]));}
function chooseRegions(preferred, comparison) {
  const keys=Object.keys(data.areas);
  const primary=keys.includes(preferred) ? preferred : keys.includes('langley')?'langley':keys[0];
  const choices=keys.filter(key=>key!==primary);
  const option=key=>new Option(data.areas[key].name,key);
  $('area').replaceChildren(...keys.map(option));
  previousArea=primary;$('area').value=primary;
  $('peer').replaceChildren(...choices.map(option));
  $('peer').value=choices.includes(comparison) ? comparison : choices.includes('halifax')?'halifax':choices[0];
  $('swap').disabled=!choices.length;
  $('examples').hidden=false;
  for(const b of $('examples').querySelectorAll('button'))b.hidden=!keys.includes(b.dataset.first)||!keys.includes(b.dataset.second);
}

function drawSeason(f) {
  const mode=$('resolution').value, share=$('measure').value==='share';
  const pair=[f.area,$('peer').value].filter(Boolean);
  const series=pair.map(key=>{
    const bins=seasonal(filterRecords(data.records,{...f,area:key,month:null,cell:null}),mode);
    const total=bins.reduce((sum,n)=>sum+n,0);
    return {name:data.areas[key].name, bins, total, values:bins.map(n=>share?(total?100*n/total:0):n)};
  });
  const max=Math.max(1,...series.flatMap(region=>region.values));
  const amount=(r,i)=>!r.total?'No matching records':fmt(r.bins[i])+' of '+fmt(r.total)+' ('+(100*r.bins[i]/r.total).toFixed(1)+'%)';
  const labels=['year','quality','privacy','accuracy','license'].filter(k=>k==='year'||k==='quality'||f[k]&&f[k]!=='all').map(k=>$(k).selectedOptions[0]?.text);
  const selected=taxon&&data.records.find(r=>String(r.taxon_id)===String(taxon));
  if(f.wild)labels.push('Wild only');
  if(f.search.trim())labels.unshift('“'+f.search.trim()+'”');
  if(selected)labels.unshift(selected.common||selected.name);
  $('scope').textContent=labels.join(' · ');
  $('season-note').textContent=(share?'Each bar shows the percentage of that area’s matching sightings in the period.':'Each bar counts matching sightings.')+
    (mode==='month'?' Full height is '+(share?max.toFixed(1)+'%':fmt(max)+' sightings')+'. Pick a month for exact figures.':' Weeks run from 1 to 53.')+' More sightings can mean more people looking.';
  $('peaks').replaceChildren(...series.map((r,j)=>{
    const i=r.bins.indexOf(Math.max(...r.bins)),ties=r.bins.filter(n=>n===r.bins[i]).length;
    const card=el('div',undefined,'peak side-'+j);
    card.append(el('b',r.name));
    if(r.total)card.append(el('strong',(mode==='month'?MONTHS[i]:'Week '+(i+1))+(ties>1?' · tied peak':' · peak')),el('span',amount(r,i)));
    else card.append(el('span','No matching records'));
    return card;
  }));
  const months=$('month-buttons');
  months.hidden=mode==='week';
  $('season-chart').hidden=mode==='month';
  for(const [i,b] of [...months.children].entries()){
    b.setAttribute('aria-pressed',String(i+1===month));
    b.title=MONTHS[i]+' · '+series.map(r=>r.name+' '+amount(r,i)).join(' · ');
    b.setAttribute('aria-label',b.title);
    const bars=el('span',undefined,'bars');
    for(const [j,r] of series.entries()){
      const bar=el('i',undefined,'side-'+j);
      bar.style.height=(r.values[i]/max*100)+'%';
      bars.append(bar);
    }
    b.replaceChildren(bars,el('span',MONTHS[i]));
  }
  $('readout').textContent=month?MONTHS[month-1]+' · '+series.map(r=>r.name+' '+amount(r,month-1)).join(' · '):'Showing all months below for '+series[0].name+'.';
  $('all-months').hidden=!month;
  if(mode==='week'){
    const chart=svg('svg',{viewBox:'0 0 800 210','aria-hidden':'true'});
    const top=share?Math.ceil(max/4)*4:Math.max(4,Math.ceil(max/4)*4);
    for(let i=0;i<=4;i++){
      const y=180-i*40;
      chart.append(svg('line',{x1:45,x2:790,y1:y,y2:y,stroke:'#dfe3d4'}),svg('text',{x:40,y:y+4,'text-anchor':'end',fill:'#344c38','font-size':13},fmt(top*i/4)+(share?'%':'')));
    }
    for(let i=0;i<53;i++){
      for(const [j,r] of series.entries()){
        const h=160*r.values[i]/top;
        const bar=svg('rect',{x:47+i*14+j*6,y:180-h,width:5,height:h,fill:j?'#bd6e49':'#365c3c'});
        bar.append(svg('title',{},r.name+' · week '+(i+1)+' · '+amount(r,i)));
        chart.append(bar);
      }
      if(i%8===0||i===52)chart.append(svg('text',{x:47+i*14,y:200,'font-size':14},String(i+1)));
    }
    $('season-chart').replaceChildren(chart);
  }
  const totals=series.map(region=>fmt(region.total)+' in '+region.name).join(' · ');
  const note=mode==='week'?'Obscured month-only records are excluded. Week 53 is retained.':'Month selection filters the map and records, while the chart keeps the full seasonal context.';
  const description=(mode==='month'?'Monthly':'ISO-week')+' '+(share?'share':'count')+' chart. Matching observations total '+totals+'. '+note;
  $('season-chart').setAttribute('aria-label',description);
  $('chart-summary').textContent=description;
  $('primary-legend').textContent=series[0].name;
  $('peer-legend').textContent=series[1]?.name||'';

}
function chip(label,fn){const button=el('button',label+' ×','chip');button.addEventListener('click',fn);$('active-filters').append(button);}
function drawMap(rows,f){const map=$('map');map.replaceChildren();const area=data.areas[f.area],[s,w,n,e]=area.bounds,x=lon=>40+(lon-w)/(e-w)*410,y=lat=>285-(lat-s)/(n-s)*250;for(let i=0;i<=4;i++){const xx=40+i*102.5,yy=35+i*62.5;map.append(svg('line',{x1:xx,x2:xx,y1:35,y2:285,stroke:'#d0d7c4'}));map.append(svg('line',{x1:40,x2:450,y1:yy,y2:yy,stroke:'#d0d7c4'}));map.append(svg('text',{x:xx,y:307,'text-anchor':'middle','font-size':10,fill:'#67755f'},Math.abs(w+i*(e-w)/4).toFixed(2)+'°W'));map.append(svg('text',{x:34,y:yy+3,'text-anchor':'end','font-size':9,fill:'#67755f'},(n-i*(n-s)/4).toFixed(2)));}map.append(svg('text',{x:450,y:22,'text-anchor':'end','font-size':10,fill:'#67755f'},'N ↑ · geographic grid'));const points=cells(rows),max=Math.max(1,...points.map(c=>c.count));for(const c of points){const dot=svg('circle',{cx:Math.max(40,Math.min(450,x(c.longitude))),cy:Math.max(35,Math.min(285,y(c.latitude))),r:4+Math.sqrt(c.count/max)*13,class:'map-cell'+(cell===c.key?' selected':''),tabindex:0,role:'button','aria-label':`${fmt(c.count)} observations near ${c.latitude}, ${c.longitude}; select this grid cell`});dot.append(svg('title',{},`${fmt(c.count)} observations · rounded centre ${c.latitude}, ${c.longitude}`));const select=()=>{cell=cell===c.key?null:c.key;limit=50;render();};dot.addEventListener('click',select);dot.addEventListener('keydown',event=>{if(event.key==='Enter'||event.key===' '){event.preventDefault();select();}});map.append(dot);}const[cy,cx]=area.centre;map.append(svg('path',{d:`M${x(cx)-4},${y(cy)}h8 M${x(cx)},${y(cy)-4}v8`,stroke:'#142c20','stroke-width':2}));map.append(svg('text',{x:x(cx)+7,y:y(cy)-7,'font-size':11,fill:'#233b28'},area.name.split(',')[0]));const mapped=rows.filter(r=>r.latitude!==null).length;$('map-note').textContent=`${fmt(mapped)} open-location records in ${fmt(points.length)} cells. ${fmt(rows.length-mapped)} records are not mapped. Larger circles contain more records; grid rounding can move an edge point to the boundary.`;$('osm').href=`https://www.openstreetmap.org/?mlat=${cy}&mlon=${cx}#map=11/${cy}/${cx}`;}
function drawRecords(){const tbody=$('records');tbody.replaceChildren();const rows=filtered.slice().sort((a,b)=>b.date.localeCompare(a.date)||Number(b.id)-Number(a.id)).slice(0,limit);for(const r of rows){const tr=el('tr'),name=el('td');name.append(el('strong',r.name),el('span',r.common||r.rank));tr.append(name,el('td',r.date),el('td',r.quality.replaceAll('_',' ')));const credit=el('td');credit.append(el('div',r.observer),el('span',r.license.toUpperCase()));tr.append(credit);const location=el('td',r.privacy==='obscured'?'Obscured':r.latitude===null?'Unavailable':'Coarse grid');if(r.accuracy!==null)location.append(el('span',`Source ±${fmt(r.accuracy)} m`));tr.append(location);const source=el('td'),link=el('a','View ↗');link.href=`https://www.inaturalist.org/observations/${encodeURIComponent(r.id)}`;link.target='_blank';link.rel='noreferrer';link.setAttribute('aria-label',`View ${r.name} observation ${r.id} on iNaturalist`);source.append(link);tr.append(source);tbody.append(tr);}$('record-count').textContent=`Showing ${fmt(rows.length)} of ${fmt(filtered.length)}`;$('more').hidden=rows.length>=filtered.length;$('empty').hidden=filtered.length>0;}
function render(){if(!data)return;const f=filters();filtered=filterRecords(data.records,f);const s=summary(filtered);$('region-title').textContent=data.areas[f.area].name;for(const[k,v]of Object.entries({count:s.count,taxa:s.taxa,observers:s.observers,peak:s.peak}))$('stat-'+k).textContent=typeof v==='number'?fmt(v):v;$('active-filters').replaceChildren();if(month)chip(MONTHS[month-1],()=>{month=null;render();});if(taxon){const t=data.records.find(r=>String(r.taxon_id)===String(taxon));chip(t?.name||'Selected taxon',()=>{taxon=null;render();});}if(cell)chip('Selected map cell',()=>{cell=null;render();});drawSeason(f);drawMap(filterRecords(data.records,{...f,cell:null}),f);const taxa=$('taxa');taxa.replaceChildren();for(const t of topTaxa(filtered,9)){const b=el('button',undefined,'taxon'),name=el('div');name.append(el('strong',t.name),el('span',t.common||t.rank));b.append(name,el('b',fmt(t.count)));b.addEventListener('click',()=>{taxon=String(t.id);cell=null;limit=50;render();});taxa.append(b);}if(!filtered.length)taxa.append(el('p','No taxa match this selection.','muted'));drawRecords();$('download').disabled=!filtered.length;}
function metadata(){const totals=data.queries.reduce((n,q)=>n+q.source_total,0);$('snapshot-status').textContent=`${fmt(data.records.length)} licensed observations · complete selected queries`;$('freshness').textContent=`Captured ${data.captured_at.slice(0,10)} · checked ${(data.checked_at||data.captured_at).slice(0,10)}`;$('coverage').textContent=`Observation dates ${data.period.start} to ${data.period.end}. ${fmt(data.records.length)} included records from ${fmt(totals)} source matches across fixed regional rectangles. These areas include nearby communities and are not municipal boundaries. Only the stated licences are queried; complete does not mean every observation or every fungus.`;$('query-details').replaceChildren(...data.queries.map(q=>{const a=data.areas[q.area],li=el('li'),link=el('a',`${a.name}: ${fmt(q.included)} included / ${fmt(q.source_total)} API matches`);link.href=q.url;link.rel='noreferrer';link.target='_blank';li.append(link,el('span',` · ${q.pages.length} pages · ${q.skipped_invalid} omitted for missing/invalid fields. Bounds ${a.bounds.join(', ')} (south, west, north, east).`));return li;}));$('history-note').textContent=history.length===1?'One baseline capture is retained so far. Change comparisons become available after a changed dataset is collected.':`${history.length} captures retained. This capture: ${fmt(data.changes?.added||0)} added, ${fmt(data.changes?.changed||0)} changed, ${fmt(data.changes?.removed||0)} removed compared with its predecessor. Added records can include newly covered areas. The first five-region capture added Edmonton, Winnipeg and London to the two original studies.`;}
async function loadSnapshot(value,initial=false){$('error').hidden=true;$('snapshot').disabled=true;try{if(value==='latest')data=latest;else{const entry=history.find(e=>e.file===value);if(!entry||!/^archive\/[0-9-]+\/[A-Za-z0-9.-]+\.json\.gz$/.test(entry.file))throw Error('Invalid archive path');if(!('DecompressionStream'in globalThis))throw Error('This browser cannot open compressed captures. Use the latest capture or a newer browser.');const response=await fetch('./'+entry.file);if(!response.ok)throw Error('Could not download retained capture');const bytes=await new Response(response.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();const hash=[...new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))].map(b=>b.toString(16).padStart(2,'0')).join('');if(hash!==entry.sha256)throw Error('Retained capture integrity check failed');const parsed=JSON.parse(new TextDecoder().decode(bytes));if(parsed.schema!==1||!Array.isArray(parsed.records))throw Error('Invalid retained capture');data=parsed;}
  const params=new URLSearchParams(location.search);
  chooseRegions(initial?params.get('area'):$('area').value,initial?params.get('compare'):$('peer').value);
  if(initial && /^(?:[1-9]|1[0-2])$/.test(params.get('month')||'')) month=Number(params.get('month'));
  cell=null;limit=50;metadata();render();}catch(error){$('error').textContent=error.message;$('error').hidden=false;}finally{$('snapshot').disabled=false;}}
$('area').addEventListener('change',()=>{
  chooseRegions($('area').value,$('peer').value===$('area').value?previousArea:$('peer').value);
  cell=null;limit=50;render();
});
$('peer').addEventListener('change',render);
$('swap').onclick=()=>{chooseRegions($('peer').value,$('area').value);cell=null;limit=50;render();};
$('all-months').onclick=()=>{month=cell=null;limit=50;render();$('seasons').focus();};
function resetFilters(){
  for(const id of ['year','privacy','accuracy','license'])$(id).value='all';
  $('quality').value='research';$('search').value='';$('wild').checked=true;
  month=taxon=cell=null;limit=50;
}
for(const b of $('examples').querySelectorAll('button'))b.onclick=()=>{
  resetFilters();chooseRegions(b.dataset.first,b.dataset.second);
  $('resolution').value='month';$('measure').value='share';$('search').value=b.dataset.search||'';
  month=Number(b.dataset.month)||null;render();$('seasons').focus();$('seasons').scrollIntoView({block:'start'});
};
for(const id of ['year','quality','privacy','accuracy','license','wild'])$(id).addEventListener('change',()=>{cell=null;limit=50;render();});$('search').addEventListener('input',()=>{taxon=null;cell=null;limit=50;render();});$('resolution').onchange=()=>{month=cell=null;limit=50;render();};$('measure').onchange=render;$('snapshot').addEventListener('change',()=>loadSnapshot($('snapshot').value));$('more').addEventListener('click',()=>{limit+=50;drawRecords();});$('reset').addEventListener('click',()=>{resetFilters();render();});$('download').addEventListener('click',()=>{const blob=new Blob(['\uFEFF'+toCSV(filtered)],{type:'text/csv;charset=utf-8'}),url=URL.createObjectURL(blob),a=el('a');a.href=url;a.download=`mushroomcalendar-${$('area').value}-${data.captured_at.slice(0,10)}.csv`;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);});for(const[i,name]of MONTHS.entries()){const b=el('button',name);b.dataset.month=String(i+1);b.setAttribute('aria-pressed','false');b.addEventListener('click',()=>{month=month===i+1?null:i+1;cell=null;limit=50;render();});$('month-buttons').append(b);}
try{const responses=await Promise.all([fetch('./data/current.json'),fetch('./data/history.json')]);if(responses.some(r=>!r.ok))throw Error('The saved observations could not be loaded. Please reload the page.');[latest,history]=await Promise.all(responses.map(r=>r.json()));if(latest.schema!==1||!latest.records?.length||!Array.isArray(history))throw Error('The saved data did not pass its format check.');$('snapshot').replaceChildren();const option=el('option','Latest checked dataset');option.value='latest';$('snapshot').append(option);for(const entry of history.slice().reverse()){const option=el('option',entry.captured_at.slice(0,16).replace('T',' ')+' UTC · '+fmt(entry.count));option.value=entry.file;$('snapshot').append(option);}await loadSnapshot('latest',true);}catch(error){$('snapshot-status').textContent='Field notebook unavailable';$('error').textContent=error.message;$('error').hidden=false;}
