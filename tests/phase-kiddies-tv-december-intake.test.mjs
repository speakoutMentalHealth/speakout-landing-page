import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {previewBulkImport,buildCoverage} from "../js/kiddies-tv-studio-tools.js";
const read=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
test("December intake contains unique non-public drafts and no existing catalogue IDs",()=>{
 const live=JSON.parse(read("data/kiddies-tv-approved.json")),intake=JSON.parse(read("docs/kiddies-tv-december-review-intake.json"));
 const csv=read("docs/kiddies-tv-december-review-intake.csv"),result=previewBulkImport(csv,live.map(v=>v.youtubeId));
 assert.deepEqual(result.errors,[]);assert.equal(intake.length,27);assert.equal(result.videos.length,27);
 assert.equal(new Set(intake.map(x=>x.youtubeId)).size,27);
 assert.deepEqual(result.videos.map(v=>v.youtubeId),intake.map(v=>v.youtubeId));
 assert.ok(intake.every(v=>v.status==="draft"&&!v.approved&&!v.reviewConfirmed&&!v.fullWatch&&!v.embedVerified&&!v.reviewer));
 assert.ok(result.videos.every(v=>v.status==="draft"&&!v.approved&&!v.reviewConfirmed));
 assert.deepEqual(buildCoverage(result.videos).ageTotals,{"3-5":4,"6-9":12,"10-12":15,"13-17":12});
});
