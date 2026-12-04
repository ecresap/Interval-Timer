'use strict';
// Request a nonexclusive audio session before creating any audio sources.
function mixMusic(){try{if(navigator.audioSession&&navigator.audioSession.type!=='ambient')navigator.audioSession.type='ambient'}catch{}}
mixMusic();
const $=id=>document.getElementById(id), read=(k,d)=>{try{return JSON.parse(localStorage.getItem(k))??d}catch{return d}}, put=(k,v)=>{try{localStorage.setItem(k,JSON.stringify(v));return true}catch{return false}}, num=(v,min=0,max=86400)=>Math.max(min,Math.min(max,Math.floor(Number(v)||0))), fmt=s=>{s=Math.max(0,Math.ceil(s));return String(Math.floor(s/60)).padStart(2,'0')+':'+String(s%60).padStart(2,'0')}, colors={work:'#8af0b5',rest:'#83baff',prep:'#f6d36d',cool:'#c4a7ff',manual:'#ffb984'}, types={work:'Work',rest:'Rest',prep:'Preparation',cool:'Cooldown',manual:'Manual / count up'};
let mode='quick', blocks=[{repeat:1,steps:[{name:'Work',seconds:30,type:'work'},{name:'Rest',seconds:15,type:'rest'}]}], routines=read('it-routines',[]), history=read('it-history',[]), settings=read('it-settings',{beeps:true,dings:true,voice:false,vibrate:false,awake:true,volume:70}), run=null, audio=null, wake=null, muted=false, lastBeep=null, timer=null;
const clone=x=>JSON.parse(JSON.stringify(x));
function node(tag,txt,cls){let n=document.createElement(tag);if(txt!==undefined)n.textContent=txt;if(cls)n.className=cls;return n}
function btn(txt,fn){let b=node('button',txt);b.type='button';b.onclick=fn;return b}
function tab(t){for(let id of ['timer','routines','settings','active'])$(id).hidden=id!==t;$('nav').hidden=t==='active';$('subtitle').hidden=t==='active';document.querySelectorAll('[data-tab]').forEach(b=>b.setAttribute('aria-current',b.dataset.tab===t));if(t==='routines')renderSaved();if(t==='settings')refreshVoices()}
document.querySelectorAll('[data-tab]').forEach(b=>b.onclick=()=>tab(b.dataset.tab));
function setMode(m){mode=m;$('quick').hidden=m!=='quick';$('advanced').hidden=m!=='advanced';$('quickMode').classList.toggle('primary',m==='quick');$('advancedMode').classList.toggle('primary',m==='advanced');renderBlocks();estimate()}
$('quickMode').onclick=()=>setMode('quick');$('advancedMode').onclick=()=>setMode('advanced');
function swap(a,i,j){if(j>=0&&j<a.length){[a[i],a[j]]=[a[j],a[i]];renderBlocks();estimate()}}
function field(label,value,type,change){let l=node('label',label),i=node(type==='select'?'select':'input');if(type==='select'){for(let [v,t] of Object.entries(types)){let o=node('option',t);o.value=v;i.append(o)}}else{i.type=type;if(type==='number'){i.min=1;i.max=86400}else{i.maxLength=100}}i.value=value;i.oninput=()=>{change(i.value);estimate()};l.append(i);return l}
function renderBlocks(){let root=$('blocks');root.replaceChildren();blocks.forEach((b,bi)=>{let p=node('div',undefined,'block'),head=node('div',undefined,'row');head.append(node('strong',b.steps.length===1?'Interval '+(bi+1):'Block '+(bi+1)),btn('↑',()=>swap(blocks,bi,bi-1)),btn('↓',()=>swap(blocks,bi,bi+1)),btn('Copy',()=>{blocks.splice(bi+1,0,clone(b));renderBlocks();estimate()}),btn('Delete',()=>{blocks.splice(bi,1);renderBlocks();estimate()}));p.append(head,field('Repeat block',b.repeat,'number',v=>b.repeat=num(v,1,999)));b.steps.forEach((s,si)=>{let r=node('div',undefined,'interval');r.append(field('Name',s.name,'text',v=>s.name=v),field('Seconds',s.seconds,'number',v=>s.seconds=num(v,1)),field('Type',s.type,'select',v=>{s.type=v;renderBlocks()}));let a=node('div',undefined,'actions');a.append(btn('↑',()=>swap(b.steps,si,si-1)),btn('↓',()=>swap(b.steps,si,si+1)),btn('Copy',()=>{b.steps.splice(si+1,0,clone(s));renderBlocks();estimate()}),btn('Delete',()=>{b.steps.splice(si,1);renderBlocks();estimate()}));r.append(a);p.append(r)});p.append(btn('+ Interval',()=>{b.steps.push({name:'Work',seconds:30,type:'work'});renderBlocks();estimate()}));root.append(p)})}
$('addSingle').onclick=()=>{blocks.push({repeat:1,steps:[{name:'Work',seconds:30,type:'work'}]});renderBlocks();estimate()};$('addBlock').onclick=()=>{blocks.push({repeat:3,steps:[{name:'Work',seconds:30,type:'work'},{name:'Rest',seconds:15,type:'rest'}]});renderBlocks();estimate()};
function config(){return {name:$('name').value.trim()||'Workout',mode,preset:$('preset').value,work:num($('work').value,1),rest:num($('rest').value),prep:num($('prep').value),cool:num($('cool').value),lastRest:$('lastRest').checked,limit:$('limit').value,amount:num($('amount').value,1,9999),blocks:clone(blocks)}}
function plan(c){let seq=[],pre=[{name:'Get ready',seconds:5,type:'prep',countIn:true}],post=[];const step=(name,seconds,type)=>({name,seconds,type});if(c.mode==='quick'){if(c.prep)pre.push(step('Preparation',c.prep,'prep'));if(c.cool)post.push(step('Cooldown',c.cool,'cool'));seq.push(step(c.preset==='lifting'?'Complete your set':c.preset==='emom'?'EMOM':c.preset==='countdown'?'Countdown':'Work',c.work,c.preset==='lifting'?'manual':'work'));if(!['countdown','emom'].includes(c.preset)&&c.rest)seq.push(step('Rest',c.rest,'rest'))}else{for(let b of c.blocks){if(seq.length+b.repeat*b.steps.length>10000)throw Error('Sequence exceeds 10,000 intervals. Reduce block repeats.');for(let i=0;i<b.repeat;i++)seq.push(...b.steps.map(s=>({...s,name:s.name||types[s.type]})))}}if(!seq.length)throw Error('Add at least one interval.');return {seq,pre,post}}
function estimate(){let c=config();$('amountLabel').hidden=c.limit==='infinite';$('amountLabel').firstChild.textContent=c.limit==='time'?'Total minutes':'Rounds';try{let p=plan(c),s=p.seq.reduce((a,b)=>a+b.seconds,0),manual=p.seq.some(x=>x.type==='manual'),n=c.mode==='quick'&&c.preset==='countdown'?1:c.amount;let total=s*n+p.pre.concat(p.post).reduce((a,b)=>a+b.seconds,0);if(c.mode==='quick'&&!c.lastRest&&p.seq.at(-1).type==='rest')total-=c.rest;$('estimate').textContent=c.limit==='infinite'?'Continuous · '+fmt(s)+' per sequence + 00:05 count-in':c.limit==='time'?'Time limit · '+fmt(c.amount*60)+' + 00:05 count-in':manual?'Manual sets · duration varies':'Estimated duration · '+fmt(total)}catch(e){$('estimate').textContent=e.message}}
$('preset').onchange=()=>{let p=$('preset').value;if(p==='tabata'){$('work').value=20;$('rest').value=10;$('amount').value=8}if(p==='emom'){$('work').value=60;$('rest').value=0}if(p==='countdown'){$('amount').value=1;$('limit').value='rounds';$('rest').value=0}if(p==='lifting'){$('rest').value=90}estimate()};
for(let id of ['name','work','rest','prep','cool','lastRest','limit','amount'])$(id).addEventListener('input',estimate);
function load(c){for(let id of ['name','preset','work','rest','prep','cool','limit','amount'])$(id).value=c[id];$('lastRest').checked=c.lastRest;blocks=clone(c.blocks);setMode(c.mode);tab('timer')}
$('save').onclick=()=>{try{let c=config();plan(c);routines.push(c);if(!put('it-routines',routines)){routines.pop();throw Error('Could not save on this device.')}$('message').textContent='Routine saved.'}catch(e){$('message').textContent=e.message}};
function renderSaved(){let root=$('saved');root.replaceChildren();if(!routines.length)root.append(node('p','No saved routines yet.'));routines.forEach((c,i)=>{let r=node('div',undefined,'routine');r.append(node('strong',c.name),btn('Start',()=>start(c)),btn('Edit',()=>load(c)),btn('Delete',()=>{if(confirm('Delete this routine?')){routines.splice(i,1);put('it-routines',routines);renderSaved()}}));root.append(r)});let h=$('history');h.replaceChildren();if(!history.length)h.append(node('p','No completed workouts yet.'));history.slice(0,30).forEach(x=>{let p=node('p',x.name+' · '+fmt(x.elapsed)+' · '+x.status+' · '+new Date(x.date).toLocaleDateString());h.append(p)})}
$('clearHistory').onclick=()=>{if(confirm('Clear workout history?')){history=[];put('it-history',history);renderSaved()}};
$('export').onclick=()=>{let a=node('a');a.href=URL.createObjectURL(new Blob([JSON.stringify({version:1,routines,history,settings},null,2)],{type:'application/json'}));a.download='interval-timer-backup.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)};
$('import').onclick=()=>$('file').click();$('file').onchange=async()=>{try{let f=$('file').files[0];if(!f)return;let d=JSON.parse(await f.text());if(d.version!==1||!Array.isArray(d.routines))throw Error('Invalid backup');for(let c of d.routines){if(typeof c.name!=='string'||!['quick','advanced'].includes(c.mode)||!['rounds','time','infinite'].includes(c.limit)||!Array.isArray(c.blocks)||!Number.isInteger(c.amount)||c.amount<1||c.amount>9999||!c.blocks.every(b=>Number.isInteger(b.repeat)&&b.repeat>=1&&b.repeat<=999&&Array.isArray(b.steps)&&b.steps.every(s=>typeof s.name==='string'&&Number.isInteger(s.seconds)&&s.seconds>0&&s.seconds<=86400&&Object.hasOwn(types,s.type)))||!['work','rest','prep','cool'].every(k=>Number.isInteger(c[k])&&c[k]>=0&&c[k]<=86400)||c.work<1)throw Error('Invalid routine');plan(c)}routines.push(...d.routines);if(!put('it-routines',routines))throw Error('Storage unavailable');renderSaved();alert('Routines imported.')}catch(e){alert(e.message)}finally{$('file').value=''}};
const voiceDefaults={voiceMode:'mix',mixVoice:'m3',voiceURI:'',voiceRate:1.08,voicePitch:1,voiceVolume:70};
const storedSettings=settings||{};
settings={beeps:true,dings:true,voice:false,vibrate:false,awake:true,volume:70,...voiceDefaults,voiceVolume:storedSettings.volume??70,...storedSettings};
const clamp=(value,min,max,fallback)=>Number.isFinite(Number(value))?Math.max(min,Math.min(max,Number(value))):fallback;
settings.voiceRate=clamp(settings.voiceRate,.75,1.5,1.08);
settings.voicePitch=clamp(settings.voicePitch,.5,1.5,1);
settings.voiceVolume=clamp(settings.voiceVolume,0,100,70);
settings.voiceURI=typeof settings.voiceURI==='string'?settings.voiceURI:'';
let voices=[],voiceSource=null,voiceToken=0,mixEngine=null,mixLoading=null,mixError=false;let mixNotice='';
const mixVariants=[['m3','Coach · lower'],['f3','Coach · higher'],['m1','Clear · lower'],['f1','Clear · higher']];
const engineBase='https://cdn.jsdelivr.net/gh/btopro/mespeak@078d6597254776c151c67f73434c91be034a9fdc/';
const engineCache='interval-voice-engine-1';
async function engineAsset(path){const url=engineBase+path;let cache=null;try{cache=await caches.open(engineCache);const hit=await cache.match(url);if(hit)return hit}catch{}const r=await fetch(url,{mode:'cors'});if(!r.ok)throw Error('Voice download failed');try{if(cache)await cache.put(url,r.clone())}catch{}return r}
function loadMixEngine(){
 if(mixEngine)return Promise.resolve(mixEngine);
 if(mixLoading)return mixLoading;
 mixError=false;
 mixLoading=(async()=>{
  const [code,config,voice]=await Promise.all([engineAsset('mespeak.js').then(r=>r.text()),engineAsset('mespeak_config.json').then(r=>r.text()),engineAsset('voices/en/en-us.json').then(r=>r.text())]);
  if(!window.meSpeak){
   const url=URL.createObjectURL(new Blob([code],{type:'text/javascript'}));
   try{await new Promise((resolve,reject)=>{const s=document.createElement('script');s.src=url;s.onload=()=>{s.remove();resolve()};s.onerror=()=>{s.remove();reject(Error('Voice engine failed to load'))};document.head.append(s)})}finally{URL.revokeObjectURL(url)}
  }
  const engine=window.meSpeak;if(!engine)throw Error('Voice engine unavailable');
  const configURL=URL.createObjectURL(new Blob([config],{type:'application/json'})),voiceURL=URL.createObjectURL(new Blob([voice],{type:'application/json'}));
  try{
   // meSpeak 1.9.6 takes URL strings and loads asynchronously via XHR.
   engine.loadConfig(configURL);
   await new Promise((resolve,reject)=>{
    let done=false;const timeout=setTimeout(()=>{done=true;reject(Error('Voice file load timed out'))},15000);
    engine.loadVoice(voiceURL,(ok,message)=>{if(done)return;done=true;clearTimeout(timeout);ok?resolve():reject(Error('Voice file: '+message))});
   });
   const deadline=Date.now()+15000;
   while(!engine.isConfigLoaded()){if(Date.now()>deadline)throw Error('Voice configuration load timed out');await new Promise(resolve=>setTimeout(resolve,50))}
   if(!engine.isVoiceLoaded('en/en-us'))throw Error('English voice not loaded');
   const sample=engine.speak('Ready',{rawdata:'array',variant:'m3'});
   if(!sample||sample.length<44||sample[0]!==82||sample[1]!==73||sample[2]!==70||sample[3]!==70)throw Error('Voice engine did not generate WAV audio');
   mixEngine=engine;mixNotice='';return engine;
  }finally{URL.revokeObjectURL(configURL);URL.revokeObjectURL(voiceURL)}
 })().catch(e=>{mixError=true;mixNotice='Voice unavailable — timer continues';console.warn('Music-compatible voice:',e.message);return null}).finally(()=>{mixLoading=null;refreshVoices()});
 refreshVoices();return mixLoading;
}
function stopVoice(){voiceToken++;if(voiceSource){try{voiceSource.stop()}catch{}voiceSource=null}if(settings.voiceMode==='system'){try{if(window.speechSynthesis?.speaking||window.speechSynthesis?.pending)window.speechSynthesis.cancel()}catch{}}}
settings.voiceMode=settings.voiceMode==='system'?'system':'mix';if(!mixVariants.some(v=>v[0]===settings.mixVoice))settings.mixVoice='m3';
function displayVoiceValues(){
 $('soundVolumeValue').textContent=settings.volume+'%';
 $('voiceRateValue').textContent=Number(settings.voiceRate).toFixed(2)+'×';
 $('voicePitchValue').textContent=Number(settings.voicePitch).toFixed(2);
 $('voiceVolumeValue').textContent=settings.voiceVolume+'%';
}
function refreshVoices(){
 const list=$('voiceURI');if(!list)return;
 if(settings.voiceMode==='mix'){
  list.replaceChildren(...mixVariants.map(([id,name])=>new Option(name,id)));list.value=settings.mixVoice;
  $('voiceAvailability').textContent=mixEngine?'Music-compatible voice ready.':mixError?'Voice download unavailable. Tap Preview voice to retry; system speech will not be used automatically.':'Preparing music-compatible voices…';
  $('previewVoice').disabled=!!mixLoading;
  return;
 }
 voices=window.speechSynthesis?Array.from(speechSynthesis.getVoices()):[];
 voices.sort((a,b)=>Number(!/^en(?:-|$)/i.test(a.lang))-Number(!/^en(?:-|$)/i.test(b.lang))||a.lang.localeCompare(b.lang)||a.name.localeCompare(b.name));
 list.replaceChildren(new Option('System default',''));
 for(const v of voices)list.add(new Option(v.name+' · '+v.lang,v.voiceURI));
 if(settings.voiceURI&&!voices.some(v=>v.voiceURI===settings.voiceURI))list.add(new Option('Saved voice (unavailable)',settings.voiceURI));
 list.value=settings.voiceURI;
 $('voiceAvailability').textContent='Device voice mode may pause your music.';
 $('previewVoice').disabled=!window.speechSynthesis;
}
for(let k of Object.keys(settings)){if(!$(k)||k==='voiceURI')continue;let i=$(k);if(i.type==='checkbox')i.checked=!!settings[k];else i.value=settings[k];i.oninput=()=>{if(k==='voiceMode'){stopVoice();settings.voiceMode=i.value;refreshVoices();if(settings.voiceMode==='mix')loadMixEngine()}else settings[k]=i.type==='checkbox'?i.checked:Number(i.value);put('it-settings',settings);displayVoiceValues()}}
$('voiceURI').onchange=()=>{settings[settings.voiceMode==='mix'?'mixVoice':'voiceURI']=$('voiceURI').value;put('it-settings',settings)};

displayVoiceValues();refreshVoices();if(settings.voiceMode==='mix')loadMixEngine();
if(window.speechSynthesis){speechSynthesis.addEventListener('voiceschanged',refreshVoices)}
$('previewVoice').onclick=async()=>{unlock();$('voicePreviewStatus').textContent='Preparing voice preview…';if(settings.voiceMode==='mix'&&!await loadMixEngine()){$('voicePreviewStatus').textContent='Voice download unavailable. Try again with internet access.';return}$('voicePreviewStatus').textContent='Playing voice preview…';speak('Get ready! Start! Round one. Push-ups.',true)};
$('resetVoice').onclick=()=>{stopVoice();Object.assign(settings,voiceDefaults);for(const k of Object.keys(voiceDefaults))if($(k)&&k!=='voiceURI')$(k).value=settings[k];put('it-settings',settings);displayVoiceValues();refreshVoices();loadMixEngine();$('voicePreviewStatus').textContent='Voice settings reset.'};
let audioReady=false;
function unlock(){mixMusic();try{audio ||= new (window.AudioContext||window.webkitAudioContext)();if(audio.state!=='running'){audio.resume().then(()=>{audioReady=audio.state==='running';$('audioStatus').textContent=audioReady?'Audio ready.':'Audio unavailable — tap Test sounds.';}).catch(()=>{audioReady=false})}else audioReady=true;const b=audio.createBuffer(1,1,audio.sampleRate),src=audio.createBufferSource();src.buffer=b;src.connect(audio.destination);src.start();return true}catch{audioReady=false;return false}}
function tone(freq,dur,delay=0){if(!audio||muted||!settings.volume)return;mixMusic();if(audio.state!=='running')audio.resume().catch(()=>{});try{let t=audio.currentTime+delay,o=audio.createOscillator(),g=audio.createGain();o.type=freq===620?'triangle':'sine';o.frequency.value=freq;g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(Math.max(.0002,settings.volume/100*.65),t+.015);g.gain.exponentialRampToValueAtTime(.0001,t+dur);o.connect(g);g.connect(audio.destination);o.start(t);o.stop(t+dur+.02)}catch{}}
function speak(text,preview=false){
 if((muted&&!preview)||!text||!settings.voiceVolume)return;
 if(settings.voiceMode==='mix'){playMixVoice(text,preview);return}
 systemSpeak(text,preview)
}
async function playMixVoice(text,preview){
 stopVoice();const token=voiceToken;mixMusic();
 try{
  if(!mixEngine||!audio){mixNotice=mixLoading?'Voice loading — timer continues':'Voice unavailable — timer continues';if(preview)$('voicePreviewStatus').textContent=mixNotice;return}
  if(audio.state!=='running')await audio.resume();
  if(token!==voiceToken)return;
  // Convert text to WAV without invoking system speech or the library playback API.
  const bytes=mixEngine.speak(text,{rawdata:'array',variant:settings.mixVoice,speed:Math.round(175*settings.voiceRate),pitch:Math.round(Math.min(99,50*settings.voicePitch)),amplitude:100});
  if(!bytes||bytes.length<44)throw Error('Empty voice audio');
  const wav=Uint8Array.from(bytes).buffer;
  const buffer=await audio.decodeAudioData(wav);
  if(token!==voiceToken||(!preview&&(!run||muted||run.paused)))return;
  mixMusic();const src=audio.createBufferSource(),gain=audio.createGain();src.buffer=buffer;gain.gain.value=settings.voiceVolume/100;src.connect(gain);gain.connect(audio.destination);voiceSource=src;
  src.onended=()=>{if(voiceSource===src)voiceSource=null;try{src.disconnect();gain.disconnect()}catch{}if(preview&&token===voiceToken)$('voicePreviewStatus').textContent='Preview complete.'};src.start();mixNotice='';
 }catch(e){mixNotice='Voice unavailable — beeps still enabled';if(preview)$('voicePreviewStatus').textContent=mixNotice}
}
function systemSpeak(text,preview=false){if((muted&&!preview)||!window.speechSynthesis||!text||!settings.voiceVolume)return;mixMusic();try{if(speechSynthesis.speaking||speechSynthesis.pending)speechSynthesis.cancel();const u=new SpeechSynthesisUtterance(text);const selected=speechSynthesis.getVoices().find(v=>v.voiceURI===settings.voiceURI);if(selected){u.voice=selected;u.lang=selected.lang}else u.lang='en-US';u.rate=settings.voiceRate;u.pitch=settings.voicePitch;u.volume=settings.voiceVolume/100;u.onstart=mixMusic;u.onend=()=>{mixMusic();if(preview)$('voicePreviewStatus').textContent='Preview complete.'};u.onerror=e=>{mixMusic();if(preview)$('voicePreviewStatus').textContent=e.error==='interrupted'||e.error==='canceled'?'Preview stopped.':'Voice preview unavailable. Check device audio or choose another voice.'};speechSynthesis.speak(u);mixMusic()}catch{if(preview)$('voicePreviewStatus').textContent='Voice preview unavailable.'}}
function cue(s,complete=false,previous=null){if(muted)return;if(s?.countIn){if(settings.voice)speak('Get ready!');return;}if(settings.dings){tone(880,.22);tone(1320,.38,.1);if(complete)tone(1760,.45,.3)}if(settings.vibrate&&navigator.vibrate)navigator.vibrate(120);if(!s)return;const newRound=s.round>0&&!s.post&&(!previous||previous.round!==s.round||previous.post);const first=newRound&&s.round===1&&(!previous||previous.round===0);let words=[];if(first)words.push('Start!');if(settings.voice){if(newRound)words.push('Round '+s.round);if(run?.c.mode==='advanced'||!newRound)words.push(s.name)}if(words.length)speak(words.join(' '));}
$('testSound').onclick=()=>{unlock();tone(600,.12);tone(600,.12,.35);tone(600,.12,.7);tone(880,.22,1.05);tone(1320,.35,1.15)};
async function keepAwake(){if(settings.awake&&run&&!run.paused&&navigator.wakeLock&&!wake){try{let w=await navigator.wakeLock.request('screen');if(!run||run.paused){await w.release();return}wake=w;w.addEventListener('release',()=>{if(wake===w)wake=null})}catch{}}}
function release(){if(wake){wake.release().catch(()=>{});wake=null}}
function rounds(c){return c.mode==='quick'&&c.preset==='countdown'?1:c.amount}
function at(i){if(!run||i<0)return null;let {c,p}=run;if(i<p.pre.length)return {...p.pre[i],round:0};let j=i-p.pre.length,n=p.seq.length,limit=c.limit==='rounds'?rounds(c)*n:Infinity;if(j<limit){let s=p.seq[j%n];if(c.limit==='rounds'&&j===limit-1&&c.mode==='quick'&&!c.lastRest&&s.type==='rest')return p.post[0]?{...p.post[0],round:rounds(c),post:true}:null;return {...s,round:Math.floor(j/n)+1}}let postIndex=j-limit;if(c.mode==='quick'&&!c.lastRest&&p.seq.at(-1).type==='rest')postIndex++;return p.post[postIndex]?{...p.post[postIndex],round:rounds(c),post:true}:null}
function elapsed(now=Date.now()){return run?Math.max(0,(run.paused?run.pauseAt:now)-run.started-run.pauseTotal)/1000:0}
function persist(){if(run)put('it-active',run);else try{localStorage.removeItem('it-active')}catch{}}
function start(c){try{$('message').textContent='';mixNotice='';if(settings.voiceMode==='mix'&&!mixEngine){mixNotice='Voice loading — timer and beeps remain available';loadMixEngine();}let p=plan(c);unlock();muted=false;run={c,p,index:0,started:Date.now(),pauseTotal:0,paused:false,pauseAt:0,phaseStart:Date.now(),duration:0};let s=at(0);run.duration=s.seconds;lastBeep=null;tab('active');cue(s);persist();keepAwake();tick();clearInterval(timer);timer=setInterval(tick,100)}catch(e){$('message').textContent=e.message}}
$('start').onclick=()=>start(config());
function advance(delta=1,when=Date.now(),sound=true){if(!run)return;let previous=at(run.index),i=Math.max(0,run.index+delta),s=at(i);if(!s){finish('Completed',sound);return}run.index=i;run.phaseStart=when;run.duration=s.seconds;lastBeep=null;if(sound)cue(s,false,previous);persist()}
function finish(status,sound=true){if(!run)return;stopVoice();mixMusic();let seconds=Math.floor(elapsed());history.unshift({name:run.c.name,elapsed:seconds,date:Date.now(),status});history=history.slice(0,200);put('it-history',history);run=null;persist();release();clearInterval(timer);if(sound&&status==='Completed')cue(null,true);tab('timer');$('message').textContent=status+' · '+fmt(seconds)}
function tick(){if(!run)return;let now=run.paused?run.pauseAt:Date.now(),s=at(run.index);if(!s){finish('Completed');return}if(run.c.limit==='time'&&elapsed(now)>=run.c.amount*60+(run.p.pre.some(x=>x.countIn)?5:0)){finish('Completed');return}let rem=run.duration-(now-run.phaseStart)/1000, transitions=0;while(!run.paused&&s.type!=='manual'&&rem<=0&&transitions++<10000){let boundary=run.phaseStart+run.duration*1000;advance(1,boundary,now-boundary<1000);if(!run)return;s=at(run.index);rem=run.duration-(now-run.phaseStart)/1000}if(transitions>=10000){run.paused=true;run.pauseAt=now;persist()}let sec=Math.ceil(rem);if(!run.paused&&s.type!=='manual'&&sec>=1&&sec<=(s.countIn?5:3)&&sec!==lastBeep){lastBeep=sec;if(settings.beeps)tone(620,.22)}$('hero').style.setProperty('--accent',colors[s.type]);$('phase').textContent=s.name;$('digits').textContent=fmt(s.type==='manual'?(now-run.phaseStart)/1000:rem);$('phaseNote').textContent=s.countIn?'Get into position':s.type==='manual'?'Count up · press Next when finished':'of '+fmt(run.duration);$('progress').style.width=(s.type==='manual'?0:Math.max(0,Math.min(100,rem/run.duration*100)))+'%';$('round').textContent=s.post?'COOLDOWN':s.round===0?'GET READY':'ROUND '+s.round+(run.c.limit==='rounds'?' OF '+rounds(run.c):'');let n=at(run.index+1),t=at(run.index+2);$('next').textContent=n?n.name+' · '+(n.type==='manual'?'Manual':fmt(n.seconds)):'Finish';$('then').textContent=t?'Then: '+t.name+' · '+(t.type==='manual'?'Manual':fmt(t.seconds)):'';$('elapsed').textContent=fmt(elapsed(now));let remaining='∞';if(run.c.limit==='time')remaining=fmt(run.c.amount*60+(run.p.pre.some(x=>x.countIn)?5:0)-elapsed(now));if(run.c.limit==='rounds'){let count=Math.max(0,rounds(run.c)-Math.max(0,s.round));remaining='—';if(!run.p.seq.some(x=>x.type==='manual')){let total=Math.max(0,rem),end=run.p.pre.length+rounds(run.c)*run.p.seq.length+run.p.post.length;for(let i=run.index+1;i<end&&i<=run.index+10000;i++){let x=at(i);if(x)total+=x.seconds}if(end-run.index<=10001)remaining=fmt(total)}}$('remaining').textContent=remaining;$('roundsLeftRow').hidden=run.c.limit!=='rounds';$('roundsLeft').textContent=String(Math.max(0,rounds(run.c)-Math.max(0,s.round)));$('pause').textContent=run.paused?'Resume':'Pause';$('runStatus').textContent=run.paused?'PAUSED':muted?'SOUND OFF':(settings.beeps||settings.dings)&&(!audio||audio.state!=='running')?'Audio blocked — tap Unmute or Pause/Resume':mixNotice;$('mute').textContent=muted||!audio||audio.state!=='running'?'Unmute':'Mute';$('minus').disabled=$('plus').disabled=s.type==='manual';}
$('pause').onclick=()=>{if(!run)return;unlock();if(run.paused){let d=Date.now()-run.pauseAt;run.pauseTotal+=d;run.phaseStart+=d;run.paused=false;keepAwake()}else{run.paused=true;run.pauseAt=Date.now();stopVoice();release()}persist();tick()};
function jump(d){if(!run)return;unlock();advance(d,run.paused?run.pauseAt:Date.now());tick()}
$('back').onclick=()=>jump(-1);$('skip').onclick=()=>jump(1);function adjust(d){if(!run)return;let now=run.paused?run.pauseAt:Date.now();run.duration=Math.max((now-run.phaseStart)/1000+1,run.duration+d);lastBeep=null;persist();tick()}$('minus').onclick=()=>adjust(-10);$('plus').onclick=()=>adjust(10);$('mute').onclick=()=>{muted=(!audio||audio.state!=='running')?false:!muted;if(muted)stopVoice();unlock();tick()};$('end').onclick=()=>{if(confirm('End this workout?'))finish('Stopped',false)};
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&run){mixMusic();if(audio&&audio.state!=='running')audio.resume().catch(()=>{});tick();keepAwake()}});window.addEventListener('pagehide',persist);
renderBlocks();estimate();let old=read('it-active',null);if(old&&old.c&&old.p){run=old;if(!run.paused){let now=Date.now();run.paused=true;run.pauseAt=now}tab('active');tick();timer=setInterval(tick,100);persist()}
if('serviceWorker'in navigator)navigator.serviceWorker.register('./sw.js',{updateViaCache:'none'}).catch(()=>{});