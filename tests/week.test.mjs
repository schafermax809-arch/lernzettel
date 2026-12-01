import test from'node:test';import assert from'node:assert/strict';
import{calendarWeek,shiftDate,weekLayout}from'../calendar-model.mjs';

test('ISO weeks remain correct across years and daylight-saving changes',()=>{
  assert.deepEqual(calendarWeek('2027-01-03'),{monday:'2026-12-28',year:2026,number:53,days:['2026-12-28','2026-12-29','2026-12-30','2026-12-31','2027-01-01','2027-01-02','2027-01-03']});
  assert.equal(calendarWeek('2027-01-04').number,1);assert.equal(shiftDate('2026-03-29',1),'2026-03-30');assert.equal(calendarWeek('2026-03-29').monday,'2026-03-23');
});
test('weekly blocks reflect actual duration, early/late times and weekend exams',()=>{
  const exam={id:'a',date:'2026-12-01',start:'08:00',end:'09:30'};
  const normal=weekLayout([exam],'2026-12-01');assert.equal(normal.days.length,5);assert.equal(normal.events[0].top,0);assert.equal(normal.events[0].height,90/480*100);
  const expanded=weekLayout([{...exam,start:'06:45',end:'18:15'},{...exam,id:'b',date:'2026-12-05',start:'12:00',end:'13:00'}],'2026-12-01');
  assert.equal(expanded.start,360);assert.equal(expanded.end,1140);assert.equal(expanded.days.length,7);assert.equal(expanded.events.length,2);
  for(const slot of expanded.events){assert.ok(slot.top>=0);assert.ok(slot.top+slot.height<=100);}
  assert.equal(weekLayout([exam],'2026-12-14').events.length,0);
});
test('overlapping exams get separate lanes while adjacent exams use the full day column',()=>{
  const base={date:'2026-12-01'};const result=weekLayout([{...base,id:'a',start:'08:00',end:'09:30'},{...base,id:'b',start:'09:00',end:'10:00'},{...base,id:'c',start:'10:00',end:'11:00'}],'2026-12-01');
  assert.deepEqual(result.events.map(e=>[e.exam.id,e.lane,e.lanes]),[['a',0,2],['b',1,2],['c',0,1]]);
});
