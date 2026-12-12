// Static editorial integrity audit for the generated R41 public artifact.
// No dependencies, network requests, or execution of the application bundle.
// Fails closed if a generator/minifier changes the supported structure.
// Excludes JS-only interactive widgets, runtime rendering and historical fact checking.
import { readFileSync } from 'node:fs';
import { resolve, relative, isAbsolute, sep } from 'node:path';

function assert(condition, message){if(!condition)throw Error(message)}

function decode(s){return s.replace(/&(#x[\da-f]+|#\d+|amp|lt|gt|quot|apos|nbsp);/gi,(m,k)=>k[0]==="#"?String.fromCodePoint(k[1].toLowerCase()==="x"?parseInt(k.slice(2),16):+k.slice(1)):({amp:"&",lt:"<",gt:">",quot:'"',apos:"'",nbsp:" "}[k]??m))}

function norm(s){return decode(s.replace(/<[^>]*>/g,"")).normalize("NFC").replace(/\s+/g," ").trim()}

function canonical(v){return Array.isArray(v)?v.map(canonical):v!==null&&typeof v==="object"?Object.fromEntries(Object.keys(v).sort().map(k=>[k,canonical(v[k])])):v}

function equal(a,b,message){assert(JSON.stringify(canonical(a))===JSON.stringify(canonical(b)),message)}

function literal(s,start,refs={}){
 let i=start;
 function ws(){while(i<s.length&&/\s/.test(s[i]))i++}
 function need(ch){ws();assert(s[i]===ch,"Expected "+ch+" at "+i);i++}
 function reference(expr){let v=refs;for(const k of expr.split(".")){assert(v!==null&&typeof v==="object"&&Object.hasOwn(v,k),"Unsupported reference "+expr);v=v[k]}return v}
 function value(){ws();const ch=s[i];if(ch==='"'){const m=/^"(?:\\.|[^"\\])*"/.exec(s.slice(i));assert(m,"Invalid string at "+i);i+=m[0].length;return JSON.parse(m[0])}
 if(ch==="`"){const m=/^`([^`\\]*)`/.exec(s.slice(i));assert(m,"Unsupported template at "+i);i+=m[0].length;return m[1].replace(/\$\{([A-Za-z_$][\w$]*(?:\.[\w$]+)*)\}/g,(_,r)=>{const v=reference(r);assert(typeof v==="string"||typeof v==="number","Non-scalar template");return String(v)})}
 if(ch==="{"){i++;const o=Object.create(null);ws();if(s[i]==="}"){i++;return o}while(true){ws();let k;if(s[i]==='"')k=value();else{let m=/^[A-Za-z_$][\w$]*/.exec(s.slice(i));assert(m,"Invalid key at "+i);k=m[0];i+=k.length}assert(!Object.hasOwn(o,k),"Duplicate literal key "+k);need(":");o[k]=value();ws();if(s[i]==="}"){i++;return o}need(",")}}
 if(ch==="["){i++;const a=[];ws();if(s[i]==="]"){i++;return a}while(true){a.push(value());ws();if(s[i]==="]"){i++;return a}need(",")}}
 let m=/^(?:!0|!1|true\b|false\b|null\b|-?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?)/.exec(s.slice(i));if(m){i+=m[0].length;return m[0]==="!0"||m[0]==="true"?true:m[0]==="!1"||m[0]==="false"?false:m[0]==="null"?null:Number(m[0])}
 m=/^[A-Za-z_$][\w$]*(?:\.[A-Za-z_$][\w$]*)*/.exec(s.slice(i));assert(m,"Unsupported literal at "+i);i+=m[0].length;return reference(m[0])
 }return{value:value(),end:i}
}

function assignment(s,pattern,refs={}){const hits=[...s.matchAll(pattern)];assert(hits.length===1,"Expected one compiled data assignment: "+pattern+"; got "+hits.length);const m=hits[0];return {...literal(s,m.index+m[0].indexOf("=")+1,refs),name:m[1]}}

function attrs(tag){return Object.fromEntries([...tag.matchAll(/\b([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)].map(m=>[m[1].toLowerCase(),decode(m[2]??m[3])]))}

function elements(s,tag,filter=()=>true){
 const re=new RegExp("<(/?)"+tag+"\\b[^>]*>","gi"),tokens=[...s.matchAll(re)],out=[];
 for(let i=0;i<tokens.length;i++){const m=tokens[i];if(m[1])continue;const a=attrs(m[0]);if(!filter(a))continue;let depth=1,j=i+1;for(;j<tokens.length;j++){depth+=tokens[j][1]?-1:1;if(!depth)break}assert(depth===0,"Unclosed "+tag);out.push({a,inner:s.slice(m.index+m[0].length,tokens[j].index),raw:s.slice(m.index,tokens[j].index+tokens[j][0].length)})}
 return out
}

function cls(a,c){return (a.class??"").split(/\s+/).includes(c)}

function one(ar,label){assert(ar.length===1,label+": expected exactly one, got "+ar.length);return ar[0]}

function classEl(s,tag,c){return one(elements(s,tag,a=>cls(a,c)),c)}

function texts(s,tag){return elements(s,tag).map(x=>norm(x.inner))}

function tagged(s,tag){return one(texts(s,tag),tag)}

function links(s){return elements(s,"a").map(x=>[x.a.href,norm(x.inner)])}

function heading(s){const m=/<h([234])\b[^>]*>([\s\S]*?)<\/h\1>/i.exec(s);assert(m,"Missing heading");return norm(m[2])}

function bundlePaths(read){const entry=one([...read("index.html").matchAll(/<script\b[^>]*\bsrc="\.\/(assets\/index-[\w-]+\.js)"[^>]*>/g)],"application entry")[1];return {entry,stand:"assets/"+one([...read(entry).matchAll(/\bimport\("\.\/(Standalone-[\w-]+\.js)"\)/g)],"Standalone import")[1]}}

function audit(read){
 const pub=JSON.parse(read("publication.json")),project=pub.project,assets=pub.assets;
 assert(Array.isArray(project.scenes)&&project.scenes.length>0,"No scenes");
 const scenes=project.orderedSceneIds.map(id=>one(project.scenes.filter(s=>s.id===id),"scene "+id));
 equal(scenes.length,project.scenes.length,"Scene order count");assert(new Set(project.orderedSceneIds).size===scenes.length,"Duplicate scene IDs");
 const pages=scenes.flatMap(sc=>sc.pages.map(p=>({p,sc})));assert(pages.length>0&&new Set(pages.map(x=>x.p.id)).size===pages.length,"Missing or duplicate page IDs");
 const {entry,stand:standPath}=bundlePaths(read),app=read(entry),stand=read(standPath);
 const po=assignment(stand,/(?:const\s+|,)([\w$]+)=\{id:"ribaud-196",/g);
 const next=/^,([\w$]+)=\{/.exec(stand.slice(po.end));assert(next,"Missing standalone assets assignment");
 const ao=literal(stand,po.end+next[0].length-1);
 const wrap=new RegExp("^,[\\w$]+=\\{project:"+po.name.replace(/\$/g,"\\$")+",assets:"+next[1].replace(/\$/g,"\\$")+"\\}");
 assert(wrap.test(stand.slice(ao.end)),"Standalone project/assets wrapper changed");
 equal(po.value,project,standPath+": project differs from publication.json");equal(ao.value,assets,standPath+": assets differ from publication.json");
 const src=assignment(app,/(?:const\s+|,)([\w$]+)=\{inventory:\{id:"IM67017864",/g);
 const refs={[src.name]:src.value},r=src.value;
 const timeline=assignment(app,/(?:const\s+|,)([\w$]+)=\[\{id:"prototype",title:/g,refs).value;
 const power=assignment(app,/(?:const\s+|,)([\w$]+)=\{fr:\{title:"De l’accumulateur au filament",/g).value;
 const scan=assignment(app,/(?:const\s+|,)([\w$]+)=\{fr:\{object:"Surfaces photographiées",/g,refs).value;
 const scanTitle=assignment(app,/(?:const\s+|,)([\w$]+)=\{fr:"Comment l’instrument a été numérisé",/g).value;
 const story=assignment(app,/(?:const\s+|,)([\w$]+)=\{fr:\{title:"Du magnétisme à la mesure des hautes températures",/g).value;
 const storySources=assignment(app,/(?:const\s+|,)([\w$]+)=\{inventory:\{href:"https:\/\/pop\.culture\.gouv\.fr\/notice\/palissy\/IM67017781",/g).value;
 const legend=one([...app.matchAll(/className:"ribaud-timeline",children:\[[\s\S]*?children:\w+\?("(?:\\.|[^"\\])*"):("(?:\\.|[^"\\])*")\}\),[\s\S]*?children:\w+\?("(?:\\.|[^"\\])*"):("(?:\\.|[^"\\])*")\}\)/g)],"timeline legend");
 const timelineHead={fr:[JSON.parse(legend[1]),JSON.parse(legend[3])],en:[JSON.parse(legend[2]),JSON.parse(legend[4])]};
 const report={revision:project.revision,scenes:scenes.length,pages:pages.length,htmlVersions:0,htmlCartels:0,htmlTextFields:0,htmlSourceSets:0,mediaSets:0,complementBlocks:0,timelineEvents:0,storySteps:0,powerSteps:0,scanFields:0};
 for(const file of ["index.html","lecture.html"]){
  const html=read(file);report.htmlVersions++;
  const langBlocks=elements(html,"div",a=>cls(a,"archive-language"));
  equal(langBlocks.map(x=>x.a.lang),["fr","en"],file+": language blocks");
  for(const {a:{lang},inner:section} of langBlocks){
   const label=file+"/"+lang;
   const articles=elements(section,"article",a=>cls(a,"archive-page"));
   equal(articles.map(x=>x.a["data-page"]),pages.map(x=>x.p.id),label+": cartel IDs/order");
   const sceneBlocks=elements(section,"section",a=>cls(a,"archive-scene"));
   equal(sceneBlocks.map(x=>heading(x.inner)),scenes.map(sc=>norm(sc.title[lang])),label+": scene titles/order");
   for(let i=0;i<pages.length;i++){
    const {p,sc}=pages[i],html=articles[i].inner,key=label+"/"+p.id;
    equal(heading(html),norm(p.title[lang]),key+": title");
    equal(norm(classEl(html,"p","archive-copy").inner),norm(p.body[lang]),key+": body");
    report.htmlCartels++;report.htmlTextFields+=2;
    const source=classEl(html,"div","archive-sources"),expected=(p.sources??sc.sources).filter(x=>x.url&&x.name);
    const li=elements(source.inner,"li");
    equal(li.map(x=>one(links(x.inner),key+" source link")),expected.map(x=>[x.url,norm(x.name)]),key+": sources");
    for(let n=0;n<expected.length;n++){const m=expected[n].metadata;if(!m)continue;const content=norm(li[n].inner);for(const v of [m.claim?.[lang],m.locator?.[lang],m.credit].filter(Boolean))assert(content.includes(norm(v)),key+": source metadata missing: "+v);if(m.verifiedOn)assert(li[n].inner.includes('dateTime="'+m.verifiedOn+'"')||li[n].inner.includes('datetime="'+m.verifiedOn+'"'),key+": source date");}
    report.htmlSourceSets++;
    const media=[...elements(html,"p",a=>cls(a,"archive-media")),...elements(html,"figure",a=>cls(a,"archive-media"))];
    equal(media.length,p.media.length,key+": media count");
    for(let n=0;n<p.media.length;n++){const m=p.media[n],b=media[n];assert(Object.hasOwn(assets,m.id),key+": missing asset "+m.id);const path="./"+assets[m.id];if(file==="index.html"){equal(one(links(b.inner),key+" media link")[0],path,key+": media path");assert(norm(b.inner).includes(norm(m.alt[lang])),key+": media description")}else{const img=one([...b.inner.matchAll(/<img\b[^>]*>/g)],key+" image"),at=attrs(img[0]);equal(at.src,path,key+": image path");equal(norm(at.alt??""),norm(m.alt[lang]),key+": image alt")}}
    report.mediaSets++;
   }
   const t=classEl(section,"details","ribaud-timeline");
   assert(articles.find(x=>x.a["data-page"]==="plate-2")?.inner.includes(t.raw),label+": timeline attached to wrong cartel");
   equal(norm(elements(t.inner,"summary")[0].inner),norm(timelineHead[lang][0]),label+": timeline heading");
   equal(norm(elements(t.inner,"p")[0].inner),norm(timelineHead[lang][1]),label+": timeline legend");
   const events=elements(t.inner,"li");equal(events.length,timeline.length,label+": timeline event count");
   for(let i=0;i<timeline.length;i++){const e=timeline[i],v=events[i].inner,k=label+"/timeline/"+e.id;equal(tagged(v,"strong"),norm(e.title[lang]),k+": title");equal(norm(classEl(v,"span","ribaud-timeline-label").inner),norm(e.title[lang]+" "+e.date[lang]),k+": date");equal(tagged(v,"p"),norm(e.detail[lang]),k+": detail");equal(links(v),[[e.source.url,e.source.title],...(e.estimate?[[r.monsPyrometer,"MUMONS"]]:[])],k+": sources");const mark=classEl(v,"span","ribaud-timeline-mark");equal(mark.a["data-kind"],e.dating.kind,k+": dating kind");equal(mark.a["data-estimate"]==="true",Boolean(e.estimate),k+": estimate marker");report.timelineEvents++}
   report.complementBlocks++;
   const p=classEl(section,"section","power-diagram"),pw=power[lang];
   assert(articles.find(x=>x.a["data-page"]==="stand-2")?.inner.includes(p.raw),label+": power block attached to wrong cartel");
   equal(heading(p.inner),norm(pw.title),label+": power title");equal(texts(p.inner,"p"),[pw.guide,pw.batteryText,pw.adjustmentText,pw.filamentText].map(norm),label+": power texts");equal(texts(p.inner,"summary"),[pw.battery,pw.adjustment,pw.filament].map(norm),label+": power step titles");equal(links(p.inner),[[r.instructions+"#page=4",pw.reference]],label+": power reference");report.powerSteps+=3;report.complementBlocks++;
   const st=classEl(section,"div","strasbourg-story"),so=story[lang],outer=one(elements(section,"details",a=>cls(a,"archive-scene")).filter(x=>x.inner.includes(st.raw)),label+": story wrapper");
   equal(norm(elements(outer.inner,"summary")[0].inner),norm(so.short),label+": story summary");
   equal(heading(st.inner),norm(so.title),label+": story title");equal(norm(classEl(st.inner,"p","strasbourg-period").inner),norm(so.period),label+": story period");equal(norm(classEl(st.inner,"p","strasbourg-scope").inner),norm(so.scope),label+": story scope");
   equal(elements(classEl(st.inner,"ol","strasbourg-steps").inner,"li").map(x=>[tagged(x.inner,"strong"),tagged(x.inner,"p")]),so.steps.map(x=>x.map(norm)),label+": story steps");equal(tagged(classEl(st.inner,"details","oral-sources").inner,"summary"),norm(so.sources),label+": story source heading");equal(links(st.inner),["inventory","kastler","museum","instrument"].map(k=>[storySources[k].href,norm(storySources[k].title[lang])]),label+": story references");report.storySteps+=so.steps.length;report.complementBlocks++;
   const sp=classEl(section,"section","scan-provenance"),sv=scan[lang];
   equal(heading(sp.inner),norm(scanTitle[lang]),label+": scan title");equal(texts(sp.inner,"dt"),[sv.object,sv.treatment,sv.limits].map(norm),label+": scan terms");equal(texts(sp.inner,"dd"),[sv.capture,sv.changes,sv.uncertainty].map(norm),label+": scan explanations");equal(links(sp.inner),[[r.inventory.url,sv.record],[r.photograph.url,sv.photograph]],label+": scan links");equal(texts(sp.inner,"p"),[norm(sv.rights),norm(sv.consulted+" "+sv.date+".")],label+": scan rights/date");report.scanFields+=3;report.complementBlocks++;
  }
 }
 return report
}

function selfTest(read){
 const {entry,stand}=bundlePaths(read),idx=read("index.html"),lect=read("lecture.html");
 const first=one(elements(idx,"div",a=>cls(a,"archive-language")&&a.lang==="fr"),"FR test block"),en=one(elements(lect,"div",a=>cls(a,"archive-language")&&a.lang==="en"),"EN test block");
 const ar=elements(first.inner,"article",a=>cls(a,"archive-page")),enAr=elements(en.inner,"article",a=>cls(a,"archive-page"));assert(ar.length>=2&&enAr.length>=1,"Not enough test pages");
 const mutate=(raw,tag,filter=()=>true)=>{const e=elements(raw,tag,filter)[0];assert(e,"No test element "+tag);return raw.replace(e.raw,e.raw.replace(e.inner,e.inner+" [MUTATION]"))};
 const pub=JSON.parse(read("publication.json"));const bad=JSON.parse(read("publication.json"));bad.project.revision=pub.project.revision+1;
 const firstSource=classEl(ar[0].inner,"div","archive-sources");
 const tl=classEl(first.inner,"details","ribaud-timeline"),power=classEl(first.inner,"section","power-diagram"),story=classEl(first.inner,"div","strasbourg-story"),scan=classEl(first.inner,"section","scan-provenance");
 const po=assignment(read(stand),/(?:const\s+|,)([\w$]+)=\{id:"ribaud-196",/g);
 const jsBody=JSON.stringify(po.value.scenes[0].pages[0].body.en);
 const cases=[
 ["French cartel body","index.html",idx.replace(ar[0].raw,mutate(ar[0].raw,"p",a=>cls(a,"archive-copy")))],
 ["English cartel title","lecture.html",lect.replace(enAr[0].raw,enAr[0].raw.replace(/(<h[234]\b[^>]*>)([\s\S]*?)(<\/h[234]>)/,"$1$2 [MUTATION]$3"))],
 ["Duplicate cartel ID","index.html",idx.replace(ar[1].raw,ar[1].raw.replace('data-page="'+ar[1].a["data-page"]+'"','data-page="'+ar[0].a["data-page"]+'"'))],
 ["Missing cartel","index.html",idx.replace(ar[0].raw,"")],
 ["Standalone body",stand,read(stand).replace(jsBody,JSON.stringify(po.value.scenes[0].pages[0].body.en+" [MUTATION]"))],
 ["Publication revision","publication.json",JSON.stringify(bad)],
 ["Source label","index.html",idx.replace(firstSource.raw,mutate(firstSource.raw,"a"))],
 ["Media path","lecture.html",lect.replace(/(<img\b[^>]*src="\.\/media\/)[^"]+(")/,"$1nonexistent-mutation.png$2")],
 ["Timeline detail","index.html",idx.replace(tl.raw,mutate(tl.raw,"p"))],
 ["Timeline estimate","index.html",idx.replace(tl.raw,tl.raw.replace('data-kind="period" data-estimate="true"','data-kind="period" data-estimate="false"'))],
 ["Power explanation","index.html",idx.replace(power.raw,mutate(power.raw,"p"))],
 ["Strasbourg story","index.html",idx.replace(story.raw,mutate(story.raw,"p",a=>cls(a,"strasbourg-scope")))],
 ["Scan provenance","index.html",idx.replace(scan.raw,mutate(scan.raw,"dd"))],
 ["Missing pedagogical block","index.html",idx.replace(power.raw,"")],
 ["Compiled timeline",entry,read(entry).replace(/(id:"production",title:\{fr:")(.*?)(")/,"$1$2 [MUTATION]$3")]
 ];
 return cases.map(([name,path,changed])=>{assert(changed!==read(path),"Self-test fixture no longer matches: "+name);let error;try{audit(p=>p===path?changed:read(p))}catch(e){error=e.message}assert(error,"Undetected mutation: "+name);return{name,detected:error}})
}

const root=resolve(process.argv[2]??'.');
const read=p=>{const target=resolve(root,p),rel=relative(root,target);assert(!isAbsolute(rel)&&rel!=='..'&&!rel.startsWith('..'+sep),'Path outside artifact: '+p);return readFileSync(target,'utf8')};
try {
 const report=audit(read); console.log('PASS editorial synchronization',JSON.stringify(report));
 if(process.argv.includes('--self-test')) {const tests=selfTest(read); for(const t of tests)console.log('PASS mutation rejected:',t.name,'—',t.detected); console.log('PASS negative tests:',tests.length);}
} catch(e) {console.error('FAIL editorial synchronization:',e.message);process.exitCode=1;}
