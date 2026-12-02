// Run with node tools/buggy-sim/model-audit.cjs. No browser or npm packages required.
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const html = fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8');
const scope = vm.createContext({});
vm.runInContext(html.split('<script id="simModel">')[1].split('</script>')[0], scope);
const {simulate, trialConfig, scanResidual, coverage, driveLoad} = vm.runInContext(
  '({simulate,trialConfig,scanResidual,coverage,driveLoad})', scope);

const maxima = {positionErrorMm:0, angleErrorRad:0, blindDistanceErrorMm:0, stopRadiusErrorMm:0};
let checkedFrames = 0, stops = 0;

// Rigid-body checkpoints from the fixed trial drawing, in the axle's frame.
// The sensor packages and front ball housing sit inside the outlines below.
const corners = [];
for (const [xmin,xmax,ymin,ymax] of [
  [-70,70,-50,50], [-38,38,-78,-52], [-38,38,52,78], [50,74,-28,28]
]) {
  for (const x of [xmin,xmax]) for (const y of [ymin,ymax]) corners.push([x,y]);
}

function auditRun(run, c) {
  const first = run.frames[0];
  let x = first.x, y = first.y, heading = first.a, pathLength = 0, lossStart = null;
  for (let i=0; i<run.frames.length; i++) {
    const f = run.frames[i];
    if (f.source === 'none' && f.phase !== 'pivot') lossStart ??= pathLength;
    else lossStart = null;
    maxima.blindDistanceErrorMm = Math.max(maxima.blindDistanceErrorMm,
      Math.abs(f.blind - (lossStart === null ? 0 : pathLength-lossStart)));
    maxima.positionErrorMm = Math.max(maxima.positionErrorMm, Math.hypot(f.x-x,f.y-y));
    maxima.angleErrorRad = Math.max(maxima.angleErrorRad, Math.abs(f.a-heading));
    checkedFrames++;
    const next = run.frames[i+1];
    if (!next) break;
    // Simpson integration of world velocity from the exported wheel speeds.
    // This differs from the model's exact midpoint/sinc update.
    const dt = next.t-f.t, v = (f.left+f.right)/2, turn = dt*(f.left-f.right)/c.axle;
    const mid = heading+turn/2, end = heading+turn;
    x += v*dt*(Math.cos(heading)+4*Math.cos(mid)+Math.cos(end))/6;
    y += v*dt*(Math.sin(heading)+4*Math.sin(mid)+Math.sin(end))/6;
    heading = end;
    pathLength += Math.abs(v)*dt;
  }
  const end = run.frames.at(-1);
  if (run.reason === 'lost') {
    assert.ok(run.frames.at(-2).blind < 20 && end.blind >= 20-1e-7);
  }
  if (run.stopDistance !== null) {
    stops++;
    // Rotate the course origin into the axle frame and measure each corner to it.
    const ox = -x*Math.cos(heading)-y*Math.sin(heading);
    const oy = x*Math.sin(heading)-y*Math.cos(heading);
    const radius = Math.max(...corners.map(([cx,cy])=>Math.hypot(cx-ox,cy-oy)));
    maxima.stopRadiusErrorMm = Math.max(maxima.stopRadiusErrorMm,Math.abs(radius-run.stopDistance));
    assert.equal(run.reason === 'stopInside', radius <= 200);
  }
}

console.log('steering_tuning,speed_m_s,delay_ms,ref_30_finished,ref_40_finished,ref_50_finished,ref_62_finished');
for (const tuning of ['original','dr2']) for (const speed of [0.4,0.5]) {
  for (const ticks of [0,1,2,4]) {
    const counts = [];
    for (const ref of [30,40,50,62]) {
      let finished = 0;
      for (const offset of [-15,0,15]) {
        const config = trialConfig(ref,offset,speed,ticks,tuning);
        const run = simulate(config,'extreme');
        auditRun(run,config);
        if (run.reason === 'stopInside') finished++;
      }
      counts.push(finished);
    }
    console.log([tuning,speed,ticks*5,...counts].join(','));
  }
}
console.log('Checked frames and parking decisions:',checkedFrames,stops);
console.log('Maximum absolute discrepancies:',maxima);
assert.ok(maxima.positionErrorMm < 0.001 && maxima.angleErrorRad < 1e-8);
assert.ok(maxima.blindDistanceErrorMm < 1e-6 && maxima.stopRadiusErrorMm < 0.001);
const nominal=trialConfig(62,0,0.5);
console.log('In-sample lateral voltage RMSE, 13.3 / 28.3 mm (V):',scanResidual('low'),scanResidual('high'));
console.log('Extrapolated single-probe trigger width at 8 mm (mm):',coverage(nominal).singleWidth);
console.log('Steady per-motor load at 0 and +17.9 degrees:',[0,17.9].map(grade=>driveLoad(nominal,grade,0.5)));

// Independent spatial reference for the four R50 turns. Check the two frames
// bracketing the terminal dropout, using exact circular paint boundaries.
function checkChicaneOptics() {
  const c = trialConfig(62,0,0.5);
  const run = simulate(c,'extreme');
  assert.equal(run.reason,'lost');
  let onset = run.frames.length-1;
  while (onset>0 && run.frames[onset-1].source==='none') onset--;
  const insideBand = (dx,dy) => {
    const r2=dx*dx+dy*dy;
    return r2 >= 43**2 && r2 <= 57**2;
  };
  function white(x,y) {
    const dy=y-50;
    if (x<=650 && Math.abs(y)<=7) return true;
    if (x>=650 && dy<=0 && insideBand(x-650,dy)) return true;
    if (dy>=0 && insideBand(x-750,dy)) return true;
    if (x<=850 && dy<=0 && insideBand(x-850,dy)) return true;
    return x>=850 && Math.abs(y)<=10;
  }
  const count=320, samples=[];
  for(let i=0;i<count;i++){
    const z=-4+8*(i+.5)/count;
    samples.push([z*c.sensor.sigma,Math.exp(-z*z/2)]);
  }
  const mass=samples.reduce((total,[,weight])=>total+weight,0)**2;
  for(const f of run.frames.slice(onset-1,onset+1)){
    const cs=Math.cos(f.a),sn=Math.sin(f.a),independent=[];
    for(const offset of [-25,-15,-5,5,15,25]){
      const x=f.x+62*cs-offset*sn,y=f.y+62*sn+offset*cs;
      let sum=0;
      for(const [u,wu] of samples)for(const [v,wv] of samples){
        if(white(x+u*cs-v*sn,y+u*sn+v*cs))sum+=wu*wv;
      }
      independent.push((sum/mass)**c.sensor.gamma);
    }
    const error = Math.max(...f.ns.map((v,i)=>Math.abs(v-independent[i])));
    assert.deepEqual(independent.map(v=>v>=.5),Array.from(f.ns,v=>v>=.5));
    assert.ok(error<.015);
    console.log('Exact-arc optical check:',f.t,'s; peak',Math.max(...independent),'vs',Math.max(...f.ns),'max absolute channel error',error);
  }
}
checkChicaneOptics();

// Cross the two preset parameters in this isolated audit context.
const tunings = vm.runInContext('steeringTunings',scope);
console.log('62 mm, 0.5 m/s, zero delay: kd_per_mm,limit_per_mm,finished_out_of_3');
for (const kd of [.008,.032]) for (const limit of [.030,.035]) {
  tunings.audit = {kd,limit};
  const finished = [-15,0,15].filter(offset => {
    const c=trialConfig(62,offset,.5,0,'audit');
    return simulate(c,'extreme').reason==='stopInside';
  }).length;
  console.log([kd,limit,finished].join(','));
}
