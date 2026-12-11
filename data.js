/* real source data — every entry play-tested at 240x282 in a browser */

var STATIONS = [
  { id: "groovesalad", t: "Groove Salad", g: "ambient · electronic", i: "https://api.somafm.com/logos/256/groovesalad256.png" },
  { id: "lush", t: "Lush", g: "electronic", i: "https://api.somafm.com/logos/256/lush256.png" },
  { id: "dronezone", t: "Drone Zone", g: "ambient", i: "https://api.somafm.com/logos/256/dronezone256.png" },
  { id: "secretagent", t: "Secret Agent", g: "lounge", i: "https://api.somafm.com/logos/256/secretagent256.png" },
  { id: "u80s", t: "Underground 80s", g: "alternative · electronic", i: "https://api.somafm.com/logos/256/u80s256.png" },
  { id: "defcon", t: "DEF CON Radio", g: "electronic", i: "https://api.somafm.com/logos/256/defcon256.png" },
  { id: "fluid", t: "Fluid", g: "electronic · hiphop", i: "https://api.somafm.com/logos/256/fluid256.jpg" },
  { id: "folkfwd", t: "Folk Forward", g: "folk · alternative", i: "https://api.somafm.com/logos/256/folkfwd256.png" },
  { id: "metal", t: "Metal Detector", g: "metal", i: "https://api.somafm.com/logos/256/metal256.png" },
  { id: "reggae", t: "Heavyweight Reggae", g: "reggae", i: "https://api.somafm.com/logos/256/reggae256.png" },
  { id: "poptron", t: "PopTron", g: "alternative", i: "https://api.somafm.com/logos/256/poptron256.png" },
  { id: "deepspaceone", t: "Deep Space One", g: "ambient", i: "https://api.somafm.com/logos/256/deepspaceone256.png" },
  { id: "gsclassic", t: "Groove Salad Classic", g: "ambient · electronic", i: "https://api.somafm.com/logos/256/gsclassic256.jpg" },
  { id: "dubstep", t: "Dub Step Beyond", g: "electronic", i: "https://api.somafm.com/logos/256/dubstep256.png" },
  { id: "thetrip", t: "The Trip", g: "electronic", i: "https://api.somafm.com/logos/256/thetrip256.jpg" },
  { id: "indiepop", t: "Indie Pop Rocks!", g: "alternative · rock", i: "https://api.somafm.com/logos/256/indiepop256.png" },
  { id: "spacestation", t: "Space Station Soma", g: "electronic", i: "https://api.somafm.com/logos/256/spacestation256.png" },
  { id: "sonicuniverse", t: "Sonic Universe", g: "jazz", i: "https://api.somafm.com/logos/256/sonicuniverse256.png" },
  { id: "suburbsofgoa", t: "Suburbs of Goa", g: "world", i: "https://api.somafm.com/logos/256/suburbsofgoa256.png" },
  { id: "cliqhop", t: "cliqhop idm", g: "electronic", i: "https://api.somafm.com/logos/256/cliqhop256.png" },
  { id: "illstreet", t: "Illinois Street Lounge", g: "lounge", i: "https://api.somafm.com/logos/256/illstreet256.jpg" },
  { id: "seventies", t: "Left Coast 70s", g: "70s · rock", i: "https://api.somafm.com/logos/256/seventies256.jpg" },
  { id: "bootliquor", t: "Boot Liquor", g: "americana", i: "https://api.somafm.com/logos/256/bootliquor256.png" },
  { id: "beatblender", t: "Beat Blender", g: "electronic", i: "https://api.somafm.com/logos/256/beatblender256.png" },
  { id: "missioncontrol", t: "Mission Control", g: "ambient · electronic", i: "https://api.somafm.com/logos/256/missioncontrol256.png" },
  { id: "brfm", t: "Black Rock FM", g: "eclectic", i: "https://api.somafm.com/logos/256/brfm256.jpg" },
  { id: "digitalis", t: "Digitalis", g: "electronic · alternative", i: "https://api.somafm.com/logos/256/digitalis256.png" }
];

/* 5 Radio Paradise mixes. u2 is a second stream flavour used as fallback. */
var RADIOS = [
  { id: "rp-main", t: "Radio Paradise", s: "main mix", u: "https://stream.radioparadise.com/aac-128", u2: "https://stream.radioparadise.com/mp3-192", i: "https://img.radioparadise.com/covers/l/1.jpg" },
  { id: "rp-rock", t: "Radio Paradise", s: "rock mix", u: "https://stream.radioparadise.com/rock-128", u2: "https://stream.radioparadise.com/rock-192", i: "https://img.radioparadise.com/covers/l/1.jpg" },
  { id: "rp-mellow", t: "Radio Paradise", s: "mellow mix", u: "https://stream.radioparadise.com/mellow-128", u2: "https://stream.radioparadise.com/mellow-192", i: "https://img.radioparadise.com/covers/l/1.jpg" },
  { id: "rp-global", t: "Radio Paradise", s: "global mix", u: "https://stream.radioparadise.com/global-128", u2: "https://stream.radioparadise.com/global-192", i: "https://img.radioparadise.com/covers/l/1.jpg" },
  { id: "rp-low", t: "Radio Paradise", s: "low bandwidth", u: "https://stream.radioparadise.com/aac-32", u2: "https://stream.radioparadise.com/mp3-128", i: "https://img.radioparadise.com/covers/l/1.jpg" }
];

/* youtube mixes — all 19 confirmed playing in the embedded player */
var MIXES = [
  { y: "n61ULEU7CO0", t: "Best of lofi hip hop", a: "Lofi Girl" },
  { y: "lTRiuFIWV54", t: "1 A.M study session", a: "lofi hip hop" },
  { y: "8iU8LPEa4o0", t: "Chill study beats 4", a: "Chillhop Music" },
  { y: "NJuSStkIZBg", t: "Rainy jazz cafe", a: "Coffee Shop Vibes" },
  { y: "tujyFTUrP5E", t: "Relaxing jazz coffee music", a: "jazz cafe ambience" },
  { y: "6aouLxiL4Cw", t: "Badlands", a: "synthwave mix" },
  { y: "oAV-RKImDCQ", t: "Vesper", a: "chillwave · synthwave" },
  { y: "7MHgdIu7FlI", t: "Deep house mix", a: "Titan Beats" },
  { y: "AnlKTlJLkro", t: "Classical piano for brain power", a: "HALIDONMUSIC" },
  { y: "OeHLHNKQCXA", t: "8 hours of beautiful piano", a: "Soothing Relaxation" },
  { y: "xSJV5phsp_Q", t: "Lo-fi space ambient drone", a: "Forgotten Dawn" },
  { y: "G6gRMc6v0mI", t: "Smooth bossa nova", a: "Chill Café Music" },
  { y: "4__LAkJI74Q", t: "Heavy dub mix vol. 2", a: "GazeMeShoes" },
  { y: "hcWWCNi1cb4", t: "Vintage soul funk", a: "MonoLux" },
  { y: "ocJWc7DgGp8", t: "Indie / rock compilation", a: "alexrainbirdMusic" },
  { y: "lZp2B08ODGw", t: "70s classic rock", a: "Flashback Dreams" },
  { y: "9_UO0bcB91I", t: "Metal playlist 2025", a: "metal mix" },
  { y: "EpvjYIQBdCg", t: "Beat mode — trap", a: "Kyu Tracks" },
  { y: "htnobkrtDoo", t: "Unplug and unwind", a: "acoustic chill" }
];

/* keyless YouTube search routes. All three answered a real CORS request from a
   browser origin on 2026-12-11 and every result they returned embeds in the
   YouTube player. They are queried in parallel; the fastest wins the screen.
     kind "invidious": /api/v1/search?q=…&type=video&page=N   → videoId
     kind "piped":     /search?q=…&filter=videos              → /watch?v=… */
var SEARCH_SOURCES = [
  { kind: "invidious", base: "https://yt.chocolatemoo53.com" },
  { kind: "invidious", base: "https://y.com.sb" },
  { kind: "piped", base: "https://api.piped.private.coffee" }
];
