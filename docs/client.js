/* Secure same-origin transport for the existing golf UI. No credentials in browser storage. */
(() => {
'use strict';
let cockpit=null, mode=null, testMode=false, switching=false, deleteMode=null, version=-1, revisions={}, baseline='', pendingRemote=null, commitScheduled=false, saving=false, checking=false, invites=[], currentInvite='', invitedId='', epoch=0;
const originalRender=render, originalHome=a17Home, originalReport=a17OpenReport, originalRounds=a17Rounds, originalGo=a17Go;
const originalMeta=()=>({first:a17Meta.first,released:a17Meta.released,proposed:a17Meta.proposed||null});
const copy=x=>structuredClone(x);
try{const m=/^#einladung=(10|[1-9])\.([A-Za-z0-9_-]{32})$/.exec(location.hash);if(m){invitedId=m[1];currentInvite=m[2];history.replaceState(null,'',location.pathname)}}catch{}
function notice(t){setCloudStatus(t);const n=el('agcServerNotice');if(n)n.textContent=t}
async function api(url,data){
 const action=url==='report'&&data===undefined?'report-get':url;
 return window.agc171Device.call(action,['login','state','logout','pins'].includes(action)?data||{}:{...data,mode});
}
function clearModeDrafts(){
 if(scorePhotoUrl)URL.revokeObjectURL(scorePhotoUrl);
 scorePhotoUrl=null;scorePhotoFile=null;retainedOcrResult=null;paperRegions=[];paperImage=null;a17OcrRound=null;
 el('ocrResult')?.replaceChildren();el('a17Report').hidden=true;el('a17Report').innerHTML='';
 pendingRemote=null;invites=[];volatileStorage.clear();
}

function cleanDb(x){const out=copy(x);for(const rd of out.rounds)if(rd.matchplay?.pairs?.length===0)delete rd.matchplay;return out}
function formState(){return {db:cleanDb(db),meta:originalMeta()}}
function signature(){return JSON.stringify(formState())}
function apply(s){if(s.version<version)return;const next=s.mode||'live';if(mode!==null&&mode!==next){clearModeDrafts();r=0;mpRound=5;tab=s.session.role==='admin'?'Administration':'Übersicht'}mode=next;testMode=!!s.testMode;cockpit=s.cockpit||null;version=s.version;db=s.db;revisions=s.revisions||{};a17Meta={...s.meta,pins:[],testDate:'',testMode,sound:a17Meta?.sound!==false,adminPlayerId:0};golfSession=s.session;golfSession.player_name=pById(golfSession.player_id)?.name||'';a17Map();baseline=signature()}
function logoutLocal(clearInvite=true){if(scorePhotoUrl)URL.revokeObjectURL(scorePhotoUrl);scorePhotoUrl=null;scorePhotoFile=null;retainedOcrResult=null;epoch++;version=-1;mode=null;testMode=false;cockpit=null;clearModeDrafts();pendingRemote=null;invites=[];if(clearInvite){currentInvite='';invitedId='';}golfSession=null;a17Meta={first:a17Date(),registered:{},confirmed:{},released:false,pins:[],sound:true};db=JSON.parse(el('golfDemoData').textContent);db.players=[];volatileStorage.clear();el('a17Report').hidden=true;el('a17Report').innerHTML='';tab='Übersicht';render()}
function error(e){if(e.status===409&&e.message.includes('Modus'))queueMicrotask(()=>loadCloud());if(e.status===401){logoutLocal();alert('Sitzung abgelaufen. Bitte erneut anmelden.')}else{notice(e.message);alert(e.message)}}
a17Map=function(){cloudPlayers=Object.fromEntries(db.players.map(p=>[p.id,'demo-player-'+p.id]));cloudRounds=Object.fromEntries(db.rounds.map((_,i)=>[i,'demo-round-'+i]));cloudRevisions={...revisions}}
a17Session=function(){throw Error('Sitzung nur über Server.')}
a17SaveMeta=function(){scheduleCommit()}
save=function(){if(pendingRemote){apply(pendingRemote);pendingRemote=null;notice('Server bestätigt.');return}scheduleCommit()}
undoLast=function(){alert('Korrekturen bitte gezielt im Admin-Bereich vornehmen.')}
function scheduleCommit(){if(!golfIsAdmin()||version<0||commitScheduled||switching)return;commitScheduled=true;queueMicrotask(commit)}
async function commit(){commitScheduled=false;if(!golfIsAdmin()||version<0||switching)return;if(saving){commitScheduled=true;return}const data=formState(),sig=JSON.stringify(data);if(sig===baseline)return;saving=true;document.querySelectorAll?.('#view button,#view input,#view select,#view textarea').forEach(x=>x.disabled=true);const e=epoch;try{const s=await api('admin',{version,...data});if(e!==epoch)return;apply(s);notice('Server bestätigt.');render()}catch(x){if(e!==epoch)return;error(x);saving=false;if(golfSession)await loadCloud()}finally{saving=false;if(commitScheduled){commitScheduled=false;scheduleCommit()}}}
renderLogin=function(){
 el('tabs').innerHTML='';
 const slots=Array.from({length:10},(_,i)=>[i+1,'Spieler '+String(i+1).padStart(2,'0')]), linked=!!(invitedId&&currentInvite);
 const credentials=`<label>Spieler<select id="a17LoginPlayer">${opts(slots,invitedId||1)}</select></label><label>Persönlicher Einladungscode<input id="secureInvite" type="password" autocomplete="off" placeholder="Aus der Einladung" value="${html(currentInvite)}"></label>`;
 el('view').innerHTML=`<div class="agc-login-shell a17-login"><img class="agc-login-photo" src="${a17Pic}" alt="Golfplatz in Andalusien"><div class="panel agc-login-card"><h2>Willkommen beim AGC!</h2><p class="muted">${linked?'Dein Einladungslink wurde übernommen.':'Öffne am besten deinen persönlichen Einladungslink.'}</p><form onsubmit="a17Login();return false">${linked?'<p class="agc-invite-note">Spieler '+String(invitedId).padStart(2,'0')+' · Einladung aus Link</p>':credentials}<label>Persönliche PIN (2 Ziffern)<input class="agc-pin" id="a17LoginPin" inputmode="numeric" pattern="[0-9]{2}" maxlength="2" type="password" autocomplete="off" required placeholder="••"></label><button type="submit" class="btn primary a17-wide">Anmelden</button><p class="agc-login-status" id="a17LoginMsg" role="status"></p><p class="muted">Deine Sitzung bleibt auf diesem Gerät bis zu 30 Tage gültig.</p>${linked?'<details class="agc-manual"><summary>Andere Einladung / manuell anmelden</summary>'+credentials+'</details>':''}</form></div><details class="agc-admin-login"><summary>Administrator-Zugang</summary><label>Admin-Passwort<input id="secureAdminPassword" type="password" autocomplete="current-password"></label><button class="btn" onclick="a17LoginAdmin()">Als Admin anmelden</button></details></div>`;
}

a17Login=async function(){const id=Number(el('a17LoginPlayer').value),pin=el('a17LoginPin').value,invite=el('secureInvite').value.trim();if(!/^\d{2}$/.test(pin)||!invite){el('a17LoginMsg').textContent='Einladung und zwei Ziffern erforderlich.';return}try{const s=await api('login',{role:'player',player_id:id,pin,invite});epoch++;apply(s);currentInvite='';invitedId='';player=id;r=Math.max(0,a17Day());a17Go('Übersicht')}catch(e){el('a17LoginMsg').textContent=e.message}}
a17LoginAdmin=async function(){const field=el('secureAdminPassword');const pw=field?.value||'';if(!pw)return alert('Bitte Admin-Passwort eingeben.');field.value='';try{const s=await api('login',{role:'admin',password:pw});epoch++;apply(s);a17Go('Administration')}catch(e){alert(e.message)}}
golfLogout=async function(){try{await api('logout',{})}catch(e){if(e.status!==401){error(e);return}}logoutLocal()}
a17BackPlayer=golfLogout;
a17ConfirmHcp=async function(){const p=pById(a17Own());if(!p||a17Meta.confirmed[p.id])return;const raw=el('a17Hcp').value.trim(),v=Number(raw.replace(',','.'));if(!raw||!Number.isFinite(v)||v< -10||v>54)return alert('Handicap prüfen.');if(!confirm(testMode?'Test-Handicap '+fmt(v)+' bestätigen? Das echte Handicap bleibt unverändert.':'Handicap '+fmt(v)+' verbindlich bestätigen? Danach darf nur Admin ändern.'))return;try{apply(await api('confirm-hcp',{hcp:v}));render()}catch(e){error(e)}}
a17SetDate=function(){if(!a17RequireAdmin())return;const v=el('a17First').value;if(!/^\d{4}-\d{2}-\d{2}$/.test(v))return alert('Datum wählen.');if(a17Meta.released&&v!==a17Meta.first)return alert('Turnierdatum fix.');a17Meta.first=v;save();render()}
const originalCanScore=a17CanScore;
a17CanScore=ri=>testMode?a17ValidSession()&&(golfIsAdmin()||!!a17Meta.confirmed[a17Own()]):originalCanScore(ri);
window.secureTestMode=async enabled=>{
 if(!golfIsAdmin()||switching||saving||checking||commitScheduled||cloudWriteBusy)return alert('Bitte laufende Synchronisation abwarten.');
 if(!confirm(enabled?'Testmodus für alle Spieler starten? Es wird eine frische, getrennte Übungsrunde mit vorbereiteten Teams und leeren Scores erstellt.':'Testmodus für alle beenden? Bitte Testprotokoll vorher bei Bedarf exportieren. Alle Testergebnisse, Test-Handicaps, Test-Teams und Testberichte werden verworfen. Die unveränderten Turnierdaten werden wieder angezeigt.'))return;
 switching=true;const e=epoch;render();
 try{const s=await api('test-mode',{enabled,version});if(e===epoch){apply(s);notice(enabled?'Testmodus aktiv.':'Testmodus beendet.');}}
 catch(x){if(e===epoch){error(x);await loadCloud()}}
 finally{switching=false;if(e===epoch&&golfSession)render()}
};
const testEventNames={login:'Anmeldung',test_visit:'Test geöffnet',hcp_confirmed:'Handicap bestätigt',score:'Score gespeichert',match_score:'Matchplay gespeichert', '18birdies_import':'18Birdies importiert',report_created:'Tagesbericht erstellt',admin_update:'Admin-Änderung',logout:'Abgemeldet'};
const testEventName=e=>testEventNames[e.action]||e.action;
const testTime=t=>t?new Date(t).toLocaleString('de-DE',{timeZone:'Europe/Berlin'}):'–';
const testActor=(e,rows)=>e.actor==='admin'?'Admin':rows.find(p=>p.id===e.actor)?.name||'Spieler '+e.actor;
function testEventDetail(e){
 const parts=[];
 if(Number.isInteger(e.ri))parts.push('Tag '+(e.ri+1));
 if(e.pid)parts.push('Spieler '+e.pid);
 if(e.hole!==undefined)parts.push('Loch '+(e.action==='match_score'?e.hole+1:e.hole));
 if(e.pids)parts.push('Spieler '+e.pids.join(', '));
 if(e.holes)parts.push(e.holes+' Lochscores');
 if(e.hcpChanges)parts.push(...e.hcpChanges.map(x=>'HCP Spieler '+x.pid+': '+x.previous+' → '+x.value));
 if(e.previous!==undefined&&e.value!==undefined)parts.push((e.previous===''?'leer':e.previous)+' → '+(e.value===''?'leer':e.value));
 return parts.join(' · ');
}
function testPlayerTable(c,links){
 return '<div style="overflow-x:auto">'+table(['Spieler','Test geöffnet','HCP','Lochscores','Karten 18/18','Manuell¹','Match¹','Importe¹','Berichte¹','Letzte Aktion'],c.players.map(p=>[
 html(p.name),p.visited?'Ja':'Nein',p.confirmed?'✓ '+html(p.hcp):'offen',p.holes,p.cards,p.manual,p.match,p.imports,p.reports,html(testTime(p.last))
 ]))+'</div>'+ (links?'<h3>Erfasste Löcher je Spieltag</h3><div style="overflow-x:auto">'+table(['Spieler',...db.rounds.map((_,i)=>'Tag '+(i+1))],c.players.map(p=>[html(p.name),...p.rounds.map((n,i)=>'<button class="btn" aria-label="Score-Korrektur Spieler '+p.id+' Tag '+(i+1)+'" onclick="secureTestCorrect('+p.id+','+i+')">'+n+'/18</button>')]))+'</div><p class="note">Auf einen Tageswert tippen, um die Scores zu prüfen oder zu korrigieren.</p>':'');
}
function testEventTable(events,rows){
 return events.length?'<div style="overflow-x:auto">'+table(['Zeit','Ausgeführt von','Aktion','Details'],events.map(e=>[html(testTime(e.at)),html(testActor(e,rows)),html(testEventName(e)),html(testEventDetail(e))]))+'</div>':'<p class="note">Noch keine Testaktionen aufgezeichnet.</p>';
}
function testCockpitView(){
 if(!testMode||!golfIsAdmin())return '';
 if(!cockpit)return '<div class="panel"><h2>Testcockpit</h2><p>Serverdaten fehlen. Bitte aktualisieren.</p><button class="btn" onclick="loadCloud()">Aktualisieren</button></div>';
 const c=cockpit,items=[['Test geöffnet',c.visited+' / '+c.players.length],['Handicap bestätigt',c.confirmed+' / '+c.players.length],['Erfasste Lochscores',c.holes],['Vollständige Karten',c.cards],['18Birdies-Importe',c.imports],['Tagesberichte',c.reports],['Manuelle Korrekturen',c.corrections]];
 return '<section class="panel" id="agcTestCockpit"><h2>Testcockpit</h2><p class="note">Seit '+html(testTime(c.started))+' · Automatische Aktualisierung bei Verbindung (ca. 15 s).</p>'+
 '<div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;margin:12px 0">'+items.map(([l,n])=>'<div style="padding:12px;border:1px solid #d5e0d9;border-radius:10px;background:#f7faf7"><small>'+html(l)+'</small><div style="font-size:23px;font-weight:700;color:#123e31">'+html(n)+'</div></div>').join('')+'</div>'+
 '<div class="actions"><button class="btn" onclick="loadCloud()">Aktualisieren</button><button class="btn primary" onclick="secureTestExport()">Testprotokoll als CSV</button><button class="btn" onclick="secureTestPrint()">Übersicht drucken / PDF</button></div>'+
 '<p class="note">Vor Reset oder Beenden das Testprotokoll exportieren. CSV enthält aktuelle Auswertung und die protokollierten erfolgreichen Serveraktionen. Keine PINs oder Einladungslinks.</p>'+
 '<h3>Testfortschritt je Spieler</h3>'+testPlayerTable(c,true)+'<p class="note">¹ Aktionen des angemeldeten Spielers, auch bei Eingaben für Mitspieler. Karten/Lochscores zählen die aktuellen gespeicherten Werte, nicht den Testerfolg. Test geöffnet = mindestens ein authentifizierter App-Zugriff in dieser Phase.</p>'+
 '<h3>Letzte Aktionen ('+c.recent.length+' von '+c.eventCount+')</h3>'+testEventTable(c.recent,c.players)+(c.limited?'<p class="note">Das Protokoll ist auf die letzten 5.000 Aktionen begrenzt; Aktionszahlen beziehen sich auf dieses Fenster.</p>':'')+
 '<div style="border-top:1px solid #d5e0d9;margin-top:12px;padding-top:12px"><button class="btn danger" '+(switching?'disabled':'')+' onclick="secureTestReset()">Testdaten auf null zurücksetzen</button><p class="note">Nur Testdaten, Test-HCP, Berichte und Testprotokoll löschen; der Testmodus bleibt aktiv. Echte Turnierdaten und Anmeldungen bleiben erhalten.</p></div></section>';
}
window.secureTestCorrect=(pid,ri)=>{
 if(!golfIsAdmin()||!testMode||switching||!pById(pid)||!db.rounds[ri])return;
 player=pid;r=ri;
 if(golfIsMatchRound(ri)){mpRound=ri;a17Go('Matchplay')}else a17Go('Scorekarte');
};
const csvCell=v=>{
 let t=String(v??'');
 // Prevent formula execution in Excel, including malicious-looking player names.
 if(/^[\s]*[=+\-@]/.test(t))t="'"+t;
 return '"'+t.replaceAll('"','""')+'"';
};
function testCsv(p){
 const c=p.summary;
 const rows=[
 ['ANDALUSIEN GOLF CUP – TESTPROTOKOLL (keine offiziellen Ergebnisse)'],
 ['Export (UTC)',p.generated],['Testbeginn',c.started],['Protokoll begrenzt auf 5000 Aktionen',c.limited?'Ja':'Nein'],
 ['Test geöffnet',c.visited,'Handicap bestätigt',c.confirmed,'Lochscores',c.holes,'Karten 18/18',c.cards,'Importe',c.imports,'Berichte',c.reports,'Manuelle Korrekturen',c.corrections],[],
 ['Spieler-ID','Spieler','Test geöffnet','HCP bestätigt','Test-HCP','Lochscores','Karten 18/18','Manuelle Aktionen','Matchplay-Aktionen','Importe','Berichte','Letzte Aktion UTC',...p.courses.map(r=>'Tag '+r.round+' '+r.course)],
 ...c.players.map(x=>[x.id,x.name,x.visited?'Ja':'Nein',x.confirmed?'Ja':'Nein',x.hcp,x.holes,x.cards,x.manual,x.match,x.imports,x.reports,x.last,...x.rounds]),[],
 ['Zeit UTC','Ausgeführt von (ID)','Ausgeführt von','Aktion','Details','Importierte Karten (vorher/nachher)'],
 ...p.events.map(e=>[e.at,e.actor,testActor(e,c.players),testEventName(e),testEventDetail(e),e.cards?JSON.stringify(e.cards):''])
 ];
 return '\uFEFF'+rows.map(row=>row.map(csvCell).join(';')).join('\r\n');
}
window.secureTestExport=async()=>{
 if(!golfIsAdmin()||!testMode||switching)return;
 const m=mode,e=epoch;
 try{
  const p=await api('test-protocol');if(m!==mode||e!==epoch)return;
  const url=URL.createObjectURL(new Blob([testCsv(p)],{type:'text/csv;charset=utf-8'})),a=document.createElement('a');
  a.href=url;a.download='AGC-Testprotokoll-'+p.generated.slice(0,10)+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),2000);
 }catch(x){if(e===epoch)error(x)}
};
window.secureTestPrint=async()=>{
 if(!golfIsAdmin()||!testMode||switching)return;
 const m=mode,e=epoch;
 try{
  const p=await api('test-protocol');if(m!==mode||e!==epoch)return;const c=p.summary;
  originalReport('<h1>AGC – Testprotokoll · KEINE offiziellen Ergebnisse</h1><p>Stand: '+html(testTime(p.generated))+' | Testbeginn: '+html(testTime(c.started))+'</p><p>Test geöffnet: '+c.visited+'/'+c.players.length+' · HCP bestätigt: '+c.confirmed+' · Lochscores: '+c.holes+' · Vollständige Karten: '+c.cards+' · Importe: '+c.imports+' · Berichte: '+c.reports+' · Manuelle Korrekturen: '+c.corrections+'</p>'+testPlayerTable(c,false)+'<h2>Letzte '+c.recent.length+' Aktionen</h2>'+testEventTable(c.recent,c.players)+'<p>Vollständiges verfügbares Protokoll als CSV exportieren. Aktionszahlen beziehen sich auf max. 5.000 Ereignisse.</p>',false);
 }catch(x){if(e===epoch)error(x)}
};
window.secureTestReset=async()=>{
 if(!golfIsAdmin()||!testMode||switching||saving||checking||commitScheduled||cloudWriteBusy)return alert('Reset nur im aktiven Testmodus ohne laufende Speicherung möglich.');
 if(!confirm('Testdaten wirklich auf null zurücksetzen? Alle bisherigen Testwerte, Test-Handicaps, Testberichte und das Testprotokoll werden verworfen. Vorher bei Bedarf CSV exportieren. Die App bleibt im Testmodus. Echte Daten und Anmeldungen bleiben erhalten.'))return;
 switching=true;const e=epoch;render();
 try{const s=await api('test-reset',{version});if(e===epoch){apply(s);alert('Testdaten zurückgesetzt. Eine neue Testphase ist aktiv.');}}
 catch(x){if(e===epoch){error(x);await loadCloud()}}
 finally{switching=false;if(e===epoch&&golfSession)render()}
};

a17Rounds=function(){return originalRounds().replace(/<label>Testdatum[\s\S]*?<\/label>/,'').replace('Testdatum (nur Simulation, leer = spanische Ortszeit)','Serverzeit')}
const originalDeleteCard=deletePlayerCard;
deletePlayerCard=async function(){
 if(cloudWriteBusy||switching)return alert('Bitte laufende Synchronisation abwarten.');
 deleteMode=mode;cloudWriteBusy=true;
 try{await originalDeleteCard()}finally{deleteMode=null;cloudWriteBusy=false;await loadCloud()}
};
cloudRequest=async function(p){if(deleteMode!==null&&deleteMode!==mode)throw Error('Modus geändert. Löschvorgang gestoppt.');const requestedMode=mode;if(!golfSession)throw Error('Bitte anmelden.');if(!['save_score','delete_score'].includes(p.action))throw Error('Aktion nicht unterstützt.');const ri=Number(String(p.round_id).replace('demo-round-','')),pid=Number(String(p.player_id).replace('demo-player-','')),hole=p.hole_number,k=ri+':'+pid+':'+hole;const out=await api('score',{ri,pid,hole,value:p.action==='delete_score'?'':p.strokes,revision:revisions[k]||0});if(requestedMode!==mode)throw Error('Modus geändert. Bitte aktualisieren.');revisions=out.state.revisions;pendingRemote=out.state;return {success:true,revision:out.revision}}
loadCloud=async function(){if(checking||saving)return;checking=true;const e=epoch;try{const s=await api('state');if(e!==epoch||s.version<version)return;apply(s);notice('Mit Server synchronisiert.');render()}catch(x){if(e!==epoch)return;if(x.status===401)logoutLocal(!!golfSession);else notice('Nicht synchronisiert: '+x.message)}finally{checking=false}}
connectCloud=loadCloud;
window.secureImportCards=async function(ri,entries,base){
 if(base.mode!==mode)throw Error('Turnier-/Testmodus geändert. Bitte Karte neu einlesen.');
 const cards=entries.map(e=>({pid:e.pid,vals:e.vals,revisions:Array.from({length:18},(_,j)=>{
  if(base.format!=='Matchplay')return base.revisions[ri+':'+e.pid+':'+(j+1)]||0;
  const i=base.pairs.findIndex(p=>p?.a===e.pid||p?.b===e.pid);if(i<0)throw Error('Spieler hat noch keine Matchplay-Paarung.');const side=base.pairs[i].a===e.pid?'a':'b';
  return base.revisions['m:'+ri+':'+i+':'+j+':'+side]||0;
 })}));
 // If pairings, course or format changed since recognition, do not submit silently.
 if(db.rounds[ri].format!==base.format||JSON.stringify((db.rounds[ri].matchplay?.pairs||[]).map(p=>p&&[p.a,p.b]))!==JSON.stringify(base.pairs.map(p=>p&&[p.a,p.b])))throw Error('Paarung oder Spielform wurde geändert. Bitte neu einlesen.');
 const out=await api('import-scores',{ri,entries:cards,format:base.format,course:base.course,pairIds:base.pairs.map(p=>p&&[p.a,p.b])});apply(out.state);return out;
};
window.secureImportBase=ri=>({mode,format:db.rounds[ri].format,course:db.rounds[ri].course,pairs:copy(db.rounds[ri].matchplay?.pairs||[]),revisions:copy(revisions)});
a17ExportBackup=async function(){if(testMode)return alert('Datensicherung nur im Turniermodus.');try{const b=await api('backup'),url=URL.createObjectURL(new Blob([b.ciphertext],{type:'text/plain'})),a=document.createElement('a');a.href=url;a.download='Andalusien-Sicherung-171.enc';a.click();setTimeout(()=>URL.revokeObjectURL(url),2000)}catch(e){error(e)}};

mpCanEdit=()=>a17CanScore(mpRound)&&golfIsMatchRound(mpRound);
mpSetHole=async function(i,j,side,val){const p=mpStore(mpRound).pairs[i];if(!a17RequireScore(mpRound)||!a17Warn(mpRound,p?.[side],j,val))return;const v=val===''?'':Number(val);if(cloudWriteBusy)return;cloudWriteBusy=true;try{const k='m:'+mpRound+':'+i+':'+j+':'+side;apply(await api('match',{ri:mpRound,pair:i,hole:j,side,value:v,revision:revisions[k]||0}));render()}catch(e){error(e);await loadCloud()}finally{cloudWriteBusy=false}}
a17PrintPins=function(){if(!a17RequireAdmin())return;originalReport('<h1>Andalusien Golf Cup · PIN-Liste</h1><p>Vertraulich. Einladungslink getrennt von PIN weitergeben.</p>'+table(['Nr.','Spieler','PIN'],invites.map(x=>[x.id,html(x.name),x.pin])),false)}
a17PinPage=function(){if(!golfIsAdmin())return '';return '<div class="panel"><h2>PINs und private Einladungen</h2><p>PIN und Einladungslink getrennt übermitteln. Einladung und PIN gelten in beiden Modi. PIN-Wechsel sind im Testmodus gesperrt.</p><button class="btn" onclick="securePins()">Liste laden</button>'+table(['Spieler','PIN','Einladung','Neu'],invites.map(x=>[html(x.name),html(x.pin),'<button class="btn" onclick="secureCopy('+x.id+')">Link kopieren</button>','<button class="btn" '+(testMode?'disabled':'')+' onclick="secureRotate('+x.id+')">Neu</button>']))+'<button class="btn" onclick="a17PrintPins()">PIN-Liste drucken</button></div>'}
window.securePins=async()=>{if(!golfIsAdmin())return;try{invites=await api('pins');render()}catch(e){error(e)}}
window.secureCopy=async(id)=>{const x=invites.find(v=>v.id===id);if(!x)return;try{await navigator.clipboard.writeText(x.link);alert('Einladungslink kopiert.')}catch{prompt('Einladungslink vertraulich kopieren:',x.link)}}
window.secureRotate=async(id)=>{if(testMode)return alert('PIN-Wechsel nur im Turniermodus.');if(!confirm('PIN und Einladung ersetzen sowie Sitzungen dieses Spielers abmelden?'))return;try{await api('rotate-pin',{id});await window.securePins()}catch(e){error(e)}}
a17Backup=function(){if(testMode)return '<div class="panel"><h2>Datensicherung</h2><p>Eine Sicherung der echten Turnierdaten ist nach Beenden des Testmodus wieder möglich.</p></div>';return '<div class="panel"><h2>Datensicherung</h2><p>Verschlüsselte Serversicherung. Schlüssel separat verwahren.</p><button class="btn primary" onclick="a17ExportBackup()">Verschlüsselte Sicherung speichern</button></div>'}
const markReport=content=>testMode?'<p style="font-size:20px;font-weight:bold;color:#9a3412">TESTMODUS – kein offizielles Ergebnis</p>'+content:content;
a17OpenReport=function(content,persist=true){originalReport(markReport(content),false);if(persist)api('report',{ri:r}).catch(e=>notice('Bericht konnte nicht serverseitig gesichert werden: '+e.message))}
a17RestorePdf=async function(){try{const requestedMode=mode,snap=await api('report');if(requestedMode!==mode)return;const liveDb=db,liveMeta=a17Meta;let report;try{db=snap.db;a17Meta={...liveMeta,...snap.meta};report='<h1>ANDALUSIEN GOLF CUP · Tagesbericht</h1>'+a17DailyBody(snap.ri)}finally{db=liveDb;a17Meta=liveMeta}originalReport(markReport(report),false)}catch(e){alert(e.message)}}
a17Demo=a17Reset=function(){alert('Testmodus über Administration steuern.')}
const i=a17AdminMenu.findIndex(x=>x[0]==='🧠 OCR-Training');if(i>=0)a17AdminMenu.splice(i,1);
function homeScoreCount(ri,p){
 if(!p)return '';
 const rd=db.rounds[ri];let count=0;
 if(golfIsMatchRound(ri)){const pair=mpStore(ri).pairs.find(x=>x.a===p.id||x.b===p.id);if(pair){const side=pair.a===p.id?'a':'b';count=Object.values(pair.holes||{}).filter(h=>h?.[side]!==''&&h?.[side]!=null&&Number(h[side])>0).length}}
 else count=(rd.scores[p.id]||[]).filter(v=>v!==''&&v!=null&&Number(v)>0).length;
 return '<p class="muted">Erfasst: <strong>'+count+' / 18 Löcher</strong></p>';
}
a17Home=function(){
 const p=pById(a17Own()), day=a17Day();
 if(p&&!a17Meta.confirmed[p.id])return a17HcpPage().replace('Bitte korrigieren und verbindlich bestätigen. Danach ist nur der Admin berechtigt, das Handicap zu ändern.',testMode?'Übungs-Handicap bestätigen. Dein echtes Handicap bleibt unverändert.':'Bitte korrigieren und verbindlich bestätigen. Danach ist nur der Admin berechtigt, das Handicap zu ändern.');
 if(!a17Meta.released||(!testMode&&day<0&&a17Now()<a17Meta.first))return originalHome();
 const ended=!testMode&&day<0&&a17Now()>a17AddDate(a17Meta.first,5);
 const ri=testMode?Math.max(0,Math.min(5,r)):day>=0?day:Math.max(0,Math.min(5,db.rounds.filter((_,i)=>a17AddDate(a17Meta.first,i)<a17Now()).length-1));
 const rd=db.rounds[ri],t=teamPoints(ri),total={Cadiz:0,Sevilla:0};
 for(let i=0;i<5;i++){if(!testMode&&a17AddDate(a17Meta.first,i)>a17Now())continue;const q=teamPoints(i);total.Cadiz+=q.Cadiz;total.Sevilla+=q.Sevilla}
 const allowed=a17CanScore(ri), team=p?.team==='Cadiz'?'Cádiz':p?.team==='Sevilla'?'Sevilla':'Team noch offen';
 return `<div class="agc-home-greeting"><h2>Hallo ${html(p?.name||'Administrator')}!</h2>${p?'<p>'+html(team)+' · HCP '+fmt(p.hcp)+' bestätigt</p>':''}</div>
 <div class="panel agc-round-card"><img src="${a17Pic}" alt=""><div class="agc-round-info"><div class="agc-round-kicker">${ended?'Turnierzeitraum beendet':testMode?'Übung · Spieltag '+(ri+1)+' / 6':(day>=0?'Heute · ':'')+'Spieltag '+(ri+1)+' / 6'}</div><h2>${html(rd.course)}</h2><p>${html(rd.format)}${rd.challenge==='Keine'?'':' · '+html(rd.challenge)}</p>${testMode?'<label>Übungsspieltag<select onchange="r=+this.value;render()">'+opts(db.rounds.map((d,i)=>[i,(i+1)+' · '+html(d.course)]),ri)+'</select></label>':''}</div></div>
 ${allowed&&(!ended||golfIsAdmin())?`<div class="agc-home-actions"><button class="btn primary" onclick="window.agcHomeScore(${ri},false)">18Birdies importieren</button><button class="btn" onclick="window.agcHomeScore(${ri},true)">${golfIsMatchRound(ri)?'Matchplay manuell eingeben':'Score manuell eingeben'}</button></div>`:ended?'':'<p class="muted">Score-Eingabe am jeweiligen Spieltag verfügbar.</p>'}
 ${ended?'<div class="agc-home-actions"><button class="btn primary" onclick="a17Go(\'Ranglisten\')">Gesamtranglisten ansehen</button><button class="btn" onclick="a17Go(\'Mannschaftswertung\')">Mannschaftswertung ansehen</button></div>':''}
 <div class="panel agc-home-score"><h2>Mannschaftswertung ${testMode?'· Übungstag':day>=0?'heute':'· Tag '+(ri+1)}</h2>${a17Pair(t.Cadiz,t.Sevilla)}<p>${a17DayStatus(ri)}</p></div>
 <div class="panel agc-home-score"><h2>Meine Tageswertung</h2>${a17Personal(ri,p)}${homeScoreCount(ri,p)}<button class="btn" onclick="r=${ri};a17Go('Tageswertung')">Alle Ergebnisse ansehen</button></div>
 <div class="panel agc-home-score"><h2>Team-Pokal · Gesamtstand (Tage 1–5)</h2>${a17Pair(total.Cadiz,total.Sevilla)}</div>
 ${p?'<div class="panel"><h2>Deine Turnierstatistik</h2>'+a17StatsPanel(p)+'</div>':''}<h2>Weitere Funktionen</h2>${a17Menu(a17Public)}`;
};
window.agcHomeScore=(ri,manual)=>{
 if(saving||commitScheduled||cloudWriteBusy||switching)return alert('Bitte Speicherung abwarten.');
 if(!a17CanScore(ri))return alert('Score-Eingabe für diesen Spieltag gesperrt.');
 if(manual&&golfIsMatchRound(ri)){mpRound=ri;a17Go('Matchplay');if(tab==='Matchplay'&&mpRound!==ri){mpRound=ri;render()}return;}
 r=ri;a17Go('Scorekarte');
 // The legacy navigation resets player rounds in live mode; preserve chosen test round.
 if(tab==='Scorekarte'&&testMode&&r!==ri){r=ri;render()}
 if(tab==='Scorekarte')el(manual?'agcManualScore':'agcImportScore')?.scrollIntoView({block:'start'});
};

a17ScoreView=function(){
 if(!a17CanScore(r))return '<div class="panel"><h2>Scorekarte gesperrt</h2><p>Nur am Spieltag, sonst nur Admin.</p></div>';
 if(!pById(player))player=db.players[0]?.id||1;
 let full=a17OriginalScore();
 const match=full.match(/<div class="panel" style="background:#f7faf7"><h3>📷 Scorekarte aus Bild übernehmen[\s\S]*?<p class="note">[\s\S]*?<\/p><\/div>/);
 if(!match)return '<div class="panel"><h2>Scorekarte nicht verfügbar</h2><p>Bitte Admin kontaktieren.</p></div>';
 let imp=match[0].replace('<div class="panel"','<div id="agcImportScore" class="panel"').replace('📷 Scorekarte aus Bild übernehmen','📱 18Birdies-Scorekarte importieren').replace(/<button[^>]*id="modePaper"[\s\S]*?<\/button>/,'').replace(/<div id="paperPanel"[\s\S]*?<p class="note">/,'<p class="note">').replace(/<p class="note">[\s\S]*?<\/p>/,'<p class="note">Originalbild bleibt auf deinem Gerät. Nur bestätigte Scores werden gemeinsam an Supabase übertragen. 1–2 Spieler pro Bild empfohlen.</p><button class="btn" onclick="loadCloud()">Scores aktualisieren</button>').replace('value="3" selected','value="3"').replace('value="2">2 Spieler','value="2" selected>2 Spieler');
 if(golfIsMatchRound(r))return '<div class="panel">'+(testMode?'<label>Übungsrunde<select onchange="r=+this.value;render()">'+opts(db.rounds.map((rd,i)=>[i,(i+1)+' · '+html(rd.course)]),r)+'</select></label>':'')+'<button class="btn" onclick="window.agcHomeScore(r,true)">Matchplay-Paarungen / manuelle Eingabe</button></div>'+imp;
 full=full.replace(match[0],'').replace('<div class="panel"><h2>','<div class="panel" id="agcManualScore"><h2>').replace('Scorekarte erfassen','Manuelle Score-Eingabe').replace('Änderungen werden sofort mit Supabase abgeglichen.','Änderungen werden direkt mit Supabase abgeglichen.');
 if(!golfIsAdmin())full=full.replace(/<details class="more-actions"><summary>⛳ Spielvorgabe[\s\S]*?<\/details>/,'');
 return imp+full;
}
a17Go=function(t){if(saving||commitScheduled||cloudWriteBusy||switching)return alert('Bitte Speicherung abwarten.');if(t==='🧠 OCR-Training')return alert('Papier-OCR-Training ist in dieser Version nicht enthalten.');if(testMode&&t==='Scorekarte'&&tab!=='Scorekarte'&&!golfIsAdmin()){player=a17Own()||1;tab='Scorekarte';render();window.scrollTo?.(0,0)}else originalGo(t);if(t==='PIN-Liste'&&golfIsAdmin())window.securePins()}

render=function(){originalRender();if(!golfSession)return;const v=el('view');if(tab==='Administration'){v.querySelector('details')?.remove();v.innerHTML+=`<div class="panel" style="border:2px solid ${testMode?'#c2410c':'#16803c'}"><h2>Testmodus</h2><p>${testMode?'Aktiv für alle Spieler. Alle Eingaben bleiben im Testbereich.':'Aus – reguläre Turnierdaten werden angezeigt.'}</p><button class="btn ${testMode?'danger':'primary'}" ${switching?'disabled':''} onclick="secureTestMode(${!testMode})">${switching?'Wird umgeschaltet …':testMode?'Testmodus beenden':'Testmodus aktivieren'}</button><p class="note">${testMode?'Beim Beenden werden alle Testdaten verworfen.':'Ein frischer Testbereich mit vorbereiteten Teams und leeren Scores wird erstellt.'}</p></div>`+testCockpitView();const b=[...v.querySelectorAll('button')].find(x=>x.textContent==='Admin verlassen');if(b)b.textContent='Abmelden'}if(tab==='Sicherheit')v.innerHTML='<div class="panel"><h2>Sicherheit</h2><p>Serverseitige Zugriffskontrolle, PIN und private Einladung, gerätegebundene 30-Tage-Sitzung für Spieler, 8 Stunden für Admin, verschlüsselte Datenbank, Versuchslimit und Änderungsprotokoll.</p><p>Die App ist für HTTPS vorbereitet. Keine Produktionsdaten vor Freigabe des Live-Tests.</p></div>';if(tab==='❓ Hilfe')v.innerHTML='<div class="panel"><h2>Hilfe · Version 1.7.1</h2><p>Einladung öffnen, PIN eingeben, Handicap bestätigen. Scores am Spieltag erfassen. Bei Fragen Admin kontaktieren.</p></div>';if(testMode){const banner=document.createElement('div');banner.className='agc-test-banner';banner.innerHTML='<strong>TESTMODUS · Nur Übungsdaten</strong>Alle 6 Spieltage sind zum Testen offen. Keine offiziellen Ergebnisse.';v.prepend(banner)}
const status=document.createElement('p');status.id='agcServerNotice';status.className='muted';status.textContent=saving?'Speicherung läuft …':'Supabase · keine lokale Spielerdatenbank';if(location.protocol==='file:')status.textContent='Bitte über den gestarteten Server öffnen, nicht als einzelne HTML-Datei.';v.append(status)}
// Existing legacy functions can still format and calculate scores, but their cloud credentials are disabled.
golfAccessRequest=async()=>{throw Error('Nur serverseitige Anmeldung.')}
logoutLocal(false);
loadCloud();
setInterval(async()=>{
 if(!golfSession||saving||checking||commitScheduled||cloudWriteBusy||switching)return;
 checking=true;const e=epoch;
 try{
  const s=await api('state');if(e!==epoch||saving||switching||cloudWriteBusy||commitScheduled)return;
  const changedMode=(s.mode||'live')!==mode;
  if(s.version>version&&(changedMode||(!scorePhotoFile&&!document.activeElement?.matches('input,textarea,select')&&el('a17Report').hidden))){apply(s);render()}
 }catch(x){if(e===epoch){if(x.status===401)logoutLocal();else notice('Verbindung unterbrochen.')}}finally{checking=false}
},15000);
})();
