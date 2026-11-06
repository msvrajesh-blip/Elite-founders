/* icons.js - one consistent icon set (24px grid, 1.8 stroke) used instead of emoji. */
(function(){
  "use strict";
  var P={
    heart:'<path d="M12 20.5s-7.5-4.6-7.5-10.2A4.3 4.3 0 0 1 12 7.8a4.3 4.3 0 0 1 7.5 2.5c0 5.6-7.5 10.2-7.5 10.2z"/>',
    comment:'<path d="M4 5.5h16v10.5H9.5L5.5 20v-4H4z"/>',
    share:'<path d="M12 3.5v11.5M7.5 8 12 3.5 16.5 8M5 13v6.5h14V13"/>',
    check:'<path d="M5 12.5 10 17.5 19 7"/>',
    shield:'<path d="M12 3.5 19 6v5.5c0 4.2-2.9 7.3-7 9-4.1-1.7-7-4.8-7-9V6z"/><path d="M9 12l2.2 2.2L15.2 10"/>',
    pin:'<path d="M12 21s6.5-5.6 6.5-11a6.5 6.5 0 0 0-13 0C5.5 15.4 12 21 12 21z"/><circle cx="12" cy="10" r="2.3"/>',
    calendar:'<rect x="4" y="5.5" width="16" height="14.5" rx="2"/><path d="M4 10h16M8.5 3.5v4M15.5 3.5v4"/>',
    camera:'<path d="M4 8h3.5L9 5.5h6L16.5 8H20v11H4z"/><circle cx="12" cy="13.5" r="3.4"/>',
    build:'<path d="M14.5 5.5a4 4 0 0 0-4.7 5L4 16.3 7.7 20l5.8-5.8a4 4 0 0 0 5-4.7l-2.6 2.6-2.4-.6-.6-2.4z"/>',
    users:'<circle cx="9" cy="8.5" r="3.2"/><path d="M3 19c0-3.3 2.7-5.5 6-5.5s6 2.2 6 5.5"/><path d="M16 5.6a3.2 3.2 0 0 1 0 5.8M18 14c1.8.7 3 2.3 3 5"/>',
    bulb:'<path d="M9 17.5h6M10 20.5h4M12 3.5a6 6 0 0 0-3.6 10.8c.6.5 1 1.2 1 2h5.2c0-.8.4-1.5 1-2A6 6 0 0 0 12 3.5z"/>',
    offline:'<path d="M3 9.5a14 14 0 0 1 18 0M6 13a9.5 9.5 0 0 1 12 0M9 16.4a5 5 0 0 1 6 0"/><circle cx="12" cy="19.4" r=".9"/><path d="M4 4l16 16"/>',
    globe:'<circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17M12 3.5c2.6 2.4 3.8 5.3 3.8 8.5s-1.2 6.1-3.8 8.5c-2.6-2.4-3.8-5.3-3.8-8.5S9.4 5.9 12 3.5z"/>',
    lock:'<rect x="5" y="10.5" width="14" height="9.5" rx="2"/><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5"/>',
    mail:'<rect x="3.5" y="5.5" width="17" height="13" rx="2"/><path d="M4 7l8 6 8-6"/>',
    tool:'<path d="M14.5 5.5a4 4 0 0 0-4.7 5L4 16.3 7.7 20l5.8-5.8a4 4 0 0 0 5-4.7l-2.6 2.6-2.4-.6-.6-2.4z"/>',
    alert:'<path d="M12 4 21 19.5H3z"/><path d="M12 10v4.2M12 16.8v.4"/>',
    ban:'<circle cx="12" cy="12" r="8.5"/><path d="M6 6l12 12"/>',
    flame:'<path d="M12 21c3.6 0 6-2.4 6-5.8 0-2.8-1.6-4.4-3-6-.4 1.4-1.1 2.2-2 2.7.4-3-1-6-3.7-8.4.2 3.2-1.8 5-3 6.6C5.3 12 5 13.2 5 15.2 5 18.6 8.4 21 12 21z"/>',
    trophy:'<path d="M8 4.5h8v5a4 4 0 0 1-8 0zM8 6H4.5c0 2.4 1.2 4 3.5 4.3M16 6h3.5c0 2.4-1.2 4-3.5 4.3M12 13.5V17M8.5 20h7M10 17h4"/>',
    flag:'<path d="M5.5 21V4M5.5 5h11.5l-2 3.8 2 3.7H5.5"/>',
    star:'<path d="M12 3.8l2.5 5.2 5.7.8-4.1 4 1 5.7L12 16.8 6.9 19.5l1-5.7-4.1-4 5.7-.8z"/>',
    edit:'<path d="M4 20h4l11-11-4-4L4 16z"/><path d="M13.5 6.5l4 4"/>',
    wave:'<path d="M4 5.5h16v10.5H9.5L5.5 20v-4H4z"/>',
    x:'<path d="M6 6l12 12M18 6 6 18"/>',
    arrow:'<path d="M5 12h14M13 6l6 6-6 6"/>'
  };
  window.efIcon=function(name,size,fill){
    var p=P[name]||""; size=size||16;
    return '<svg class="ef-i" viewBox="0 0 24 24" width="'+size+'" height="'+size+'" fill="'+(fill?'currentColor':'none')+'" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">'+p+'</svg>';
  };
})();
