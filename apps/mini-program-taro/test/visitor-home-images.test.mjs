import { URL } from "node:url";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const read = async (path) => {
  try {
    return await readFile(new URL(path, import.meta.url), "utf8");
  } catch (error) {
    if (error?.code === "ENOENT") return "";
    throw error;
  }
};

test("Taro visitor home shows owner-provided activity photos and the published campus introduction accessibly", async () => {
  const [page, style, imageModuleTypes, activityPhoto, outdoorPhoto, campusPhoto] =
    await Promise.all([
      read("../src/pages/visitor/home/index.tsx"),
      read("../src/pages/visitor/home/index.css"),
      read("../types/global.d.ts"),
      readFile(new URL("../src/assets/institution-activity-visit.jpg", import.meta.url)).catch(
        (error) => (error?.code === "ENOENT" ? null : Promise.reject(error)),
      ),
      readFile(new URL("../src/assets/teacher-team-outdoor.jpg", import.meta.url)).catch((error) =>
        error?.code === "ENOENT" ? null : Promise.reject(error),
      ),
      readFile(new URL("../src/assets/teacher-team-campus.jpg", import.meta.url)).catch((error) =>
        error?.code === "ENOENT" ? null : Promise.reject(error),
      ),
    ]);

  assert.match(page, /教师团队/u);
  assert.doesNotMatch(page, /DEFAULT_CAMPUS_PHOTOS|defaultSlides/u);
  assert.match(page, /usePublicCampusGallery/u);
  assert.match(page, /mini-campus-slide/u);
  assert.match(page, /mini-activity-caption/u);
  assert.match(page, /interval=\{3000\}/u);
  assert.match(page, /ariaLabel=\{alt\}/u);
  assert.doesNotMatch(page, /teacher-team-(?:outdoor|campus)\.jpg/u);
  assert.match(page, /同芯校区介绍/u);
  assert.match(page, /ariaLabel=\{campus.name \+ "照片"\}/u);
  assert.match(page, /mode="aspectFill"/u);
  assert.match(style, /\.mini-campus-introduction-photo\s*\{/u);
  assert.match(style, /\.mini-campus-slide\s*\{[^}]*width:\s*100%;[^}]*height:\s*100%/u);
  assert.match(imageModuleTypes, /declare module ["']\*\.jpg["']/u);
  assert.ok(
    activityPhoto,
    "the owner-provided activity photo must be bundled with the Mini Program",
  );
  assert.ok(outdoorPhoto, "outdoor team photo must be bundled with the Mini Program");
  assert.ok(campusPhoto, "campus team photo must be bundled with the Mini Program");
  assert.deepEqual([...outdoorPhoto.subarray(0, 2)], [0xff, 0xd8]);
  assert.deepEqual([...campusPhoto.subarray(0, 2)], [0xff, 0xd8]);
  assert.deepEqual([...activityPhoto.subarray(0, 2)], [0xff, 0xd8]);
});

test("five owner-selected gallery presets retain their source files and titles for explicit publication",async()=>{
  const {DEFAULT_CAMPUS_PHOTOS}=await import("../../../packages/brand-assets/campus-dynamics.ts");
  assert.equal(DEFAULT_CAMPUS_PHOTOS.length,5);
  assert.equal(new Set(DEFAULT_CAMPUS_PHOTOS.map(([path])=>path)).size,5);
  assert.deepEqual(DEFAULT_CAMPUS_PHOTOS.map(([,title])=>title),["给予孩子最真诚的鼓励","光盘行动，培养孩子的德智体美劳","书香伴我行研学活动","同芯学园良好的学习环境","同芯学园秋日户外研学"]);
  for(const [path] of DEFAULT_CAMPUS_PHOTOS){
    const bytes=await readFile(new URL("../../user-web/public"+path,import.meta.url));
    assert.equal(bytes.toString("ascii",0,4),"RIFF");
    assert.equal(bytes.toString("ascii",8,12),"WEBP");
    assert(bytes.length<5242880);
  }
});

test("校区介绍同时展示经过隐私处理的实景照和原有的校区发布内容", async () => {
  const source = await read("../src/pages/visitor/home/index.tsx");
  const section = source.slice(source.indexOf("同芯校区介绍"), source.indexOf("教师团队", source.indexOf("同芯校区介绍")));
  const scenes = await read("../src/components/campus-scenes.tsx");
  const styles = await read("../src/components/campus-scenes.css");
  assert.match(section, /<CampusScenes[ />]/);
  assert.match(await read("../src/pages/visitor/institution/index.tsx"), /<CampusScenes[ />]/);
  assert.equal((scenes.match(/<Swiper\s/g) ?? []).length, 1);
  assert.match(scenes, /<SwiperItem/);
  assert.match(scenes, /autoplay=\{[^}]*length > 1/);
  assert.match(scenes, /circular=\{[^}]*length > 1/);
  assert.match(scenes, /indicatorDots=\{[^}]*length > 1/);
  assert.match(scenes, /onLoad=/);
  assert.match(scenes, /onError=/);
  assert.match(scenes, /mode="aspectFit"/);
  assert.match(styles, /border: 10rpx solid #70ad39/);
  assert.match(styles, /padding-top: 56.25%/);
  for (const name of ["hall", "reception"]) {
    const file = "campus-" + name + ".jpg";
    assert.ok(scenes.includes(file));
    const image = await readFile(new URL("../../user-web/public/assets/tongxin/" + file, import.meta.url));
    assert.equal(image.readUInt16BE(0), 0xffd8);
    assert.equal(image.includes("Exif\0"), false);
    assert.ok(image.length < 450_000);
  }
  assert.match(section, /mode="aspectFill"/);
  assert.match(section, /publicCampusContentUrl\("introductions\//);
});
