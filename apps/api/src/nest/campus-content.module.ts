import { decodeCampusText } from "../modules/campus-content/campus-text-preview.js";
import { CAMPUS_TEXT_PREVIEW_BYTES } from "@student-care/contracts";
import {
  Body,
  Controller,
  Get,
  Header,
  HttpException,
  Inject,
  Module,
  Param,
  Patch,
  Post,
  Req,
  Res,
  type DynamicModule,
} from "@nestjs/common";
import { resolveAuthContext } from "@student-care/auth";
import {
  CAMPUS_MEDIA_MIMES,
  campusContentUuid,
  parseCampusMediaUpload,
  parseCampusMediaMetadata,
  parseCampusMediaCommand,
  parseCampusActivityDraft,
  parseCampusMediaRange,
  parseCampusActivityCommand,
  parseCampusContentLink,
  parseCampusIntroductionCommand,
  resolveWebsiteIdentity,
} from "@student-care/contracts";
import type { IncomingMessage, ServerResponse } from "node:http";
import { pipeline } from "node:stream/promises";
import {
  CAMPUS_FILE_PART_BYTES, isCampusFileFolder, parseCampusFileStart,
  parseCampusFileEdit, parseCampusFileRemove,
} from "@student-care/contracts";
import type { PrismaCampusFilesService } from "../modules/campus-content/prisma-campus-files.service.js";
import type {
  PrismaCampusMediaService,
  CampusMediaContext,
} from "../modules/campus-content/prisma-campus-media.service.js";
import type { PrismaCampusActivityService } from "../modules/campus-content/prisma-campus-activity.service.js";
import type { PrismaCampusGalleryService } from "../modules/campus-content/prisma-campus-gallery.service.js";
import type { PrismaCampusIntroductionsService } from "../modules/campus-content/prisma-campus-introductions.service.js";
import { parseCampusGalleryDraft } from "@student-care/contracts";
import {
  TRUSTED_AUTH_PROVIDER,
  PUBLIC_MEAL_SCOPE_PROVIDER,
  type ApiAppOptions,
  type ApiHttpRequest,
  type TrustedAuthProvider,
  type PublicMealScopeProvider,
} from "./api-tokens.js";
export interface CampusContentOperations {
  files?: PrismaCampusFilesService;
  links?:Pick<PrismaCampusMediaService,"linkTargets"|"linkTeacher"|"linkLibrary"|"libraryAttachments"|"readLibraryAttachment">;
  gallery?: Pick<PrismaCampusGalleryService, "list" | "editor" | "save" | "command" | "publicList">;
  introductions?: Pick<PrismaCampusIntroductionsService, "get" | "write" | "publicList"> & Partial<Pick<PrismaCampusIntroductionsService, "contactNames">>;
  introductionPhoto?: PrismaCampusMediaService["publicIntroductionPhoto"];
  media: Pick<
    PrismaCampusMediaService,
    "list" | "upload" | "metadata" | "command" | "read" | "publicImage"
  >;
  activities: Pick<
    PrismaCampusActivityService,
    "list" | "save" | "command" | "publicList"
  >;
}
const OPS = Symbol("CAMPUS_CONTENT_OPERATIONS"),
  MAX_BYTES = 5 * 1024 * 1024;
function rejected(status: number, code: string): HttpException {
  return new HttpException(
    {
      error: {
        code,
        message:
          status === 401
            ? "登录已失效，请重新登录。"
            : status === 403
              ? code === "GALLERY_PRESET_FORBIDDEN"
                ? "请使用本机构的图片，保存更新后的照片列表再发布。"
                : "当前账号无权访问此校区或功能。"
              : status === 404
                ? "资料不存在或暂不可用。"
                : status === 409
                  ? "资料、版本或引用已变化，请刷新后核对。"
                  : status === 413
                    ? "文件不能超过5MB。"
                    : status === 408
                      ? "文件上传超时，请重试。"
                      : status === 400
                        ? "请核对填写内容或文件格式。"
                        : "内容服务暂不可用，请稍后重试。",
      },
    },
    status,
  );
}
function reject(status: number, code: string): never {
  throw rejected(status, code);
}
export async function binaryBody(request: ApiHttpRequest, maxBytes = MAX_BYTES): Promise<Buffer> {
  const req = request as unknown as IncomingMessage,
    length = request.headers["content-length"];
  if (
    length !== undefined &&
    (typeof length !== "string" || !/^\d+$/u.test(length))
  )
    reject(400, "INVALID_CONTENT_LENGTH");
  if (typeof length === "string" && Number(length) > maxBytes) {
    req.resume();
    reject(413, "MEDIA_TOO_LARGE");
  }
  return new Promise<Buffer>((resolve, rejectPromise) => {
    const chunks: Buffer[] = [];
    let size = 0,
      done = false;
    const finish = (error?: HttpException) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      req.off("data", data);
      req.off("end", end);
      req.off("aborted", aborted);
      req.off("error", aborted);
      if (error) {
        req.resume();
        rejectPromise(error);
      } else if (!size) rejectPromise(rejected(400, "EMPTY_MEDIA"));
      else resolve(Buffer.concat(chunks));
    };
    const data = (chunk: Buffer) => {
      size += chunk.length;
      if (size > maxBytes) finish(rejected(413, "MEDIA_TOO_LARGE"));
      else chunks.push(chunk);
    };
    const end = () => finish(),
      aborted = () => finish(rejected(400, "UPLOAD_INTERRUPTED"));
    const timer = setTimeout(
      () => finish(rejected(408, "UPLOAD_TIMEOUT")),
      10000,
    );
    timer.unref();
    req.on("data", data);
    req.once("end", end);
    req.once("aborted", aborted);
    req.once("error", aborted);
  });
}
type BinaryResponse = {
  status(code: number): BinaryResponse;
  setHeader(name: string, value: string): void;
  send(bytes: Buffer): unknown;
};
@Controller()
class CampusContentController {
  constructor(
    @Inject(OPS) private readonly ops: CampusContentOperations,
    @Inject(TRUSTED_AUTH_PROVIDER)
    private readonly trusted: TrustedAuthProvider,
    @Inject(PUBLIC_MEAL_SCOPE_PROVIDER)
    private readonly publicScope: PublicMealScopeProvider,
  ) {}
  private clean(r: ApiHttpRequest, publicRead = false, download = false) {
    const query = Object.keys(r.query);
    if (
      (publicRead
        ? query.length !== 1 || query[0] !== "public_ref"
        : query.length !== 0 && !(download && query.length === 1 && r.query.download === "1")) ||
      [
        "x-tenant-id",
        "x-campus-id",
        "x-user-id",
        "x-member-id",
        "x-actor-id",
        "x-role",
      ].some((key) => r.headers[key] !== undefined)
    )
      reject(400, "INVALID_SCOPE");
  }
  private async context(
    r: ApiHttpRequest,
    required: string,
  ): Promise<CampusMediaContext> {
    this.clean(r);
    const auth = resolveAuthContext(await this.trusted(r));
    if (!auth.ok) reject(401, "UNAUTHENTICATED");
    const identity = resolveWebsiteIdentity({
      ...auth.context.identity,
      memberships: auth.context.memberships,
    });
    if (identity?.role !== "admin") reject(403, "FORBIDDEN_ROLE");
    const members = auth.context.memberships.filter(
      (m) =>
        m.status === "ACTIVE" &&
        m.campus_ids.length === 1 &&
        m.capabilities.includes("memberships:manage") &&
        (m.capabilities as readonly string[]).includes(required),
    );
    if (members.length !== 1) reject(403, "FORBIDDEN_SCOPE");
    const m = members[0]!;
    return {
      tenantId: m.tenant_id,
      campusId: m.campus_ids[0]!,
      actorId: auth.context.identity.actor_id,
      capabilities: m.capabilities,
    };
  }
  private async staffContext(r:ApiHttpRequest, download = false):Promise<CampusMediaContext>{
    this.clean(r, false, download);
    const auth=resolveAuthContext(await this.trusted(r));
    if(!auth.ok)reject(401,"UNAUTHENTICATED");
    const identity=resolveWebsiteIdentity({...auth.context.identity,memberships:auth.context.memberships});
    if(identity?.role!=="staff")reject(403,"FORBIDDEN_ROLE");
    const members=auth.context.memberships.filter(m=>m.status==="ACTIVE"&&m.campus_ids.length===1&&m.capabilities.includes("library:read"));
    if(members.length!==1)reject(403,"FORBIDDEN_SCOPE");
    return {tenantId:members[0]!.tenant_id,campusId:members[0]!.campus_ids[0]!,actorId:auth.context.identity.actor_id,capabilities:members[0]!.capabilities};
  }
  private async run<T>(operation: () => Promise<T>): Promise<T> {
    try {
      return await operation();
    } catch (error) {
      if (error instanceof HttpException) throw error;
      if (
        typeof error === "object" &&
        error !== null &&
        "statusCode" in error &&
        "code" in error &&
        typeof error.code === "string" &&
        /^[A-Z][A-Z0-9_]{1,63}$/u.test(error.code) &&
        [400, 403, 404, 409, 413, 503].includes(Number(error.statusCode))
      )
        reject(Number(error.statusCode), error.code);
      reject(503, "CAMPUS_CONTENT_UNAVAILABLE");
    }
  }
  @Get("admin/content")
  @Header("Cache-Control", "private, no-store")
  async list(@Req() r: ApiHttpRequest) {
    const c = await this.context(r, "memberships:manage");
    return {
      data: await this.run(async () => ({
        media: await this.ops.media.list(c),
        activities: await this.ops.activities.list(c),
      })),
    };
  }
  private files(folder: string) {
    if (!isCampusFileFolder(folder) || !this.ops.files) reject(404, "FILES_NOT_CONFIGURED");
    return { service: this.ops.files, folder };
  }

  private async fileWriteContext(r: ApiHttpRequest) {
    const context = await this.context(r, "content:write");
    if (r.headers["x-file-campus"] !== context.campusId) reject(409, "CAMPUS_CHANGED");
    return context;
  }

  @Get("admin/content/files/:folder")
  async campusFiles(@Req() r: ApiHttpRequest, @Param("folder") key: string) {
    const c = await this.context(r, "memberships:manage");
    const { service, folder } = this.files(key);
    return { data: { campusId: c.campusId, files: await this.run(() => service.list(c, folder)) } };
  }

  @Post("admin/content/files/:folder")
  async beginCampusFile(@Req() r: ApiHttpRequest, @Param("folder") key: string, @Body() body: unknown) {
    const c = await this.fileWriteContext(r);
    const { service, folder } = this.files(key);
    const input = parseCampusFileStart(body);
    if (!input) reject(400, "INVALID_FILE");
    return { data: await this.run(() => service.start(c, folder, input)) };
  }

  @Post("admin/content/files/:folder/:id/parts/:part")
  async campusFilePart(@Req() r: ApiHttpRequest, @Param("folder") key: string, @Param("id") id: string, @Param("part") part: string) {
    const c = await this.fileWriteContext(r);
    const { service, folder } = this.files(key);
    if (r.headers["content-type"] !== "application/octet-stream" || !/^(0|[1-9][0-9]{0,11})$/u.test(part))
      reject(400, "INVALID_FILE_PART");
    const bytes = await binaryBody(r, CAMPUS_FILE_PART_BYTES);
    return { data: await this.run(() => service.uploadPart(c, folder, id, Number(part), bytes)) };
  }

  @Post("admin/content/files/:folder/:id/finish")
  async finishCampusFile(@Req() r: ApiHttpRequest, @Param("folder") key: string, @Param("id") id: string) {
    const c = await this.fileWriteContext(r);
    const { service, folder } = this.files(key);
    return { data: await this.run(() => service.finish(c, folder, id)) };
  }

  @Patch("admin/content/files/:folder/:id")
  async editCampusFile(@Req() r: ApiHttpRequest, @Param("folder") key: string, @Param("id") id: string, @Body() body: unknown) {
    const c = await this.fileWriteContext(r);
    const { service, folder } = this.files(key);
    const input = parseCampusFileEdit(body);
    if (!input) reject(400, "INVALID_FILE");
    return { data: await this.run(() => service.edit(c, folder, id, input)) };
  }

  @Post("admin/content/files/:folder/:id/remove")
  async removeCampusFile(@Req() r: ApiHttpRequest, @Param("folder") key: string, @Param("id") id: string, @Body() body: unknown) {
    const c = await this.fileWriteContext(r);
    const { service, folder } = this.files(key);
    const command = parseCampusFileRemove(body);
    if (command === null) reject(400, "INVALID_FILE_VERSION");
    return { data: await this.run(() => service.remove(c, folder, id, command.version, command.draftOnly)) };
  }

  @Get("admin/content/files/:folder/:id/text")
  async previewCampusText(@Req() r: ApiHttpRequest, @Param("folder") key: string, @Param("id") id: string, @Res() response: ServerResponse) {
    const c = await this.context(r, "memberships:manage");
    const { service, folder } = this.files(key);
    const { file, stream } = await this.run(() => service.read(c, folder, id));
    if (!file.name.toLowerCase().endsWith(".txt")) {
      stream.destroy();
      return reject(404, "NOT_FOUND_SCOPED");
    }
    let text: string | undefined;
    const truncated = file.sizeBytes > CAMPUS_TEXT_PREVIEW_BYTES;
    try {
      for await (const bytes of stream) {
        text = decodeCampusText(bytes.subarray(0, CAMPUS_TEXT_PREVIEW_BYTES), truncated);
        break;
      }
    } catch (error) {
      return this.run(async () => { throw error; });
    }
    response.setHeader("Content-Type", "text/plain; charset=utf-8");
    response.setHeader("Cache-Control", "private, no-store");
    response.setHeader("X-Content-Type-Options", "nosniff");
    response.setHeader("Content-Security-Policy", "default-src 'none'; sandbox; frame-ancestors 'self'");
    response.end(text === undefined ? "暂时无法识别此文本的编码，请下载原文件后打开。"
      : text + (truncated ? "\n\n完整内容请下载原文件。" : ""));
  }

  @Get("staff/library/:folder/:item/files")
  @Header("Cache-Control", "private, no-store")
  async publishedCampusFiles(@Req() r: ApiHttpRequest, @Param("folder") key: string, @Param("item") item: string) {
    const c = await this.staffContext(r), { service, folder } = this.files(key);
    return { data: { files: await this.run(() => service.listPublished(c, folder, item)) } };
  }

  @Get("staff/library/:folder/:item/files/:id")
  async publishedCampusFile(@Req() r: ApiHttpRequest, @Param("folder") key: string, @Param("item") item: string, @Param("id") id: string, @Res() response: ServerResponse) {
    const c = await this.staffContext(r, true), { service, folder } = this.files(key);
    const { file, stream } = await this.run(() => service.read(c, folder, id, item));
    await this.sendCampusFile(file, stream, response, r.query.download === "1");
  }

  @Get("admin/content/files/:folder/:id/file")
  async previewCampusFile(@Req() r: ApiHttpRequest, @Param("folder") key: string, @Param("id") id: string, @Res() response: ServerResponse) {
    const c = await this.context(r, "memberships:manage");
    const { service, folder } = this.files(key);
    const { file, stream } = await this.run(() => service.read(c, folder, id));
    await this.sendCampusFile(file, stream, response);
  }

  private async sendCampusFile(file: {name: string; mime: string; sizeBytes: number}, stream: import("node:stream").Readable, response: ServerResponse, download = false) {
    const inline = !download && file.mime !== "application/octet-stream";
    const filename = encodeURIComponent(file.name).replace(/['()*]/g, (char) => "%" + char.charCodeAt(0).toString(16));
    response.setHeader("Content-Type", file.mime);
    response.setHeader("Content-Length", file.sizeBytes.toString());
    response.setHeader("Cache-Control", "private, no-store");
    response.setHeader("X-Content-Type-Options", "nosniff");
    response.setHeader("Content-Security-Policy", "default-src 'none'; sandbox; frame-ancestors 'self'");
    response.setHeader("Content-Disposition", (inline ? "inline" : "attachment") + "; filename*=UTF-8''" + filename);
    try { await pipeline(stream, response); }
    catch {
      // The response can be partially sent when authorization or the connection changes.
      response.destroy();
    }
  }

  @Get("admin/content/links")
  @Header("Cache-Control","private, no-store")
  async linkTargets(@Req() r:ApiHttpRequest){
    const c=await this.context(r,"memberships:manage");
    if(!this.ops.links)reject(404,"CONTENT_LINKS_NOT_CONFIGURED");
    return {data:await this.run(()=>this.ops.links!.linkTargets(c))};
  }
  @Post("admin/content/teachers/:id/link")
  @Header("Cache-Control","private, no-store")
  async linkTeacher(@Req() r:ApiHttpRequest,@Param("id") id:string,@Body() value:unknown){
    const c=await this.context(r,"content:write"),input=parseCampusContentLink(value,"teacher");
    if(!campusContentUuid(id)||!input)reject(400,"INVALID_PHOTO_LINK");
    if(!this.ops.links)reject(404,"CONTENT_LINKS_NOT_CONFIGURED");
    return {data:await this.run(()=>this.ops.links!.linkTeacher(c,id,input))};
  }
  @Post("admin/content/library/:id/link")
  @Header("Cache-Control","private, no-store")
  async linkLibrary(@Req() r:ApiHttpRequest,@Param("id") id:string,@Body() value:unknown){
    const c=await this.context(r,"library:manage"),input=parseCampusContentLink(value,"library");
    if(!campusContentUuid(id)||!input)reject(400,"INVALID_ATTACHMENT_LINK");
    if(!this.ops.links)reject(404,"CONTENT_LINKS_NOT_CONFIGURED");
    return {data:await this.run(()=>this.ops.links!.linkLibrary(c,id,input))};
  }
  @Get("staff/content/library/:id/attachments")
  @Header("Cache-Control","private, no-store")
  async libraryAttachments(@Req() r:ApiHttpRequest,@Param("id") id:string){
    const c=await this.staffContext(r);
    if(!campusContentUuid(id))reject(404,"LIBRARY_NOT_FOUND");
    if(!this.ops.links)reject(404,"CONTENT_LINKS_NOT_CONFIGURED");
    return {data:{attachments:await this.run(()=>this.ops.links!.libraryAttachments(c,id))}};
  }
  @Get("staff/content/library/:id/media/:fileId")
  async libraryFile(@Req() r:ApiHttpRequest,@Param("id") id:string,@Param("fileId") fileId:string,@Res() res:BinaryResponse){
    const c=await this.staffContext(r);
    if(!campusContentUuid(id)||!campusContentUuid(fileId))reject(404,"MEDIA_NOT_FOUND");
    if(!this.ops.links)reject(404,"CONTENT_LINKS_NOT_CONFIGURED");
    const file=await this.run(()=>this.ops.links!.readLibraryAttachment(c,id,fileId));
    const ext=file.mime==="application/pdf"?"pdf":file.mime==="image/jpeg"?"jpg":file.mime==="image/webp"?"webp":file.mime==="video/mp4"?"mp4":"png";
    res.setHeader("Cache-Control","private, no-store");res.setHeader("Content-Type",file.mime);res.setHeader("X-Content-Type-Options","nosniff");res.setHeader("Content-Security-Policy","default-src 'none'; sandbox");res.setHeader("Content-Disposition",`attachment; filename="${fileId.toLowerCase()}.${ext}"`);
    return res.send(file.bytes);
  }
  @Post("admin/content/media")
  @Header("Cache-Control", "private, no-store")
  async upload(@Req() r: ApiHttpRequest) {
    const c = await this.context(r, "content:write"),
      mime = r.headers["content-type"],
      raw = r.headers["x-content-metadata"];
    if (
      typeof mime !== "string" ||
      !(CAMPUS_MEDIA_MIMES as readonly string[]).includes(mime) ||
      typeof raw !== "string" ||
      raw.length > 2048
    )
      reject(400, "INVALID_MEDIA_INPUT");
    let meta: unknown;
    try {
      meta = JSON.parse(decodeURIComponent(raw));
    } catch {
      reject(400, "INVALID_MEDIA_INPUT");
    }
    if (
      typeof meta !== "object" ||
      meta === null ||
      Array.isArray(meta) ||
      Object.keys(meta).length !== 3 ||
      !["id", "title", "expiresOn"].every((key) => Object.hasOwn(meta, key))
    )
      reject(400, "INVALID_MEDIA_INPUT");
    const candidate = { ...meta, mime, base64: "AAAA" };
    if (!parseCampusMediaUpload(candidate)) reject(400, "INVALID_MEDIA_INPUT");
    const bytes = await binaryBody(r);
    return {
      data: await this.run(() =>
        this.ops.media.upload(c, {
          ...candidate,
          base64: bytes.toString("base64"),
        }),
      ),
    };
  }
  @Patch("admin/content/media/:id")
  @Header("Cache-Control", "private, no-store")
  async metadata(
    @Req() r: ApiHttpRequest,
    @Param("id") id: string,
    @Body() value: unknown,
  ) {
    const c = await this.context(r, "content:write"),
      input = parseCampusMediaMetadata(value);
    if (!campusContentUuid(id) || !input) reject(400, "INVALID_MEDIA_INPUT");
    return {
      data: await this.run(() => this.ops.media.metadata(c, id, input)),
    };
  }
  @Post("admin/content/media/:id/command")
  @Header("Cache-Control", "private, no-store")
  async mediaCommand(
    @Req() r: ApiHttpRequest,
    @Param("id") id: string,
    @Body() value: unknown,
  ) {
    const input = parseCampusMediaCommand(value);
    if (!campusContentUuid(id) || !input) reject(400, "INVALID_MEDIA_INPUT");
    const c = await this.context(
      r,
      input.action === "APPROVE" ? "content:publish" : "content:write",
    );
    return { data: await this.run(() => this.ops.media.command(c, id, input)) };
  }
  @Get("admin/content/media/:id/file")
  async read(
    @Req() r: ApiHttpRequest,
    @Param("id") id: string,
    @Res() res: BinaryResponse,
  ) {
    const c = await this.context(r, "memberships:manage");
    if (!campusContentUuid(id)) reject(404, "MEDIA_NOT_FOUND");
    const file = await this.run(() => this.ops.media.read(c, id));
    res.setHeader("Cache-Control", "private, no-store");
    res.setHeader("Content-Type", file.mime);
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Content-Security-Policy", "default-src 'none'; sandbox");
    const ext =
      file.mime === "application/pdf"
        ? "pdf"
        : file.mime === "image/jpeg"
          ? "jpg"
          : file.mime === "image/webp"
            ? "webp"
            : "png";
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="${id.toLowerCase()}.${ext}"`,
    );
    return res.send(file.bytes);
  }
  @Post("admin/content/activities")
  @Header("Cache-Control", "private, no-store")
  async save(@Req() r: ApiHttpRequest, @Body() value: unknown) {
    const c = await this.context(r, "content:write"),
      input = parseCampusActivityDraft(value);
    if (!input) reject(400, "INVALID_ACTIVITY_INPUT");
    return { data: await this.run(() => this.ops.activities.save(c, input)) };
  }
  @Post("admin/content/activities/:id/command")
  @Header("Cache-Control", "private, no-store")
  async activityCommand(
    @Req() r: ApiHttpRequest,
    @Param("id") id: string,
    @Body() value: unknown,
  ) {
    const c = await this.context(r, "content:publish"),
      input = parseCampusActivityCommand(value);
    if (!campusContentUuid(id) || !input) reject(400, "INVALID_ACTIVITY_INPUT");
    return {
      data: await this.run(() => this.ops.activities.command(c, id, input)),
    };
  }
  @Get("public/content/activities")
  @Header("Cache-Control", "no-store")
  publicList(@Req() r: ApiHttpRequest) {
    return this.publicActivities(r, false);
  }
  @Get("public/content/activities-with-media")
  @Header("Cache-Control", "no-store")
  publicListWithMedia(@Req() r: ApiHttpRequest) {
    return this.publicActivities(r, true);
  }
  private async publicActivities(r: ApiHttpRequest, includeVideo: boolean) {
    this.clean(r, true);
    const c = await this.publicScope(r);
    if (!c) reject(403, "FORBIDDEN_SCOPE");
    const activities = await this.run(() => this.ops.activities.publicList(c));
    return { data: { activities: includeVideo ? activities : activities.map(row => ({
      ...row, images: row.images.filter(file => file.mime !== "video/mp4"),
    })) } };
  }
  @Get("admin/content/gallery")
  @Header("Cache-Control", "private, no-store")
  async gallery(@Req() r: ApiHttpRequest) {
    const c = await this.context(r, "memberships:manage");
    if (!this.ops.gallery) reject(404, "GALLERY_NOT_CONFIGURED");
    return this.run(() => this.ops.gallery!.editor(c));
  }
  @Post("admin/content/gallery")
  @Header("Cache-Control", "private, no-store")
  async gallerySave(@Req() r: ApiHttpRequest, @Body() value: unknown) {
    const c = await this.context(r, "content:write"), input = parseCampusGalleryDraft(value);
    if (!input) reject(400, "INVALID_GALLERY_INPUT");
    if (!this.ops.gallery) reject(404, "GALLERY_NOT_CONFIGURED");
    return { data: await this.run(() => this.ops.gallery!.save(c,input)) };
  }
  @Post("admin/content/gallery/command")
  @Header("Cache-Control", "private, no-store")
  async galleryCommand(@Req() r: ApiHttpRequest, @Body() value: unknown) {
    const c = await this.context(r, "content:publish"), input = parseCampusActivityCommand(value);
    if (!input) reject(400, "INVALID_GALLERY_INPUT");
    if (!this.ops.gallery) reject(404, "GALLERY_NOT_CONFIGURED");
    return { data: await this.run(() => this.ops.gallery!.command(c,input)) };
  }
  @Get("public/content/gallery")
  @Header("Cache-Control", "no-store")
  async publicGallery(@Req() r: ApiHttpRequest) {
    this.clean(r,true);
    const c = await this.publicScope(r);
    if (!c) reject(403, "FORBIDDEN_SCOPE");
    if (!this.ops.gallery) reject(404, "GALLERY_NOT_CONFIGURED");
    return { data: await this.run(() => this.ops.gallery!.publicList(c)) };
  }
  @Get("admin/content/introductions")
  @Header("Cache-Control", "private, no-store")
  async campusIntroduction(@Req() r: ApiHttpRequest) {
    const c = await this.context(r, "memberships:manage");
    if (!this.ops.introductions) reject(404, "INTRODUCTIONS_NOT_CONFIGURED");
    return { data: await this.run(() => this.ops.introductions!.get(c)) };
  }
  @Post("admin/content/introductions")
  @Header("Cache-Control", "private, no-store")
  async updateCampusIntroduction(@Req() r: ApiHttpRequest, @Body() value: unknown) {
    const input = parseCampusIntroductionCommand(value);
    if (!input) reject(400, "INVALID_INTRODUCTION");
    const c = await this.context(r, input.action === "SAVE" ? "content:write" : "content:publish");
    if (!this.ops.introductions) reject(404, "INTRODUCTIONS_NOT_CONFIGURED");
    return { data: await this.run(() => this.ops.introductions!.write(c, input)) };
  }
  @Get("public/content/introductions")
  @Header("Cache-Control", "no-store")
  async publicCampusIntroductions(@Req() r: ApiHttpRequest) {
    this.clean(r, true);
    const c = await this.publicScope(r);
    if (!c) reject(403, "FORBIDDEN_SCOPE");
    if (!this.ops.introductions) reject(404, "INTRODUCTIONS_NOT_CONFIGURED");
    return { data: await this.run(() => this.ops.introductions!.publicList(c, r.headers["x-campus-service"] === "1")) };
  }
  @Get("public/content/contact-campuses")
  @Header("Cache-Control", "no-store")
  async contactCampuses(@Req() r: ApiHttpRequest) {
    this.clean(r, true);
    const scope = await this.publicScope(r);
    if (!scope) reject(403, "FORBIDDEN_SCOPE");
    const introductions = this.ops.introductions;
    if (!introductions) reject(404, "INTRODUCTIONS_NOT_CONFIGURED");
    const [data, contactNames] = await Promise.all([
      this.run(() => introductions.publicList(scope, true)),
      this.run(() => introductions.contactNames?.(scope) ?? Promise.resolve([])),
    ]);
    return { data, contactNames };
  }
  @Get("public/content/introductions/:campusId/photo")
  async publicCampusIntroductionPhoto(@Req() r: ApiHttpRequest, @Param("campusId") campusId: string, @Res() res: BinaryResponse) {
    this.clean(r, true);
    const c = await this.publicScope(r);
    if (!c) reject(403, "FORBIDDEN_SCOPE");
    if (!campusContentUuid(campusId) || !this.ops.introductionPhoto) reject(404, "MEDIA_NOT_FOUND");
    const photo = await this.run(() => this.ops.introductionPhoto!(c, campusId));
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("Content-Type", photo.mime);
    res.setHeader("X-Content-Type-Options", "nosniff");
    return res.send(photo.bytes);
  }
  @Get("public/content/media/:id")
  async publicImage(
    @Req() r: ApiHttpRequest,
    @Param("id") id: string,
    @Res() res: BinaryResponse,
  ) {
    this.clean(r, true);
    if (!campusContentUuid(id)) reject(404, "MEDIA_NOT_FOUND");
    const c = await this.publicScope(r);
    if (!c) reject(403, "FORBIDDEN_SCOPE");
    const file = await this.run(() => this.ops.media.publicImage(c, id));
    if (file.mime === "application/pdf") reject(404, "MEDIA_NOT_FOUND");
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("Content-Type", file.mime);
    res.setHeader("X-Content-Type-Options", "nosniff");
    if (file.mime === "video/mp4") {
      res.setHeader("Accept-Ranges", "bytes");
      if (r.headers.range !== undefined) {
        const range = parseCampusMediaRange(r.headers.range, file.bytes.length);
        if (!range) {
          res.setHeader("Content-Range", "bytes */" + file.bytes.length);
          return res.status(416).send(Buffer.alloc(0));
        }
        res.setHeader("Content-Range", `bytes ${range.start}-${range.end}/${file.bytes.length}`);
        return res.status(206).send(file.bytes.subarray(range.start, range.end + 1));
      }
    }
    return res.send(file.bytes);
  }
}
@Module({})
export class CampusContentModule {
  static register(options: ApiAppOptions): DynamicModule {
    return {
      module: CampusContentModule,
      controllers: [CampusContentController],
      providers: [
        { provide: OPS, useValue: options.campusContentOperations },
        {
          provide: TRUSTED_AUTH_PROVIDER,
          useValue: options.getTrustedAuthResult ?? (() => undefined),
        },
        {
          provide: PUBLIC_MEAL_SCOPE_PROVIDER,
          useValue: options.getPublicMealScope ?? (() => undefined),
        },
      ],
    };
  }
}
