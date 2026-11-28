/* Plop Catch sound design. Every effect is built by the phone as it plays, so there are no audio files and it works offline. */
const Sound=(()=>{
  const KEY='plop.sound';
  let on=true,ac=null,bus=null,hiss=null;
  try{on=localStorage.getItem(KEY)!=='off'}catch(e){}

  /* one pitched note that can slide from f to f2 */
  function tone(c,out,t,{type='sine',f,f2=f,dur,vol,attack=.005,slide=dur}){
    const o=c.createOscillator(),g=c.createGain();o.type=type;
    o.frequency.setValueAtTime(f,t);o.frequency.exponentialRampToValueAtTime(f2,t+slide);
    g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(vol,t+attack);g.gain.exponentialRampToValueAtTime(.0001,t+dur);
    o.connect(g);g.connect(out);o.start(t);o.stop(t+dur+.02);
  }
  /* filtered noise: water, splashes and thuds */
  function noise(c,out,t,{kind='bandpass',f,f2=f,q=1,dur,vol,attack=.005}){
    if(!hiss||hiss.sampleRate!==c.sampleRate){
      hiss=c.createBuffer(1,c.sampleRate*2,c.sampleRate);const d=hiss.getChannelData(0);for(let i=0;i<d.length;i++)d[i]=Math.random()*2-1;
    }
    const s=c.createBufferSource(),fl=c.createBiquadFilter(),g=c.createGain();s.buffer=hiss;fl.type=kind;fl.Q.value=q;
    fl.frequency.setValueAtTime(f,t);fl.frequency.exponentialRampToValueAtTime(f2,t+dur);
    g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(vol,t+attack);g.gain.exponentialRampToValueAtTime(.0001,t+dur);
    s.connect(fl);fl.connect(g);g.connect(out);s.start(t);s.stop(t+dur+.02);
  }
  const run=(c,out,t,notes,gap,o)=>notes.forEach((f,i)=>tone(c,out,t+i*gap,{...o,f}));

  const VOICES={
    /* a drop hitting water: a body that falls, a bubble that rises, a little splash. Climbs in pitch with your streak. */
    plop(c,out,t,streak=0){
      const p=(1+Math.min(streak,12)*.025)*(.96+Math.random()*.08);
      tone(c,out,t,{f:330*p,f2:120*p,dur:.09,vol:.5});
      tone(c,out,t+.045,{f:280*p,f2:880*p,dur:.1,vol:.4});
      noise(c,out,t,{f:1800,f2:700,q:1.5,dur:.07,vol:.18});
    },
    gold(c,out,t,streak){VOICES.plop(c,out,t,streak);run(c,out,t+.07,[1319,1661,1976,2637],.055,{type:'triangle',dur:.22,vol:.2})},
    /* rubber suction thwomp */
    ouch(c,out,t){
      tone(c,out,t,{type:'triangle',f:240,f2:55,dur:.32,vol:.6});
      tone(c,out,t+.1,{type:'square',f:150,f2:75,dur:.2,vol:.09});
      noise(c,out,t,{kind:'lowpass',f:900,f2:120,dur:.2,vol:.4});
    },
    miss(c,out,t){noise(c,out,t,{kind:'lowpass',f:1200,f2:300,dur:.14,vol:.4})},
    roll(c,out,t){run(c,out,t+.12,[523,659,784,1047],.07,{type:'square',dur:.12,vol:.09})},
    tick(c,out,t){tone(c,out,t,{type:'triangle',f:1100,dur:.05,vol:.18})},
    go(c,out,t){run(c,out,t,[392,587],.09,{type:'triangle',dur:.14,vol:.28})},
    pause(c,out,t){run(c,out,t,[523,349],.08,{type:'triangle',dur:.12,vol:.2})},
    /* end of the round: a proper flush, then a gurgle */
    flush(c,out,t){
      noise(c,out,t,{f:350,f2:1700,q:.8,dur:.45,vol:.35,attack:.12});
      noise(c,out,t+.25,{f:1500,f2:180,q:1.4,dur:1.1,vol:.45,attack:.1});
      [0,.13,.24,.33].forEach((d,i)=>tone(c,out,t+.95+d,{f:150-i*18,f2:330-i*40,dur:.1,vol:.28}));
    },
    record(c,out,t){VOICES.flush(c,out,t);run(c,out,t+1.45,[523,659,784],.11,{type:'triangle',dur:.18,vol:.28});tone(c,out,t+1.78,{type:'triangle',f:1047,dur:.5,vol:.32})},
  };

  /* iPhones only let sound start from a tap, so this is called by the buttons. */
  function wake(){
    if(!on)return;
    try{
      if(!ac){const A=window.AudioContext||window.webkitAudioContext;if(!A)return;ac=new A()}
      if(ac.state!=='running')ac.resume().catch(()=>{});
    }catch(e){ac=null}
  }
  function play(name,arg){
    if(!on||!ac)return;
    try{
      if(!bus){
        bus=ac.createGain();bus.gain.value=.7;
        const limit=ac.createDynamicsCompressor();bus.connect(limit);limit.connect(ac.destination);
      }
      VOICES[name](ac,bus,ac.currentTime+.01,arg);
    }catch(e){}
  }
  /* cuts off anything still ringing */
  function hush(){if(bus){try{bus.disconnect()}catch(e){}bus=null}}
  function set(v){on=!!v;try{localStorage.setItem(KEY,on?'on':'off')}catch(e){}if(on){wake();play('plop')}else hush()}
  return{wake,play,hush,set,voices:VOICES,isOn:()=>on,context:()=>ac};
})();

/* Plop Catch: a 45-second, one-thumb game. Catch poops, dodge plungers. */
const Game=(()=>{
  const ROUND=45,LIVES=3,R=20;
  const SHAPE='M25 3c8 2 10 8 7 11 6 0 9 6 5 10 7 1 10 6 8 10-1 5-5 7-10 7H13C7 41 3 39 3 34s3-9 8-10c-4-5-1-10 6-10-1-5 3-6 6-7 2-1 3-2 2-4z';
  const id=x=>document.getElementById(x);
  let g=null,frame=0,W=360,H=420,ctx,shape,host;

  function size(){
    const c=id('pit');
    H=Math.max(300,Math.min(480,window.innerHeight-270));c.style.height=H+'px';
    W=c.clientWidth||360;
    const s=window.devicePixelRatio||1;c.width=Math.round(W*s);c.height=Math.round(H*s);
    ctx=c.getContext('2d');ctx.setTransform(c.width/W,0,0,c.height/H,0,0);
  }
  function hud(){
    id('gScore').textContent='Score '+(g?g.score:0);
    id('gLives').textContent='❤️'.repeat(g?g.lives:LIVES)||'—';
    id('gTime').textContent=Math.ceil(g?Math.max(0,ROUND-g.t):ROUND)+'s';
  }
  function overlay(head,msg,button){
    id('gOver').hidden=false;id('gHead').textContent=head;id('gMsg').textContent=msg;id('gStart').textContent=button;id('gStart').disabled=false;
  }
  function idle(){if(ctx)ctx.clearRect(0,0,W,H);overlay('Ready?','Drag to move the toilet. Catch poops (golden ones are worth 5). Dodge the plungers.','Play');hud()}

  function start(){
    Sound.wake();Sound.play('go');
    if(g&&g.paused){g.paused=false;g.last=0;id('gOver').hidden=true;frame=requestAnimationFrame(tick);return}
    size();
    g={t:0,last:0,score:0,lives:LIVES,streak:0,x:W/2,items:[],pops:[],next:.4,paused:false,keys:0};
    id('gOver').hidden=true;id('pit').focus({preventScroll:true});hud();
    cancelAnimationFrame(frame);frame=requestAnimationFrame(tick);
  }
  function stop(){if(!g&&!id('gOver').hidden&&id('gHead').textContent==='Ready?')return;cancelAnimationFrame(frame);g=null;Sound.hush();idle()}
  function pause(){if(!g||g.paused)return;g.paused=true;cancelAnimationFrame(frame);Sound.hush();Sound.play('pause');overlay('Paused','Take your time.','Resume')}
  function end(){
    const score=g.score,why=g.lives?'Time’s up!':'Too many plungers!';
    cancelAnimationFrame(frame);hud();g=null;
    const record=host.finish(score);
    Sound.play(record?'record':'flush');
    overlay(score+(score===1?' point':' points'),record?'New personal best! 🎉':why+' Your best is '+host.best()+'.','Play again');
    const b=id('gStart');b.disabled=true;setTimeout(()=>b.disabled=false,700); /* stops an accidental restart */
  }

  function spawn(){
    const r=Math.random(),bad=Math.min(.3,.16+g.t*.003);
    const kind=r<bad?'plunger':r<bad+.07?'gold':'poop';
    g.items.push({kind,x:R+6+Math.random()*(W-2*R-12),y:-R,v:H*(Math.min(.8,.34+g.t*.008))*(kind==='gold'?1.2:1)});
  }
  function pop(text,x,y){g.pops.push({text,x,y,life:.7})}
  function step(dt){
    const left=Math.ceil(ROUND-g.t);g.t+=dt;
    const now=Math.ceil(ROUND-g.t);if(now<left&&now>0&&now<=5)Sound.play('tick');
    if(g.keys)g.x+=g.keys*W*1.1*dt;
    g.x=Math.max(42,Math.min(W-42,g.x));
    if((g.next-=dt)<=0){spawn();g.next=Math.max(.42,.85-g.t*.01)}
    const rim=H-70;
    g.items=g.items.filter(o=>{
      const before=o.y+R*.7;o.y+=o.v*dt;
      if(before<rim&&o.y+R*.7>=rim&&Math.abs(o.x-g.x)<(o.kind==='plunger'?44:52)){
        if(o.kind==='plunger'){g.lives--;g.streak=0;pop('Ouch!',g.x,rim-30);Sound.play('ouch')}
        else{
          g.streak++;const n=(o.kind==='gold'?5:1)+(g.streak>=10?1:0);g.score+=n;pop('+'+n,g.x,rim-30);
          Sound.play(o.kind==='gold'?'gold':'plop',g.streak);if(g.streak===10)Sound.play('roll');
        }
        return false;
      }
      if(o.y>H+R){if(o.kind!=='plunger'){g.streak=0;Sound.play('miss')}return false}
      return true;
    });
    g.pops=g.pops.filter(p=>{p.y-=40*dt;return (p.life-=dt)>0});
  }

  const ink=()=>document.documentElement.dataset.theme==='dark'?'#f6efe9':'#181513';
  function poop(o){
    shape=shape||new Path2D(SHAPE);
    ctx.save();ctx.translate(o.x,o.y);ctx.scale(R/21,R/21);ctx.translate(-24,-22);
    ctx.fillStyle=o.kind==='gold'?'#f2c230':'#9a6540';ctx.strokeStyle=ink();ctx.lineWidth=2.4;ctx.lineJoin='round';ctx.fill(shape);ctx.stroke(shape);
    ctx.fillStyle=ctx.strokeStyle=o.kind==='gold'?'#181513':'#fff';
    [18,30].forEach(x=>{ctx.beginPath();ctx.arc(x,28,2.2,0,7);ctx.fill()});
    ctx.lineCap='round';ctx.beginPath();ctx.moveTo(19,33);ctx.quadraticCurveTo(24,38,29,33);ctx.stroke();ctx.restore();
  }
  function plunger(o){
    ctx.save();ctx.translate(o.x,o.y);ctx.lineWidth=2;ctx.strokeStyle=ink();
    ctx.fillStyle='#d9a566';ctx.fillRect(-4,-26,8,30);ctx.strokeRect(-4,-26,8,30);
    ctx.fillStyle='#d23b32';ctx.beginPath();ctx.moveTo(-8,3);ctx.lineTo(8,3);ctx.quadraticCurveTo(22,6,22,21);ctx.lineTo(-22,21);ctx.quadraticCurveTo(-22,6,-8,3);ctx.closePath();ctx.fill();ctx.stroke();ctx.restore();
  }
  function toilet(x){
    const y=H-70;ctx.save();ctx.translate(x,y);ctx.lineWidth=3;ctx.strokeStyle='#181513';ctx.fillStyle='#f4f7f9';
    ctx.beginPath();ctx.moveTo(-40,0);ctx.bezierCurveTo(-38,28,-22,36,-14,38);ctx.lineTo(-20,58);ctx.lineTo(20,58);ctx.lineTo(14,38);ctx.bezierCurveTo(22,36,38,28,40,0);ctx.closePath();ctx.fill();ctx.stroke();
    ctx.fillStyle='#fff';ctx.beginPath();ctx.ellipse(0,0,44,11,0,0,7);ctx.fill();ctx.stroke();
    ctx.fillStyle='#bfe3f2';ctx.beginPath();ctx.ellipse(0,1,32,6,0,0,7);ctx.fill();ctx.restore();
  }
  function draw(){
    ctx.clearRect(0,0,W,H);toilet(g.x);
    g.items.forEach(o=>o.kind==='plunger'?plunger(o):poop(o));
    ctx.font='700 20px ui-rounded,"SF Pro Rounded",-apple-system,system-ui,sans-serif';ctx.textAlign='center';ctx.fillStyle=ink();
    g.pops.forEach(p=>ctx.fillText(p.text,p.x,p.y));
    if(g.streak>=10)ctx.fillText('On a roll! +1 bonus',W/2,28);
  }
  function tick(now){
    if(!g||g.paused)return;
    const dt=g.last?Math.min(.05,(now-g.last)/1000):0;g.last=now;
    step(dt);draw();hud();
    if(g.lives<=0||g.t>=ROUND)return end();
    frame=requestAnimationFrame(tick);
  }

  function board(box,rows,note){
    const el=(t,c,x)=>{const e=document.createElement(t);if(c)e.className=c;if(x!==undefined)e.textContent=x;return e};
    rows.sort((a,b)=>b.n-a.n);
    const list=el('ol');
    rows.forEach(r=>{
      const rank=rows.findIndex(x=>x.n===r.n),li=el('li',r.n&&!rank?'lead':'');
      li.append(el('span','',r.n&&rank<3?['🥇','🥈','🥉'][rank]:rank+1),el('b','',r.who+(r.me?' (you)':'')),el('span','',r.n?r.n+' pts':'No score yet'));list.append(li);
    });
    box.replaceChildren(el('h2','','Best scores'),list);
    if(note)box.append(el('p','note',note));
  }
  function setup(h){
    host=h;const c=id('pit');
    const drag=e=>{if(g&&!g.paused){const r=c.getBoundingClientRect();g.x=(e.clientX-r.left)*W/r.width;e.preventDefault()}};
    c.addEventListener('pointerdown',e=>{try{c.setPointerCapture(e.pointerId)}catch(x){}drag(e)});
    c.addEventListener('pointermove',drag);
    const arrow={ArrowLeft:-1,ArrowRight:1};
    c.addEventListener('keydown',e=>{if(g&&arrow[e.key]){g.keys=arrow[e.key];e.preventDefault()}});
    c.addEventListener('keyup',e=>{if(g&&arrow[e.key])g.keys=0});
    const sound=id('gSound'),label=()=>{sound.textContent=Sound.isOn()?'🔊 Sound on':'🔇 Sound off';sound.setAttribute('aria-pressed',Sound.isOn())};
    sound.onclick=()=>{Sound.set(!Sound.isOn());label()};label();
    id('gStart').onclick=start;idle();
  }
  return{setup,stop,pause,board,state:()=>g};
})();
