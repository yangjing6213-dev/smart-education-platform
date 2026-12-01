import assert from "node:assert/strict";
import test from "node:test";
import {loadBrandFont,OPPO_FONT_URL} from "../src/brand-font.ts";
test("Mini loads the original public OPPO font globally without shipping it in the package",async()=>{
 let seen;
 assert.equal(await loadBrandFont(option=>{seen=option;option.success();}),true);
 assert.equal(seen.global,true);assert.equal(seen.family,"OPPO Sans 4.0");assert.equal(seen.source,'url("'+OPPO_FONT_URL+'")');
});
test("untrusted font URLs cause no request and a font failure leaves the app usable",async()=>{
 let called=false;assert.equal(await loadBrandFont(()=>{called=true;},"https://other.example/font.ttf"),false);assert.equal(called,false);
 assert.equal(await loadBrandFont(option=>option.fail()),false);
});
