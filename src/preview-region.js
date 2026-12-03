// Bind editor-drawn rectangles to the exact JPEG the editor saw.
export async function archivePreviewDigest(source){
 if(typeof source!=='string'||!source.startsWith('data:image/jpeg;base64,')||!globalThis.crypto?.subtle)return null;
 try{
  const bytes=Uint8Array.from(atob(source.slice('data:image/jpeg;base64,'.length)),c=>c.charCodeAt(0));
  const hash=await globalThis.crypto.subtle.digest('SHA-256',bytes);
  return Array.from(new Uint8Array(hash),b=>b.toString(16).padStart(2,'0')).join('');
 }catch{return null;}
}
