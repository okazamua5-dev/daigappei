import fs from 'node:fs'
import * as topojson from 'topojson-client'
const topo = JSON.parse(fs.readFileSync('src/data/topo.json','utf8'))
const raw = JSON.parse(fs.readFileSync('src/data/munis.json','utf8'))
const obj = topo.objects[Object.keys(topo.objects)[0]]
const fc = topojson.feature(topo, obj)
console.log('features', fc.features.length, 'geomUnit', raw.geomUnit.length)
let minx=1e9,maxx=-1e9,miny=1e9,maxy=-1e9, bad=0
for (const f of fc.features){ const polys=f.geometry.type==='Polygon'?[f.geometry.coordinates]:f.geometry.coordinates
 for(const p of polys) for(const r of p){ if(r.length<4) bad++; for(const [x,y] of r){minx=Math.min(minx,x);maxx=Math.max(maxx,x);miny=Math.min(miny,y);maxy=Math.max(maxy,y)}}}
console.log({minx,maxx,miny,maxy,bad})
const geoms=obj.geometries; const idx=new Map(geoms.map((g,i)=>[g,i]))
let calls=0, ext=0
const m=topojson.mesh(topo,{type:'GeometryCollection',geometries:geoms.filter((_,i)=>raw.units[raw.geomUnit[i]].p!==47)},(a,b)=>{calls++; if(a===b)ext++; return idx.get(a)!==idx.get(b)&&raw.units[raw.geomUnit[idx.get(a)]].p!==raw.units[raw.geomUnit[idx.get(b)]].p})
console.log('mesh lines', m.coordinates.length, 'calls', calls, 'ext', ext)
