// IBAV Studio 1.2 — mantenha VideoLinks.gs e o serviço avançado Sheets.
function digest_(value) {
  return Utilities.base64EncodeWebSafe(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256,value,Utilities.Charset.UTF_8));
}
// Execute manualmente pelo editor depois de criar ADMIN_PASSWORD_SETUP nas propriedades.
function configurarSenhaOficial() {
  const props=PropertiesService.getScriptProperties();
  const lock=LockService.getScriptLock(); lock.waitLock(15000);
  try {
    const password=props.getProperty('ADMIN_PASSWORD_SETUP');
    if(!password || password.length<20 || password.length>256) throw Error('Use uma senha forte de 20 a 256 caracteres, preferencialmente aleatória.');
    const salt=Utilities.getUuid()+Utilities.getUuid();
    props.setProperties({ADMIN_PASSWORD_SALT:salt,ADMIN_PASSWORD_HASH:digest_(salt+'\n'+password),ADMIN_FAILURES:'0',ADMIN_BLOCK_UNTIL:'0',ENABLE_WRITE:'false'});
    props.deleteProperty('ADMIN_PASSWORD_SETUP');
    console.log('Senha configurada. Escrita desativada até os testes.');
  } finally {lock.releaseLock();}
}
function equal_(a,b){let diff=a.length^b.length;for(let i=0;i<Math.max(a.length,b.length);i++)diff|=(a.charCodeAt(i)||0)^(b.charCodeAt(i)||0);return diff===0;}
// Chamado somente dentro do lock global; bloqueio persistente, inclusive entre dispositivos.
function authorizeWrite_(props,password,username){
  if(props.getProperty('ENABLE_WRITE')!=='true')throw Error('Escrita no repertório desativada');
  const allowed=props.getProperty('ADMIN_USERNAME')||'staelrichard';
  if(username!==allowed)throw Error('Somente o responsável pode publicar no repertório oficial');
  const salt=props.getProperty('ADMIN_PASSWORD_SALT'), hash=props.getProperty('ADMIN_PASSWORD_HASH');
  if(!salt||!hash)throw Error('Senha oficial ainda não configurada');
  const now=Date.now(), until=Number(props.getProperty('ADMIN_BLOCK_UNTIL')||0);
  if(until>now)throw Error('Autorização temporariamente bloqueada. Tente novamente em 15 minutos.');
  let failures=until?0:Number(props.getProperty('ADMIN_FAILURES')||0);
  if(typeof password!=='string'||password.length>256||!equal_(digest_(salt+'\n'+password),hash)){
    failures++;props.setProperties({ADMIN_FAILURES:String(failures),ADMIN_BLOCK_UNTIL:String(failures>=5?now+900000:0)});throw Error('Senha de autorização incorreta');
  }
  props.setProperties({ADMIN_FAILURES:'0',ADMIN_BLOCK_UNTIL:'0'});
}
function doPost(e) {
  try {
    const p=JSON.parse(e.postData.contents), props=PropertiesService.getScriptProperties();
    if(!['list','update'].includes(p.action)||typeof p.token!=='string')throw Error('Operação inválida');
    const key=props.getProperty('FIREBASE_API_KEY');
    const r=UrlFetchApp.fetch('https://identitytoolkit.googleapis.com/v1/accounts:lookup?key='+encodeURIComponent(key),{method:'post',contentType:'application/json',payload:JSON.stringify({idToken:p.token}),muteHttpExceptions:true});
    const u=JSON.parse(r.getContentText()).users?.[0];
    if(!u || u.disabled) throw Error('Acesso negado');
    const root='https://firestore.googleapis.com/v1/projects/ibav-studio/databases/(default)/documents/';
    const read=path=>{const res=UrlFetchApp.fetch(root+path,{headers:{Authorization:'Bearer '+p.token},muteHttpExceptions:true});if(res.getResponseCode()!==200)throw Error('Integrante não autorizado ou inativo');return JSON.parse(res.getContentText()).fields;};
    const username=read('studioMembers/'+encodeURIComponent(u.localId)).username.stringValue;
    if(!/^[a-z0-9._-]+$/.test(username)||read('members/'+encodeURIComponent(username)).active.booleanValue!==true)throw Error('Integrante inativo');
    const lock=LockService.getScriptLock();lock.waitLock(15000);
    try {
      if(p.action==='update')authorizeWrite_(props,p.password,username);
      const book=SpreadsheetApp.openById(props.getProperty('MUSIC_SHEET_ID')), sh=book.getSheetByName(props.getProperty('MUSIC_TAB'));
      const map=JSON.parse(props.getProperty('COLUMN_MAP')), rows=sh.getDataRange().getDisplayValues(), headers=rows.shift(), idx={};
      const normalize=v=>String(v).normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().toUpperCase();
      map.usualKey='TOM USUAL';map.notes=map.notes||'OBSERVAÇÕES';
      Object.keys(map).forEach(k=>{const i=headers.findIndex(h=>normalize(h)===normalize(map[k]));if(i>=0)idx[k]=i;});
      ['id','title','body','key'].forEach(k=>{if(idx[k]===undefined)throw Error('Mapeamento obrigatório: '+k)});
      const version=(body,key)=>Utilities.base64EncodeWebSafe(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256,JSON.stringify([body,key])));
      const videoLinks=p.action==='list'&&idx.video!==undefined?studioVideoLinks_(sh,idx.video+1,rows.length):[];
      const songs=rows.map((row,i)=>{const s={};Object.keys(idx).forEach(k=>s[k]=row[idx[k]]);if(p.action==='list'&&idx.video!==undefined)s.video=videoLinks[i]||'';s.sourceVersion=version(s.body,s.key);return s;});
      const ids=songs.filter(s=>s.title).map(s=>s.id);if(ids.some(x=>!x)||new Set(ids).size!==ids.length)throw Error('IDs vazios ou duplicados no repertório');
      if(p.action==='list')return output_({ok:true,data:songs.filter(s=>s.title)});
      const i=songs.findIndex(s=>s.id===p.id&&s.title);if(i<0)throw Error('Música não encontrada');
      if(songs[i].sourceVersion!==p.expected)throw Error('O repertório mudou desde a importação. Crie novo ensaio com a versão atual.');
      if(typeof p.body!=='string'||typeof p.key!=='string'||p.body.length>49000||p.key.length>30||!p.key.trim())throw Error('Dados inválidos');
      const old=songs[i], logName='STUDIO_AUDITORIA';if(sh.getName()===logName)throw Error('Aba de repertório inválida');
      let audit=book.getSheetByName(logName);if(!audit){audit=book.insertSheet(logName);audit.appendRow(['Data','Usuário','UID','ID música','Título','Cifra anterior','Tom anterior','Cifra nova','Tom novo','Estado']);}
      const literal=x=>SpreadsheetApp.newRichTextValue().setText(String(x??'')).build();
      const row=audit.getLastRow()+1;
      audit.getRange(row,1,1,10).setRichTextValues([[new Date().toISOString(),username,u.localId,p.id,old.title,old.body,old.key,p.body,p.key,'PENDENTE'].map(literal)]);
      SpreadsheetApp.flush();
      // Escrita em lote numa única requisição para as duas células (texto literal).
      const request=(col,value)=>({updateCells:{range:{sheetId:sh.getSheetId(),startRowIndex:i+1,endRowIndex:i+2,startColumnIndex:col,endColumnIndex:col+1},rows:[{values:[{userEnteredValue:{stringValue:value}}]}],fields:'userEnteredValue'}});
      Sheets.Spreadsheets.batchUpdate({requests:[request(idx.body,p.body),request(idx.key,p.key)]},book.getId());
      try{audit.getRange(row,10).setValue('CONCLUÍDO');SpreadsheetApp.flush();}catch(err){console.warn('Não foi possível atualizar estado da auditoria');}
      return output_({ok:true,data:{sourceVersion:version(p.body,p.key)}});
    }finally{lock.releaseLock()}
  }catch(err){return output_({ok:false,error:String(err.message||err)})}
}
function output_(obj){return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON)}
