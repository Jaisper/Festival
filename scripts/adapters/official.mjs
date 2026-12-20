// Roskilde adapter: schedule metadata is published on individual artist pages.
import { slugify } from '../convert_cached_lineup.mjs';
const HEADERS = {'user-agent':'FestivalProgrammeSync/1.0 (+https://github.com/Jaisper/Festival)','accept':'text/html,application/xhtml+xml,application/json;q=0.9,*/*;q=0.8','accept-language':'da-DK,da;q=0.9,en;q=0.8'};
const MONTHS={januar:1,februar:2,marts:3,april:4,maj:5,juni:6,juli:7,august:8,september:9,oktober:10,november:11,december:12};
const STAGES=['Orange Scene','Arena','Apollo','Avalon','Gloria','Eos','Gaia','Platform','Countdown','Rising'];
const decode=s=>String(s).replace(/&amp;/g,'&').replace(/&quot;/g,'"').replace(/&#39;|&apos;/g,"'").replace(/&lt;/g,'<').replace(/&gt;/g,'>');
const plain=s=>decode(String(s).replace(/<script\b[\s\S]*?<\/script>/gi,' ').replace(/<style\b[\s\S]*?<\/style>/gi,' ').replace(/<[^>]*>/g,' ')).replace(/\s+/g,' ').trim();
function collectArtists(html,base){
 const found=new Map();
 for(const m of html.matchAll(/<a\b[^>]*href=["']([^"']*\/program\/musik\/([^"'/?#]+)[^"']*)["'][^>]*>([\s\S]*?)<\/a>/gi)){
  const name=plain(m[3]),key=slugify(name);if(name&&key)found.set(key,{slug:key,name,url:new URL(decode(m[1]),base).href});
 }
 return [...found.values()];
}
function parseArtistPage(html,year){
 const text=plain(html),out={};
 const d=text.match(/(?:mandag|tirsdag|onsdag|torsdag|fredag|lørdag|søndag)\s+(\d{1,2})\.?\s+(januar|februar|marts|april|maj|juni|juli|august|september|oktober|november|december)/i);
 if(d)out.day=year+'-'+String(MONTHS[d[2].toLowerCase()]).padStart(2,'0')+'-'+String(Number(d[1])).padStart(2,'0');
 const stage=STAGES.find(s=>text.toLowerCase().includes(s.toLowerCase()));if(stage)out.stage=stage;
 const start=text.match(/(?:spilletid|koncertstart|starttid|starter\s+kl\.?|kl\.)\s*(\d{1,2}[:.]\d{2})/i);
 const end=text.match(/(?:slutter\s+kl\.?|slut\s+kl\.?|til\s+kl\.?)\s*(\d{1,2}[:.]\d{2})/i);
 if(start)out.start=start[1].replace('.',':').padStart(5,'0');if(end)out.end=end[1].replace('.',':').padStart(5,'0');
 return out;
}
async function getPage(url,fetchImpl){
 const r=await fetchImpl(url,{headers:HEADERS,redirect:'follow',signal:AbortSignal.timeout(25000)});
 if(!r.ok)throw new Error('HTTP '+r.status+' '+url);
 const html=await r.text();if(html.length<500||/cloudflare|verify you are human|access denied/i.test(html.slice(0,12000)))throw new Error('Programside blokeret/ufuldstændig: '+url);
 return html;
}
async function mapLimit(items,limit,fn){
 const out=new Array(items.length);let cursor=0;
 await Promise.all(Array.from({length:Math.min(limit,items.length)},async()=>{while(cursor<items.length){const i=cursor++;out[i]=await fn(items[i]);}}));return out;
}
export async function fetchLineup(source,{festival,fetchImpl=fetch,log=console.log}={}){
 const base=source.url||festival.programUrl,html=await getPage(base,fetchImpl),artists=collectArtists(html,base);
 if(!artists.length)throw new Error('Ingen kunstnerlinks fundet på Roskildes officielle programside.');
 let enriched=0;
 const result=await mapLimit(artists,5,async artist=>{
  try{const page=await getPage(artist.url,fetchImpl),schedule=parseArtistPage(page,Number(festival.edition.year));Object.assign(artist,schedule);if(Object.keys(schedule).length)enriched++;}
  catch(e){log('Roskilde: '+artist.name+': '+e.message);}
  return artist;
 });
 log('Roskilde RF'+String(festival.edition.year).slice(-2)+': '+artists.length+' kunstnersider hentet; '+enriched+' med programdata.');
 return result;
}
export const _test={collectArtists,parseArtistPage,plain};
