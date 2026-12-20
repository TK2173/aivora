const http=require("http"),fs=require("fs"),path=require("path"),crypto=require("crypto");
const TEMPLATES=require("./templates");
try{for(const l of fs.readFileSync(path.join(_dirname,".env"),"utf8").split("\n")){const m=l.match(/^\s*([A-Z]+)\s*=\s*(.)\s$/);if(m&&!process.env[m[1]])process.env[m[1]]=m[2];}}catch{}
const PORT=process.env.PORT||3000,DB=path.join(__dirname,"data","projects.json"),MODEL="claude-sonnet-5-5";
const load=()=>{try{return JSON.parse(fs.readFileSync(DB,"utf8"))}catch{return[]}};
const save=p=>{fs.writeFileSync(DB+".tmp",JSON.stringify(p));fs.renameSync(DB+".tmp",DB)};
const json=(res,c,o)=>{res.writeHead(c,{"content-type":"application/json"});res.end(JSON.stringify(o))};
const body=req=>new Promise(r=>{let b="";req.on("data",d=>{b+=d;if(b.length>1e6)req.destroy()});req.on("end",()=>{try{r(JSON.parse(b||"{}"))}catch{r({})}})});

async function ai(system,user,max){
const r=await fetch("https://api.anthropic.com/v1/messages",{method:"POST",
headers:{"content-type":"application/json","x-api-key":process.env.ANTHROPIC_API_KEY,"anthropic-version":"2023-06-01"},
body:JSON.stringify({model:MODEL,max_tokens:max,system,messages:[{role:"user",content:user}]})});
const d=await r.json();
if(!r.ok)throw new Error((d.error&&d.error.message)||("HTTP "+r.status));
return d.content.filter(c=>c.type==="text").map(c=>c.text).join("");
}
function check(html){
const issues=[];
if(!/<!doctype html>/i.test(html))issues.push("нет <!doctype html>");
if(!/</html>\s*$/i.test(html.trim()))issues.push("документ не закрыт (возможно, обрезан)");
if(/<script[^>]+src=["']https?:/i.test(html))issues.push("внешние скрипты не допускаются");
if(!/name=["']viewport["']/i.test(html))issues.push("нет meta viewport");
return issues;
}
async function generate(req,res){
const {prompt}=await body(req);
if(!prompt||prompt.trim().length<10)return json(res,400,{error:"Запрос слишком короткий"});
res.writeHead(200,{"content-type":"application/x-ndjson","cache-control":"no-cache"});
const ev=o=>res.write(JSON.stringify(o)+"\n");
if(!process.env.ANTHROPIC_API_KEY){ev({type:"error",message:"Не задан ANTHROPIC_API_KEY. Добавьте ключ в файл .env и перезапустите сервер."});return res.end();}
try{
ev({type:"stage",id:"analyze",state:"running"});
const plan=await ai("Ты продуктовый архитектор. Ответь кратким планом на русском (до 200 слов): аудитория, задача, разделы/экраны, ключевые функции, стиль. Без вступлений.",prompt,700);
ev({type:"stage",id:"analyze",state:"done"});
ev({type:"stage",id:"build",state:"running"});
let html=await ai("Ты senior фронтенд-разработчик. Верни ТОЛЬКО один полный самодостаточный HTML-файл (inline CSS и JS, без внешних скриптов и картинок по URL, с meta viewport, адаптивный, интерактивные элементы должны работать). Без markdown-ограждений. Текст интерфейса на языке запроса.","Запрос пользователя:\n"+prompt+"\n\nПлан:\n"+plan,16000);
if(i<0)return json(res,404,{error:"Не найден"});
if(req.method==="DELETE"){all.splice(i,1);save(all);return json(res,200,{ok:true})}
return json(res,200,all[i]);}
const f=path.join(__dirname,"public",p==="/"?"index.html":path.normalize(p).replace(/^(..[/\])+/,""));
fs.readFile(f,(e,d)=>{if(e){res.writeHead(404);return res.end("Not found")}
res.writeHead(200,{"content-type":f.endsWith(".html")?"text/html; charset=utf-8":"text/plain"});res.end(d)});
}).listen(PORT,()=>console.log("AIVORA: http://localhost:"+PORT));html=html.replace(/^(?:html)?\s*/i,"").replace(/\s*$/,"").trim();
ev({type:"stage",id:"build",state:"done"});
ev({type:"stage",id:"check",state:"running"});
const issues=check(html);
ev({type:"stage",id:"check",state:issues.length?"warn":"done",issues});
ev({type:"stage",id:"save",state:"running"});
const all=load(),p={id:crypto.randomUUID(),title:prompt.slice(0,60),prompt,plan,created:new Date().toISOString(),versions:[{n:1,created:new Date().toISOString(),html}]};
all.unshift(p);save(all);
ev({type:"stage",id:"save",state:"done"});
ev({type:"result",id:p.id});
}catch(e){ev({type:"error",message:"Ошибка генерации: "+e.message})}
res.end();
}
http.createServer(async(req,res)=>{
const u=new URL(req.url,"http://x"),p=u.pathname;
if(p==="/api/config")return json(res,200,{aiConfigured:!!process.env.ANTHROPIC_API_KEY,model:MODEL});
if(p==="/api/templates")return json(res,200,TEMPLATES);
if(p==="/api/generate"&&req.method==="POST")return generate(req,res);
if(p==="/api/projects")return json(res,200,load().map(({id,title,created,versions})=>({id,title,created,versions:versions.length})));
let m=p.match(/^/api/projects/([\w-]+)$/);
if(m){const all=load(),i=all.findIndex(x=>x.id===m[1]);
