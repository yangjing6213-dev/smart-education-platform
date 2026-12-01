import assert from "node:assert/strict";
import test from "node:test";
import {randomBytes,createHash,randomUUID} from "node:crypto";
import {crc32,deflateSync} from "node:zlib";
import {PrivateCampusMedia,inspectCampusMedia,MAX_CAMPUS_MEDIA_BYTES} from "../src/modules/campus-content/private-media.js";
function png(width=1,height=1){
 const chunk=(name:string,body:Buffer)=>{const type=Buffer.from(name),size=Buffer.alloc(4),checksum=Buffer.alloc(4);size.writeUInt32BE(body.length);checksum.writeUInt32BE(crc32(Buffer.concat([type,body])));return Buffer.concat([size,type,body,checksum]);};
 const header=Buffer.alloc(13);header.writeUInt32BE(width);header.writeUInt32BE(height,4);header[8]=8;header[9]=6;
 return Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),chunk("IHDR",header),chunk("IDAT",deflateSync(Buffer.from([0,12,34,56,255]))),chunk("IEND",Buffer.alloc(0))]);
}
test("media validation derives real byte count/hash and rejects mismatches, oversized or malformed content",()=>{
 const jpeg=Buffer.from("/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/2wBDAQkJCQwLDBgNDRgyIRwhMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjL/wAARCAADAAIDASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/8QAHwEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAECAxEEBSExBhJBUQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYGRomJygpKjU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6goOEhYaHiImKkpOUlZaXmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna4uPk5ebn6Onq8vP09fb3+Pn6/9oADAMBAAIRAxEAPwDx2iiiu04z/9k=","base64");assert.equal(inspectCampusMedia("image/jpeg",jpeg).sizeBytes,jpeg.length);
 const webp=Buffer.from("UklGRjAAAABXRUJQVlA4ICQAAABQAQCdASoCAAMAAUAmJQBOgC6gAP77LkvF3YjjJ4dVU9ffoAA=","base64");assert.equal(inspectCampusMedia("image/webp",webp).sizeBytes,webp.length);
 const bytes=png(),value=inspectCampusMedia("image/png",bytes);assert.equal(value.sizeBytes,bytes.length);assert.equal(value.checksum,createHash("sha256").update(bytes).digest("hex"));assert.equal(value.mime,"image/png");
 const pdf=Buffer.from("%PDF-1.7\n1 0 obj\n<<>>\nendobj\n%%EOF\n");assert.equal(inspectCampusMedia("application/pdf",pdf).mime,"application/pdf");
 for(const [mime,data] of [["image/svg+xml",Buffer.from('<svg onload="bad()"/>')],["image/jpeg",bytes],["image/png",png(6001,1)],["image/png",png(5000,5000)],["image/png",bytes.subarray(0,bytes.length-1)],["application/pdf",Buffer.from("<html>not a pdf</html>")]] as const)assert.throws(()=>inspectCampusMedia(mime,data));
 const corrupt=Buffer.from(bytes);corrupt[corrupt.length-6]=corrupt[corrupt.length-6]!^1;assert.throws(()=>inspectCampusMedia("image/png",corrupt));assert.throws(()=>inspectCampusMedia("image/png",Buffer.alloc(MAX_CAMPUS_MEDIA_BYTES+1)));
});
test("media ciphertext uses a separate derived key, randomized nonce and exact scoped integrity",()=>{
 const master=randomBytes(32),codec=new PrivateCampusMedia(master),data=Buffer.from("synthetic-private-document-no-real-data"),scope={tenantId:randomUUID(),campusId:randomUUID(),fileId:randomUUID()},checksum=createHash("sha256").update(data).digest("hex");
 const encrypted=codec.seal(data,scope,checksum),again=codec.seal(data,scope,checksum);assert(!encrypted.equals(again));assert(!encrypted.includes(data));assert(!JSON.stringify(codec).includes(master.toString("hex")));assert.deepEqual(codec.open(encrypted,scope,checksum),data);
 for(const change of [{tenantId:randomUUID()},{campusId:randomUUID()},{fileId:randomUUID()}])assert.throws(()=>codec.open(encrypted,{...scope,...change},checksum));
 assert.throws(()=>codec.open(encrypted,scope,"a".repeat(64)));assert.throws(()=>new PrivateCampusMedia(randomBytes(32)).open(encrypted,scope,checksum));assert.throws(()=>new PrivateCampusMedia(randomBytes(31)));
 const corrupt=Buffer.from(encrypted);corrupt[corrupt.length-1]=corrupt[corrupt.length-1]!^1;assert.throws(()=>codec.open(corrupt,scope,checksum));assert.throws(()=>codec.open(encrypted.subarray(0,15),scope,checksum));
});


test("media AAD uses canonical UUID identity regardless of path letter case",()=>{
 const key=new PrivateCampusMedia(randomBytes(32)),bytes=png(),checksum=createHash("sha256").update(bytes).digest("hex");
 const lower={tenantId:randomUUID(),campusId:randomUUID(),fileId:randomUUID()};
 const upper={tenantId:lower.tenantId.toUpperCase(),campusId:lower.campusId.toUpperCase(),fileId:lower.fileId.toUpperCase()};
 const sealed=key.seal(bytes,upper,checksum);assert.deepEqual(key.open(sealed,lower,checksum),bytes);
});
