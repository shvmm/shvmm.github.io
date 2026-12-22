"use strict";
const pad=n=>String(n).padStart(2,"0");
const dayKey=(d=new Date())=>[d.getFullYear(),pad(d.getMonth()+1),pad(d.getDate())].join("-");
const dateOf=k=>new Date(k+"T12:00:00");
function shift(k,n){let d=dateOf(k);d.setDate(d.getDate()+n);return dayKey(d)}
const weekday=k=>(dateOf(k).getDay()+6)%7;
const monday=k=>shift(k,-weekday(k));
const dayNames=["Mon","Tue","Wed","Thu","Fri","Sat","Sun"];
const formatDate=(k,opts={weekday:"long",month:"long",day:"numeric"})=>dateOf(k).toLocaleDateString("en-US",opts);
const shortDate=k=>formatDate(k,{month:"short",day:"numeric"});
const clock=s=>[Math.floor(s/3600)||null,Math.floor(s/60)%60,Math.floor(s)%60].filter(v=>v!==null).map(pad).join(":");
const total=(xs,fn)=>xs.reduce((sum,x)=>sum+fn(x),0);
const choices={
  goal:["Strength","Muscle growth","General fitness"],
  level:["Beginner","Intermediate","Advanced"],
  gear:["Full gym","Dumbbells","Bodyweight"],unit:["kg","lb"]
};
const DB=[
  ["Barbell Back Squat","Quads, glutes","Barbell","Set the rack safeties. Rest the bar across your upper back and brace. Sit down between your feet, keeping knees in line with toes. Drive through the whole foot to stand."],
  ["Barbell Bench Press","Chest, triceps","Barbell","Use a spotter or properly set safeties. Plant your feet and draw your shoulder blades together. Lower the bar to your chest with wrists stacked over elbows. Press up without bouncing."],
  ["Lat Pulldown","Lats, biceps","Machine","Secure your thighs and take a comfortable overhand grip. Keep your ribs steady and pull your elbows down until the bar approaches your upper chest. Return slowly."],
  ["Romanian Deadlift","Hamstrings, glutes","Barbell","Start standing with the bar against your thighs. Soften your knees and push your hips back, keeping the bar close. Stop before your back rounds. Stand tall by extending your hips."],
  ["Dumbbell Shoulder Press","Shoulders, triceps","Dumbbells","Sit tall with weights near shoulder height and elbows slightly forward. Keep your ribs stacked over your hips. Press up, then lower with control."],
  ["Forearm Plank","Core","Bodyweight","Place elbows below your shoulders. Lift onto your toes or knees, brace and keep breathing. End the hold when your hips start to drop.",30],
  ["Single-Arm Row","Lats, biceps","Dumbbells","Support one hand and knee on a sturdy bench. Keep your back still and draw the weight toward your hip. Lower it fully. Repeat on the other side.",0,true],
  ["Goblet Squat","Quads, glutes","Dumbbells","Hold one dumbbell close to your chest. Lower between your hips, keeping heels planted. Stand by pushing the floor away."],
  ["Dumbbell Floor Press","Chest, triceps","Dumbbells","Lie on your back with feet planted. Press both weights over your chest. Lower until the backs of your arms lightly touch the floor, then press again."],
  ["Bodyweight Squat","Quads, glutes","Bodyweight","Stand with feet comfortably apart. Reach forward and sit down between your feet. Keep heels down and knees tracking over toes. Stand tall."],
  ["Push-Up","Chest, triceps","Bodyweight","Set hands just outside shoulder width. Keep your body in one line and bend your elbows to lower your chest. Push the floor away. Use your knees or a wall to make it easier."],
  ["Reverse Lunge","Quads, glutes","Bodyweight","Step back and lower both knees in control. Keep your front heel grounded, then drive through the front foot to return. Switch sides.",0,true],
  ["Glute Bridge","Glutes, hamstrings","Bodyweight","Lie face up with knees bent. Press through your feet to lift your hips until your shoulders, hips and knees align. Lower without arching your back."],
  ["Bird Dog","Core, back","Bodyweight","Start on hands and knees. Reach an arm and the opposite leg out, keeping hips level. Pause, return slowly and switch sides.",0,true],
  ["Bent-Over Dumbbell Row","Lats, biceps","Dumbbells","Hinge with a long spine and soft knees. Draw both dumbbells toward your lower ribs. Pause, then extend your arms without swinging."],
  ["Dumbbell Romanian Deadlift","Hamstrings, glutes","Dumbbells","Hold weights in front of your thighs. With knees soft, send the hips back, sliding weights close to your legs. Stop at a comfortable stretch and stand tall."],
  ["Dumbbell Curl","Biceps","Dumbbells","Stand with arms at your sides and palms forward. Bend your elbows to lift both weights, keeping upper arms still. Lower slowly."],
  ["Side Plank","Core, obliques","Bodyweight","Lie on your side with your elbow directly below your shoulder. Lift your hips and breathe normally. Switch sides after the hold.",20,true],
  ["Run","Cardio","Bodyweight","Start with a walking warm-up. Settle into an easy, conversational pace. Use walking breaks as needed and slow to a walk to cool down.",900],
  ["Walk","Cardio","Bodyweight","Start with relaxed steps. Choose an easy pace on recovery days. For a moderate effort, walk fast enough that you can talk but singing would be difficult.",1200],
  ["Stationary Bike","Cardio","Machine","Adjust the saddle for a slight knee bend at the bottom of each stroke. Start with low resistance, then pedal at a steady conversational effort.",900],
  ["Wall Push-Up","Chest, triceps","Bodyweight","Stand facing a solid wall with hands at shoulder height. Keep your body straight, bend elbows to bring your chest toward the wall and press away."],
  ["Prone W Raise","Upper back, shoulders","Bodyweight","Lie face down with elbows bent into a W. Keep the neck neutral. Gently lift hands and elbows a little off the floor, drawing shoulder blades together. Lower slowly."],
  ["Calf Raise","Calves","Bodyweight","Stand by a wall for balance. Lift both heels as high as comfortable, pause and slowly lower. Avoid bouncing."],
  ["Seated Cable Row","Lats, biceps","Machine","Sit tall with soft knees and arms extended. Pull the handle toward your lower ribs, elbows close. Keep your torso still as you reach forward again."],
  ["Lateral Raise","Shoulders","Dumbbells","Stand tall with light weights. With elbows slightly bent, lift arms out and a little forward to a comfortable height. Lower slowly."],
  ["Leg Extension","Quads","Machine","Align knees with the pivot and set the pad just above your ankles. Keep hips against the seat, straighten knees smoothly and return with control."]
].map(([name,muscles,gear,guide,time=0,side=false],id)=>({id,name,muscles,gear,guide,time,side,cardio:muscles==="Cardio"}));
function defaultProfile(k){
  return {name:"",level:"Intermediate",goal:"Strength",gear:"Full gym",days:[0,2,4].map(n=>weekday(shift(k,n))),unit:"kg",ready:false}
}
function prescription(id,p){
  const e=DB[id], newLifter=p.level==="Beginner", growth=p.goal==="Muscle growth";
  const main=[0,1,2,3,4,6,7,8,14,15,24].includes(id);
  const heavy=main && p.goal==="Strength" && !newLifter;
  const low=heavy?(p.level==="Advanced"?4:6):main||e.side?8:10;
  const sets=e.cardio?1:newLifter||e.time?2:growth&&main&&p.level==="Advanced"?4:main||growth?3:2;
  const target=e.time?newLifter&&!e.cardio?15:e.time:low;
  return {id,sets,low:target,high:e.time?target:low+(growth?4:2),rest:e.cardio?0:e.time?60:heavy?120:90};
}
function dailyPlan(p,k,force=false) {
  const idx=p.days.indexOf(weekday(k)),slot=idx<0?0:idx,split=p.days.length===4;
  if(idx<0&&!force)return {title:"Active Recovery",items:[19].map(id=>prescription(id,p))};
  const gym=p.gear==="Full gym",body=p.gear==="Bodyweight",begin=p.level==="Beginner",bar=gym&&!begin;
  const squat=body?9:bar?0:7, push=body?(begin?21:10):bar?1:8, pull=body?22:gym?2:14, hinge=body?12:bar?3:15;
  const row=body?22:gym?24:14, press=body?13:4, leg=gym?26:11;
  const full=[
    [squat,push,pull,hinge,press,5],
    [hinge,body?push:8,row,11,body?23:25,13],
    [squat,push,body?pull:gym?6:14,12,body?13:4,17]
  ];
  const upper=[push,pull,press,...(body?[5]:[gym?24:25,16,5])];
  const lower=[squat,hinge,leg,23,slot===1?13:17];
  const focus=!split?"Full Body":slot%2?"Lower Body":"Upper Body";
  const ids=split?slot%2?lower:upper:full[slot];
  const suffix=p.goal==="Strength"?"Strength":p.goal==="Muscle growth"?"Muscle":"Fitness";
  return {title:focus+" "+suffix,items:ids.map(id=>prescription(id,p))};
}
const goalText=x=>x.low+(x.low!==x.high?"–"+x.high:"")+(DB[x.id].time?" sec":" reps")+(DB[x.id].side?" / side":"");
function estimate(items){
  const seconds=total(items,x=>x.sets*((DB[x.id].time?x.low:40)*(DB[x.id].side?2:1))+Math.max(0,x.sets-1)*x.rest);
  const lifting=items.some(x=>!DB[x.id].cardio);
  return Math.max(1,Math.round((seconds/60+(lifting?6+items.length:0))/5)*5);
}
function doneSets(a){return total(a.items,x=>x.logs.length)}
function weekData(entries,k){
  const start=monday(k),end=shift(start,7);
  const all=entries.filter(e=>e.date>=start&&e.date<end&&e.type!=="note");
  const lifting=all.filter(e=>e.type==="workout"&&e.items.some(x=>!DB[x.id].cardio&&x.logs.length)||e.type==="activity"&&e.title==="Strength training");
  return {all,count:new Set(lifting.map(e=>e.date)).size,sets:total(all,doneSets),seconds:total(all,e=>e.seconds)}
}
