// A fixed Group 52 experiment. The editable A/B workspace stays independent.
const TrialBench = (() => {
  const refs = [30, 40, 50, 62];
  const offsets = [-15, 0, 15];
  const cases = new Map();
  const buttons = new Map();
  const key = (ref, offset) => ref + '/' + offset;
  const sign = v => v > 0 ? '+' + v : String(v);
  let worker, started = false, status = '', selected, trialVehicle, index = 0;
  let animation = null, scopeRange = null;

  // Executed in a Blob worker with the same model as the normal replay.
  function batch({data}) {
    for (const [ref, offset] of data.pairs) {
      const config = trialConfig(ref, offset, data.speed, data.delayTicks, data.steeringTuning, data.vehicleModel);
      const run = simulate(config, 'extreme');
      self.postMessage({ref, offset, run});
    }
    self.postMessage({done: true});
  }

  function lossEvents(run) {
    const events = [];
    let previousLost = false;
    run.frames.forEach((f, i) => {
      const lost = f.source === 'none' && f.phase !== 'pivot';
      if (lost && !previousLost) events.push({start: i, end: i});
      if (lost) events.at(-1).end = i;
      previousLost = lost;
    });
    return events;
  }

  function pause() {
    if (animation !== null) cancelAnimationFrame(animation);
    animation = null;
    byId('trialPlay').textContent = '播放';
  }
  function seek(i) {
    if (!selected) return;
    pause();
    index = clamp(i, 0, selected.run.frames.length - 1);
    drawFrame();
  }

  function stopWorker() {
    worker?.terminate();
    worker = null;
  }
  function commands() {
    const busy = Boolean(worker);
    const count = cases.size;
    byId('trialRun').disabled = busy;
    byId('trialCancel').hidden = !busy;
    byId('trialCSV').disabled = !count;
    byId('trialProgress').textContent = [count + ' / 12', status].filter(Boolean).join('  ');
    if (mode !== 'trials') return;
    byId('documentStatus').textContent = 'Group 52 PD';
    if (trialVehicle) {
      byId('trialGeometry').textContent = trialVehicle.vehicleModel === 'currentCad'
        ? SimLocale.display('轮距为 {track} mm。探头阵列的中点在驱动轴前方 {offset} mm，目标离地高度为 {height} mm。')
            .replace('{track}', trialVehicle.axle).replace('{offset}', trialVehicle.arrayLookahead).replace('{height}', trialVehicle.sensorHeight)
        : SimLocale.display('六个探头排成一行，间距 10 mm，离地 8 mm。整排探头位于驱动轴前方 62 mm。');
    }
    byId('benchStatus').textContent = busy ? '正在计算试验' : '就绪';
    byId('menuInspector').disabled = true;
    const command = byId('runCommand');
    command.disabled = busy;
    command.innerHTML = icon('play') + '<span>' + SimLocale.display('运行 12 组') + '</span><kbd>F5</kbd>';
    syncExportCommand();
  }

  function start() {
    pause();
    stopWorker();
    started = true;
    const speed = Number(byId('trialSpeed').value);
    const delayTicks = Number(byId('trialDelay').value);
    const steeringTuning = byId('trialTuning').value;
    const vehicleModel = byId('trialVehicle').value;
    trialVehicle = trialConfig(62, 0, speed, delayTicks, steeringTuning, vehicleModel);
    cases.clear(); selected = null; index = 0; status = '';
    byId('trialCaseLabel').textContent = '';
    byId('trialPlayer').hidden = true;
    byId('trialEmpty').hidden = false;
    byId('simTime').textContent = '0.00';
    for (const button of buttons.values()) {
      button.disabled = true;
      button.textContent = '—';
      button.removeAttribute('data-outcome');
      button.setAttribute('aria-pressed', 'false');
    }
    // Show the draft's centred run first, so the first replay is already informative.
    const pairs = [[62, 0], ...refs.flatMap(ref => offsets.filter(o => ref !== 62 || o !== 0).map(o => [ref, o]))];
    const source = byId('simModel').textContent + '\nself.onmessage = ' + batch.toString();
    const url = URL.createObjectURL(new Blob([source], {type: 'text/javascript'}));
    try {
      const job = new Worker(url);
      worker = job;
      job.onmessage = ({data}) => {
        if (worker !== job) return;
        if (data.done) {
          stopWorker();
          commands();
          return;
        }
        const {ref, offset, run} = data;
        const id = key(ref, offset);
        const entry = {ref, offset, config: trialConfig(ref, offset, speed, delayTicks, steeringTuning, vehicleModel), run, losses: lossEvents(run)};
        cases.set(id, entry);
        const end = run.frames.at(-1), button = buttons.get(id);
        const passed = run.reason === 'stopInside';
        button.dataset.outcome = passed ? 'pass' : 'stop';
        button.replaceChildren();
        const result = document.createElement('strong'), place = document.createElement('span');
        result.textContent = passed ? '完成往返' : runLabels[run.reason];
        place.textContent = passed ? end.t.toFixed(2) + ' s' : stageName(end.zone);
        button.append(result, place);
        button.disabled = false;
        if (!selected) selectCase(id);
        commands();
      };
      job.onerror = () => {
        if (worker !== job) return;
        stopWorker(); status = '计算中断，可重新运行'; commands();
      };
      job.postMessage({speed, delayTicks, steeringTuning, vehicleModel, pairs});
    } catch {
      stopWorker(); status = '计算中断，可重新运行';
    } finally {
      URL.revokeObjectURL(url);
    }
    commands();
  }

  function selectCase(id) {
    const entry = cases.get(id);
    if (!entry) return;
    selected = entry;
    const {run, ref, offset, losses} = entry;
    for (const [other, button] of buttons) button.setAttribute('aria-pressed', String(other === id));
    byId('trialEmpty').hidden = true;
    byId('trialPlayer').hidden = false;
    byId('trialCaseLabel').textContent = 'PD ' + ref + ' mm，起步横偏 ' + sign(offset) + ' mm，车速 ' + entry.config.speed + ' m/s，延迟 ' + entry.config.delayTicks*dt*1000 + ' ms';
    const events = byId('trialEvent');
    events.replaceChildren(new Option('跳转到事件', ''),new Option('起点', '0'));
    events.options[0].disabled = true;
    const end = run.frames.length - 1;
    for (const {start, end: last} of losses) {
      const f = run.frames[start];
      const parking = last === end && ['stopInside', 'stopOutside'].includes(run.reason);
      const label = parking ? '返程停车前失线' : '开始失线';
      events.add(new Option(f.t.toFixed(3) + ' s  ' + stageName(f.zone) + ' / ' + label, String(start)));
    }
    events.add(new Option(run.frames[end].t.toFixed(3) + ' s  ' + runLabels[run.reason], String(end)));
    byId('trialLoss').disabled = !losses.length;
    byId('trialTime').max = String(end);
    entry.wheelMax ??= Math.max(0.5, Math.ceil(run.frames.reduce((m,f) => Math.max(m, Math.abs(f.left), Math.abs(f.right)), 0) / 250) / 4);
    seek(run.reason === 'lost' && losses.length ? losses.at(-1).start : 0);
  }

  function drawMap(entry, f) {
    const {ctx,w,h} = canvasFrame(byId('trialMap'));
    const scale = Math.min(w / 350, h / 300);
    ctx.save(); ctx.translate(w / 2, h / 2); ctx.scale(scale, scale); ctx.translate(-f.x, -f.y);
    const r = entry.run;
    ctx.fillStyle = paint.chrome2;
    ctx.fillRect(f.x-w/scale/2, f.y-h/scale/2, w/scale, h/scale);
    ctx.fillStyle = paint.paper; ctx.beginPath();
    for (const {poly} of r.track.paint) {
      poly.forEach((p,i) => i ? ctx.lineTo(p.x,p.y) : ctx.moveTo(p.x,p.y)); ctx.closePath();
    }
    ctx.fill();
    const gate = r.track.gate;
    for (const side of [-gate.half, gate.half]) line(ctx,[at(gate,0,side),at(gate,gate.length,side)],paint.ink3,1/scale);
    const trail = r.frames.slice(Math.max(0, index - 240), index + 1);
    line(ctx, trail, paint.accent, 1.7/scale);
    vehicle(ctx, entry.config, f, scale, 'A', f.ns, null);
    ctx.restore();
    segment(ctx, 12, h-15, 12+50*scale, h-15, paint.ink2, 2);
    ctx.fillStyle = paint.ink2; ctx.font = type.note; ctx.fillText('50 mm', 12, h-21);
  }

  function drawScope(entry) {
    const {ctx,w,h} = canvasFrame(byId('trialScope'));
    const {frames} = entry.run;
    const end = Math.min(frames.length - 1, Math.max(100, index + 50));
    const start = Math.max(0, end - 100);
    const l = 45, right = w-16, top = 14, row = (h-94)/6;
    const X = i => l + (i-start) / Math.max(1,end-start) * (right-l);
    scopeRange = {start,end,l,right};
    ctx.font = type.note;
    function trace(read, Y, colour, lastSample = end) {
      ctx.beginPath();
      for (let i=start; i<=lastSample; i++) {
        const y = Y(read(frames[i])); if (i===start) ctx.moveTo(X(i),y); else ctx.lineTo(X(i),y);
      }
      ctx.strokeStyle = colour; ctx.lineWidth = 1.35; ctx.stroke();
    }
    // Shade frames with no steering observation, leaving deliberate pivot phases clear.
    ctx.fillStyle = '#f7e9da';
    for (const loss of entry.losses) {
      const lo = Math.max(start, loss.start), hi = Math.min(end, loss.end + 1);
      if (hi>lo) ctx.fillRect(X(lo),top,X(hi)-X(lo),h-top-24);
    }
    for (let ch=0; ch<6; ch++) {
      const baseline = top+(ch+1)*row;
      const Y = v => baseline-2-v*(row-4);
      ctx.fillStyle = paint.ink2; ctx.fillText('S'+(ch+1),10,baseline-row*.3);
      ctx.setLineDash([2,3]); segment(ctx,l,Y(entry.config.threshold),right,Y(entry.config.threshold),paint.ink4); ctx.setLineDash([]);
      trace(f=>f.ns[ch],Y,paint.accent);
    }
    const wheelTop = top+6*row+8, bottom = h-24, mid = (wheelTop+bottom)/2;
    const Y = v => mid - (v/1000)/entry.wheelMax * (bottom-wheelTop)/2;
    ctx.fillStyle=paint.ink2; ctx.fillText('+'+entry.wheelMax,4,wheelTop+4);
    ctx.fillText('0 m/s',4,mid+3); ctx.fillText('−'+entry.wheelMax,4,bottom);
    segment(ctx,l,mid,right,mid,paint.ink4);
    const lastMotion = Math.min(end,frames.length-2);
    trace(f=>f.left,Y,paint.accent,lastMotion);
    ctx.setLineDash([4,2]); trace(f=>f.right,Y,paint.variantB,lastMotion); ctx.setLineDash([]);
    segment(ctx,X(index),top,X(index),bottom,paint.ink,1.2);
    ctx.fillStyle=paint.ink2; ctx.fillText(frames[start].t.toFixed(3)+' s',l,h-6);
    ctx.textAlign='right'; ctx.fillText(frames[end].t.toFixed(3)+' s',right,h-6);
  }

  function drawFrame() {
    if (!selected || mode !== 'trials') return;
    const f = selected.run.frames[index], final = selected.run.frames.length-1;
    drawMap(selected, f); drawScope(selected);
    byId('trialClock').textContent = f.t.toFixed(3)+' / '+selected.run.frames[final].t.toFixed(3)+' s';
    byId('simTime').textContent = f.t.toFixed(3);
    byId('trialTime').value = String(index);
    byId('trialEvent').value = String(index);
    if (byId('trialEvent').selectedIndex < 0) byId('trialEvent').value = '';
    byId('trialPrev').disabled = !index; byId('trialNext').disabled = index === final;
    const items = [
      ['路段', stageName(f.zone)+' ('+({out:'去程',home:'返程',pivot:'原地掉头'})[f.phase]+')'],
      ['中心线里程', f.station.toFixed(1)+' mm'], ['线位',format(f.e)],
      ['连续盲行',f.blind.toFixed(1)+' mm'],['左轮速度',index<final?(f.left/1000).toFixed(3)+' m/s':'—'],
      ['右轮速度',index<final?(f.right/1000).toFixed(3)+' m/s':'—'],
      ['归一化响应',f.ns.map(v=>v.toFixed(2)).join(', ')]
    ];
    const values=byId('trialValues');
    if (!values.children.length) for (const [label] of items) {
      const term=document.createElement('dt'); term.textContent=label; values.append(term,document.createElement('dd'));
    }
    items.forEach(([,v],i)=>{values.children[i*2+1].textContent=v;});
  }
  function play() {
    if (!selected) return;
    if (animation !== null) {pause();return;}
    const last = selected.run.frames.length-1;
    const first = index === last ? 0 : index;
    let firstFrameTime;
    byId('trialPlay').textContent='暂停';
    const tick = now => {
      // The browser can timestamp the first animation frame before the Play click.
      firstFrameTime ??= now;
      index=Math.min(last,first+Math.floor((now-firstFrameTime)/(dt*1000)));
      drawFrame();
      if(index===last)pause();else animation=requestAnimationFrame(tick);
    };
    animation=requestAnimationFrame(tick);
  }

  function exportData(detail) {
    const profile=['vehicle_model','wheel_track_mm','speed_m_s','PD_reference_mm','initial_offset_mm','axle_to_array_mm','pitch_mm','sensor_height_mm','kp_per_mm2','command_delay_ms','steering_tuning','kd_per_mm','curvature_limit_per_mm'];
    const inputs=({config:c})=>[c.vehicleModel,c.axle,c.speed,c.controlRef,c.startOffset,c.arrayLookahead??c.look,c.layout==='row'?c.pitch:null,c.sensorHeight,2/c.controlRef**2,c.delayTicks*dt*1000,c.steeringTuning,steeringTunings[c.steeringTuning].kd,steeringTunings[c.steeringTuning].limit];
    if(detail){
      if(!selected)return;
      const rows=[[...profile,'end_reason','frame','time_s','next_interval_s','section','leg','station_mm','axle_x_mm','axle_y_mm','yaw_rad','steering_source','line_offset_mm','blind_mm','left_m_s','right_m_s',...Array.from({length:6},(_,i)=>'S'+(i+1)+'_normalized')]];
      selected.run.frames.forEach((f,i,frames)=>{
        const applied=i+1<frames.length;
        rows.push([...inputs(selected),selected.run.reason,i,f.t,applied?dt:0,f.zone,f.phase,f.station,f.x,f.y,f.a,
          f.source,f.e,f.blind,applied?f.left/1000:null,applied?f.right/1000:null,...f.ns]);
      });
      saveCSV(rows,'PD-'+selected.config.vehicleModel+'-'+selected.config.steeringTuning+'-'+selected.config.speed+'mps-'+selected.ref+'mm-offset'+selected.offset+'-'+selected.config.delayTicks*dt*1000+'ms-frames');
    }else{
      const rows=[[...profile,'end_reason','end_section','end_leg','end_time_s','end_station_mm','stop_radius_mm','loss_episodes','last_loss_onset_s']];
      for(const ref of refs)for(const offset of offsets){
        const entry=cases.get(key(ref,offset));if(!entry)continue;
        const {run,losses}=entry,final=run.frames.at(-1);
        rows.push([...inputs(entry),run.reason,final.zone,final.phase,final.t,final.station,run.stopDistance,losses.length,run.frames[losses.at(-1)?.start]?.t]);
      }
      saveCSV(rows,'PD-'+byId('trialVehicle').value+'-'+byId('trialTuning').value+'-'+byId('trialSpeed').value+'mps-'+Number(byId('trialDelay').value)*dt*1000+'ms-summary');
    }
  }
  function init() {
    for (const ref of refs) {
      const row=byId('trialCells').insertRow(),heading=document.createElement('th');heading.scope='row';heading.textContent=ref;row.append(heading);
      for(const offset of offsets){
        const id=key(ref,offset),button=document.createElement('button'); button.disabled=true;button.textContent='—';
        button.onclick=()=>{selectCase(id);byId('trialDetailTitle').focus({preventScroll:true});if(matchMedia('(max-width: 760px)').matches)byId('trialDetailTitle').scrollIntoView({block:'start'});};
        row.insertCell().append(button);buttons.set(id,button);
        button.title='PD '+ref+' mm，起步横偏 '+sign(offset)+' mm';
      }
    }
    byId('trialRun').onclick=start;
    byId('trialVehicle').onchange=start;
    byId('trialSpeed').onchange=start;
    byId('trialDelay').onchange=start;
    byId('trialTuning').onchange=start;
    byId('trialBack').onclick=()=>{const active=byId('trialCells').querySelector('[aria-pressed=true]');active?.focus();active?.scrollIntoView({block:'center'});};
    byId('trialCancel').onclick=()=>{stopWorker();status='已停止';commands();};
    byId('trialPrev').onclick=()=>seek(index-1);
    byId('trialNext').onclick=()=>seek(index+1);
    byId('trialTime').oninput=e=>seek(+e.target.value);
    byId('trialEvent').onchange=e=>seek(+e.target.value);
    byId('trialLoss').onclick=()=>{if(selected?.losses.length)seek(selected.losses.at(-1).start);};
    byId('trialScope').onclick=e=>{
      if(!scopeRange)return;
      const {start,end,l,right}=scopeRange,x=e.clientX-e.currentTarget.getBoundingClientRect().left;
      seek(Math.round(start+clamp((x-l)/(right-l),0,1)*(end-start)));
    };
    byId('trialPlay').onclick=play;
    byId('trialCSV').onclick=()=>exportData(false);
    byId('trialAudit').onclick=()=>{show('source');const notes=byId('trialAuditNotes');notes.focus({preventScroll:true});notes.scrollIntoView({block:'start'});};
    byId('trialTrace').onclick=()=>exportData(true);
  }
  function enter(vehicleModel) {
    if (started) return;
    if (vehicleModel === 'currentCad') byId('trialVehicle').value = 'currentCad';
    start();
  }
  return {init,enter,redraw(){commands();drawFrame();},pause,seek};
})();
