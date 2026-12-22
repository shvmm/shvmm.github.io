"use strict";
const glyphs={
 grid:"M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z",
 book:"M5 21V5a2 2 0 0 1 2-2h12v18H7a2 2 0 0 1 0-4h12M9 7h6M9 10h4",
 dumbbell:"M7.5 3.5l2-2 3 3-2 2M13.5 17.5l-2 2 3 3 2-2M2 9l2-2 5 5-2 2z M15 12l2-2 5 5-2 2z",
 bars:"M4 20V14m7.5 6V9M19 20V4",
 chart:"M4 3v17h17 M8 15l4-5 3 2 6-7",
 user:"M20 21a8 7 0 0 0-16 0M16 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0",
 settings:"M10 2h4l.55 2.25 2.05.88 2.05-1.15 2.85 2.9-1.12 2.02.87 2.1L23 11.5v2l-2.25.6-.87 2.05 1.12 2.07-2.85 2.8-2.05-1.14-2.05.87L14 23h-4l-.55-2.25-2.05-.87-2.05 1.14-2.85-2.8 1.12-2.07-.87-2.05L1 13.5v-2l2.25-.5.87-2.1L3 6.88l2.85-2.9L7.9 5.13l1.55-.88z M15.6 12.5a3.6 3.6 0 1 1-7.2 0 3.6 3.6 0 1 1 7.2 0",
 clock:"M21.5 12a9.5 9.5 0 1 1-19 0 9.5 9.5 0 1 1 19 0 M12 6.5V12l3.5 2",
 timer:"M9 2h6m-3 0v3M19 7l1.5-1.5M20.5 13.5a8.5 8.5 0 1 1-17 0 8.5 8.5 0 1 1 17 0M12 13.5l3-4",
 play:"M6.5 4A1 1 0 0 1 8 3.2L21 11a1.2 1.2 0 0 1 0 2L8 20.8A1 1 0 0 1 6.5 20z",
 pause:"M6 4h3v16H6zM15 4h3v16h-3z",
 plus:"M5 12h14M12 5v14",minus:"M5 12h14",x:"M6 6l12 12M6 18L18 6",check:"M4 12l5 5L20 6",
 next:"M9 5l7 7-7 7",prev:"M15 5l-7 7 7 7",down:"M6 9l6 6 6-6",up:"M6 15l6-6 6 6",
 calendar:"M5 5h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2M7.5 3v4m9-4v4M3 10h18M7 14h1m3 0h1m3 0h1M7 17h1m3 0h1",
 edit:"M4 16L16.5 3.5a2 2 0 0 1 3 0l1 1a2 2 0 0 1 0 3L8 20l-5 1zM14 6l4 4",
 reset:"M3.5 10A9 9 0 1 1 5 18 M3.5 4v6h6",
 sound:"M3 9h4l5-4v14l-5-4H3z M16 8q4 4 0 8 M19 5q7 7 0 14",
 mute:"M3 9h4l5-4v14l-5-4H3z M16 9l6 6m-6 0 6-6",
 search:"M17 10.5a6.8 6.8 0 1 1-13.6 0 6.8 6.8 0 1 1 13.6 0M15.5 15.5l5 5",
 flask:"M9 3h6M10 3v7L4 19q-1 2 2 2h12q3 0 2-2l-6-9V3M8 14h8",
 sliders:"M3 7h4m4 0h10M3 17h10m4 0h4M11 7a2 2 0 1 1-4 0 2 2 0 1 1 4 0 M17 17a2 2 0 1 1-4 0 2 2 0 1 1 4 0",
 trash:"M3 6h18m-15 0 1 15h10l1-15m-9 0V3h6v3M10 10v7m4-7v7",
 save:"M5 3h11l5 5v13H3V3zM8 3v6h8V3M8 21v-7h8v7",
 file:"M5 3h9l5 5v13H5z M14 3v6h5M9 13h6m-6 4h6",
 info:"M21.5 12a9.5 9.5 0 1 1-19 0 9.5 9.5 0 1 1 19 0 M12 11v5m0-9v.5",
 target:"M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0M12 12h.01",
 layers:"M2 7l10-5 10 5-10 5z M2 12l10 5 10-5M2 17l10 5 10-5",
 bolt:"M13 2L4 14h7l-1 8 10-12h-8z"
};
glyphs.dumbbell="M3 10V6h4v12H3v-8z M17 6h4v12h-4z M7 12h10M1 10v4m22-4v4";
function ico(name,size=20){
  return `<svg aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24" fill="${['play','pause'].includes(name)?'currentColor':'none'}" stroke="currentColor" stroke-width="${name==='bars'?3:1.8}" stroke-linecap="round" stroke-linejoin="round"><path ${name==='dumbbell'?'transform="rotate(-45 12 12)"':''} d="${glyphs[name]}"/></svg>`
}
