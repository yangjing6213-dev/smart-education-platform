import {createHash,createCipheriv,createDecipheriv,hkdfSync,randomBytes} from "node:crypto";
import {crc32} from "node:zlib";
export const MAX_CAMPUS_MEDIA_BYTES=5*1024*1024;
type MediaScope={tenantId:string;campusId:string;fileId:string};
type Mime="image/png"|"image/jpeg"|"image/webp"|"application/pdf";
const sha=(b:Uint8Array)=>createHash("sha256").update(b).digest("hex");
function invalid():never{throw Object.assign(new Error("Media content is invalid."),{statusCode:400,code:"INVALID_MEDIA"});}
function dimensions(w:number,h:number){if(w<1||h<1||w>6000||h>6000||w*h>16000000)invalid();}
function png(b:Buffer){
 if(b.length<57||!b.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])))invalid();
 let at=8,header=false,pixels=false,end=false;
 while(at<b.length){
  if(at+12>b.length)invalid();const size=b.readUInt32BE(at),next=at+size+12;if(next>b.length)invalid();
  const name=b.toString("ascii",at+4,at+8);if(!/^[A-Za-z]{4}$/u.test(name)||crc32(b.subarray(at+4,next-4))!==b.readUInt32BE(next-4))invalid();
  if(!header&&name!=="IHDR")invalid();
  if(name==="IHDR"){
   if(header||size!==13)invalid();dimensions(b.readUInt32BE(at+8),b.readUInt32BE(at+12));
   const color=b[at+17]!,depth=b[at+16]!,allowed:Record<number,number[]>={0:[1,2,4,8,16],2:[8,16],3:[1,2,4,8],4:[8,16],6:[8,16]};
   if(!allowed[color]?.includes(depth)||b[at+18]!==0||b[at+19]!==0||![0,1].includes(b[at+20]!))invalid();header=true;
  }else if(name==="IDAT"){if(!size)invalid();pixels=true;}
  else if(name==="IEND"){if(size!==0||!pixels||next!==b.length)invalid();end=true;}
  at=next;
 }
 if(!end)invalid();
}
function jpeg(b:Buffer){
 if(b.length<20||b.readUInt16BE(0)!==0xffd8||b.readUInt16BE(b.length-2)!==0xffd9)invalid();
 let at=2,frame=false,scan=false;
 while(at<b.length-2){
  if(b[at++]!==0xff)invalid();while(b[at]===0xff)at++;
  const marker=b[at++];if(marker===undefined||marker===0||marker===0xd8||marker===0xd9)invalid();
  if(marker===1||(marker>=0xd0&&marker<=0xd7))continue;
  if(at+2>b.length)invalid();const length=b.readUInt16BE(at);if(length<2||at+length>b.length-2)invalid();
  if([0xc0,0xc1,0xc2,0xc3,0xc5,0xc6,0xc7,0xc9,0xca,0xcb,0xcd,0xce,0xcf].includes(marker)){
   if(frame||length<8)invalid();dimensions(b.readUInt16BE(at+5),b.readUInt16BE(at+3));
   const components=b[at+7]!;if(components<1||components>4||length!==8+3*components)invalid();frame=true;
  }
  at+=length;if(marker===0xda){scan=true;break;}
 }
 if(!frame||!scan||at>=b.length-2)invalid();
}
function webp(b:Buffer){
 if(b.length<30||b.toString("ascii",0,4)!=="RIFF"||b.toString("ascii",8,12)!=="WEBP"||b.readUInt32LE(4)!==b.length-8)invalid();
 let at=12,frame=false;
 while(at<b.length){
  if(at+8>b.length)invalid();const name=b.toString("ascii",at,at+4),size=b.readUInt32LE(at+4),next=at+8+size+(size%2);if(next>b.length)invalid();
  if(name==="VP8X"){
   if(size!==10)invalid();dimensions(b.readUIntLE(at+12,3)+1,b.readUIntLE(at+15,3)+1);
   // Animated images have additional resource and moderation semantics; this upload is still-image only.
   if((b[at+8]!&2)!==0)invalid();
  }else if(name==="VP8 "){
   if(frame||size<10||b[at+11]!==0x9d||b[at+12]!==1||b[at+13]!==0x2a)invalid();dimensions(b.readUInt16LE(at+14)&0x3fff,b.readUInt16LE(at+16)&0x3fff);frame=true;
  }else if(name==="VP8L"){
   if(frame||size<5||b[at+8]!==0x2f)invalid();const bits=b.readUInt32LE(at+9);dimensions((bits&0x3fff)+1,((bits>>>14)&0x3fff)+1);frame=true;
  }
  at=next;
 }
 if(!frame)invalid();
}
export function inspectCampusMedia(mime:string,data:Uint8Array):{mime:Mime;sizeBytes:number;checksum:string}{
 if(data.byteLength<1||data.byteLength>MAX_CAMPUS_MEDIA_BYTES)invalid();const b=Buffer.from(data);
 if(mime==="image/png")png(b);
 else if(mime==="image/jpeg")jpeg(b);
 else if(mime==="image/webp")webp(b);
 else if(mime==="application/pdf"){
  if(b.length<20||!/^%PDF-(1\.[0-7]|2\.0)[\r\n]/u.test(b.toString("ascii",0,12))||!/%%EOF[\t\n\r ]*$/u.test(b.toString("ascii",Math.max(0,b.length-128))))invalid();
 }else invalid();
 return {mime,sizeBytes:b.length,checksum:sha(b)};
}
function aad(s:MediaScope,checksum:string){
 const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/iu;
 if(![s.tenantId,s.campusId,s.fileId].every(v=>uuid.test(v))||!/^[a-f0-9]{64}$/u.test(checksum))throw new Error("Media data is unavailable.");
 return Buffer.from(JSON.stringify(["campus-media-v1",s.tenantId.toLowerCase(),s.campusId.toLowerCase(),s.fileId.toLowerCase(),checksum]));
}
export class PrivateCampusMedia {
 #key:Buffer;
 constructor(master:Uint8Array){
  if(master.byteLength!==32)throw new Error("Media encryption configuration is unavailable.");
  this.#key=Buffer.from(hkdfSync("sha256",master,Buffer.from("tongxin-media-key-v1"),Buffer.from("campus-media-v1"),32));
 }
 seal(data:Uint8Array,scope:MediaScope,checksum:string):Buffer{
  if(data.byteLength<1||data.byteLength>MAX_CAMPUS_MEDIA_BYTES||sha(data)!==checksum)throw new Error("Media data is unavailable.");
  const nonce=randomBytes(12),cipher=createCipheriv("aes-256-gcm",this.#key,nonce);cipher.setAAD(aad(scope,checksum));
  const payload=Buffer.concat([cipher.update(data),cipher.final()]);return Buffer.concat([Buffer.from([1]),nonce,cipher.getAuthTag(),payload]);
 }
 open(payload:Uint8Array,scope:MediaScope,checksum:string):Buffer{
  try{
   const b=Buffer.from(payload);if(b.length<30||b.length>MAX_CAMPUS_MEDIA_BYTES+29||b[0]!==1)throw new Error();
   const decipher=createDecipheriv("aes-256-gcm",this.#key,b.subarray(1,13));decipher.setAAD(aad(scope,checksum));decipher.setAuthTag(b.subarray(13,29));
   const data=Buffer.concat([decipher.update(b.subarray(29)),decipher.final()]);if(sha(data)!==checksum)throw new Error();return data;
  }catch{throw new Error("Media data is unavailable.");}
 }
}
