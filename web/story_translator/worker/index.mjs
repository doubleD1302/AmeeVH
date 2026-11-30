import { handleCollaboration, overlayChapter, moderatorOrAdminActor } from './collaboration.mjs';
import { getGlossary, getMerge, getChapterReferences } from './sheets-source.mjs';
import { mergeGlossary, upsertGlossaryTermManual } from './glossary-sync.mjs';
const GAS = 'https://script.google.com/macros/s/AKfycbwhB90dQ5YL27wBkeXeQIoI18TZO3KXXhgwdb0iG96rqwBQUfk7ztZwGjdG_tEwElDhFw/exec';
const headers={'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'};
const json=(body,status=200)=>new Response(JSON.stringify(body),{status,headers});
async function assetJSON(env, request, path){const response=await env.ASSETS.fetch(new Request(new URL(path,request.url)));if(!response.ok)throw Error('Không tìm thấy dữ liệu.');return response.json();}
async function pageAsset(env,request){
    const response=await env.ASSETS.fetch(request);
    const pageHeaders=new Headers(response.headers);
    pageHeaders.set('Cache-Control','no-store, max-age=0');
    pageHeaders.set('X-TramVH-Page','current');
    return new Response(response.body,{status:response.status,statusText:response.statusText,headers:pageHeaders});
}
async function chapter(env,request,id){
    const chapters=await assetJSON(env,request,'/data/chapters.json');
    if(!chapters.some(c=>c.id===id))throw Error('Chương không hợp lệ.');
    const data=await assetJSON(env,request,'/data/chapters/'+encodeURIComponent(id)+'.json');
    const live=await overlayChapter(data,env);
    try{return await getChapterReferences(live);}catch{return {...live,sheet_sync:{status:'unavailable',matched:0}};}
}
export default {
 async fetch(request,env){
    const url=new URL(request.url),path=url.pathname;
    if(!path.startsWith('/api/'))return (path==='/'||path==='/index.html')?pageAsset(env,request):env.ASSETS.fetch(request);
    try{
        const origin=request.headers.get('Origin');
        if(request.method!=='GET'&&origin&&origin!==url.origin)return json({success:false,error:'Yêu cầu khác nguồn bị từ chối.'},403);
        if(path.startsWith('/api/collab/')||path.startsWith('/api/admin/'))return await handleCollaboration(request,env);
        if(path==='/api/save_line')return json({success:false,code:'upgrade_required',error:'Luồng lưu cũ đã đóng. Tải lại TramVH để gửi bản dịch có kiểm tra phiên bản.'},426);
        if((path==='/api/glossary'||path==='/api/sync_glossary')&&request.method==='GET'){
            let sheetTerms=[];
            try{ sheetTerms=await getGlossary(); }catch(_){}
            const merged=await mergeGlossary(env,request,sheetTerms);
            return json({success:true,terms:merged.terms,source:merged.source,d1_count:merged.d1_count});
        }
        if(path==='/api/glossary_history'&&request.method==='GET'){
            try{
                const rows=(await env.DB.prepare('SELECT id,en,old_vi,new_vi,actor,source,source_chapter_id,source_line_id,created_at FROM glossary_history ORDER BY created_at DESC LIMIT 50').all()).results||[];
                return json({success:true,items:rows});
            }catch(_){
                return json({success:true,items:[]});
            }
        }
        if(path==='/api/sheet_reference'&&request.method==='GET')return json(await getMerge(url.searchParams.get('group')));
        if(path==='/api/add_glossary_term'){
            if(request.method!=='POST')return json({success:false,code:'method_not_allowed',error:'Cần gửi bằng phương thức POST.'},405);
            const auth=await moderatorOrAdminActor(request,env);
            if(!auth.allowed)return json({success:false,code:'moderator_required',error:'Chỉ tài khoản Moderator hoặc Quản trị mới có thể đồng bộ trực tiếp lên Kho Thuật Ngữ chung.'},403);
            let body;
            try{ body=await request.json(); }catch{ return json({success:false,code:'invalid_json',error:'Dữ liệu thuật ngữ không hợp lệ.'},400); }
            try{
                const term=await upsertGlossaryTermManual(env,request,body,auth.actor);
                return json({success:true,term,message:'Đã lưu và tự động đồng bộ thuật ngữ lên TrạmVH!'});
            }catch(err){
                return json({success:false,code:'invalid_payload',error:err.message||'Không thể lưu thuật ngữ.'},err.status||400);
            }
        }
        if(path==='/api/chapter_data'&&request.method==='GET')return json({...await chapter(env,request,url.searchParams.get('id')),collaboration_available:true});
        if(path==='/api/export_chapter'&&request.method==='GET'){
            const data=await chapter(env,request,url.searchParams.get('id'));
            return new Response(JSON.stringify(data,null,2),{headers:{...headers,'Content-Disposition':'attachment; filename="TramVH-'+data.chapter_id+'.json"'}});
        }
        if(path==='/api/chapters'&&request.method==='GET'){
            const chapters=await assetJSON(env,request,'/data/chapters.json');
            const stats=(await env.DB.prepare("SELECT chapter_id,count(*) AS total_lines,sum(CASE WHEN length(trim(new_vi))>0 THEN 1 ELSE 0 END) AS translated_lines,sum(CASE WHEN status='approved' THEN 1 ELSE 0 END) AS approved_lines FROM lines GROUP BY chapter_id").all()).results || [];
            const byId=new Map(stats.map(row=>[row.chapter_id,row]));
            return json(chapters.map(item=>{const counts=byId.get(item.id);return counts?{...item,...counts,progress_pct:counts.total_lines?Math.round(counts.translated_lines*1000/counts.total_lines)/10:0}:item;}));
        }
        if(path==='/api/characters'&&request.method==='GET')return json(await assetJSON(env,request,'/data/characters.json'));
        // Preserve the existing glossary/leaderboard integration, never proxy old line saves.
        const proxy={ '/api/leaderboard':'get_leaderboard' };
        if(proxy[path]){
            const target=new URL(GAS);target.searchParams.set('action',proxy[path]);
            const options={method:'GET',redirect:'follow',signal:AbortSignal.timeout(15000)};
            const response=await fetch(target,options);if(!response.ok)throw Error('Kho thuật ngữ chưa phản hồi.');const data=await response.json();return json(data);
        }
        return json({success:false,error:'Không tìm thấy API.'},404);
    }catch(error){return json({success:false,code:'service_unavailable',error:error.message || 'Máy chủ chưa sẵn sàng.'},503);}
 }
};
