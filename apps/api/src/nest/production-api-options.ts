import { LicensingStore } from "../modules/licensing/store.js";
import { wechatCodeProvider } from "./wechat-organization-code.js";
import { licensedDatabase } from "./licensed-database.js";
import {PrismaCampusOperationsService} from "../modules/campus-operations/prisma-campus-operations.service.js";
import {PrismaCampusGovernanceService} from "../modules/campus-operations/prisma-campus-governance.service.js";
import {PrismaCampusStaffOperationsService} from "../modules/campus-operations/prisma-campus-staff-operations.service.js";
import {PrismaPlatformOperationsService} from "../modules/campus-operations/prisma-platform-operations.service.js";
import {PrivateCampusMedia} from "../modules/campus-content/private-media.js";
import {PrismaCampusMediaService} from "../modules/campus-content/prisma-campus-media.service.js";
import {PrismaCampusActivityService} from "../modules/campus-content/prisma-campus-activity.service.js";
import {PrismaCampusGalleryService} from "../modules/campus-content/prisma-campus-gallery.service.js";
import { PrismaCampusIntroductionsService } from "../modules/campus-content/prisma-campus-introductions.service.js";
import {PrismaOperationAuditService} from "../modules/audit/prisma-operation-audit.service.js";
import { PrismaStaffCredentialsService } from "../modules/staff-credentials/prisma-staff-credentials.service.js";
import { readFileSync,lstatSync } from "node:fs";
import { isAbsolute } from "node:path";
import { PrivateDirectory } from "../modules/directory/private-directory.js";
import { PrismaCampusDirectory } from "../modules/directory/prisma-campus-directory.js";
function configuredDirectory():PrivateDirectory|undefined {
  const file=process.env.DIRECTORY_PRIVATE_KEY_FILE;
  if(!file)return;
  try {
    if(!isAbsolute(file)||!lstatSync(file).isFile()||lstatSync(file).isSymbolicLink())throw new Error();
    const encoded=readFileSync(file,"utf8").trim(),key=Buffer.from(encoded,"base64");
    if(key.length!==32||key.toString("base64")!==encoded)throw new Error();
    return new PrivateDirectory(key);
  } catch {throw new Error("Directory encryption configuration is unavailable.");}
}
function configuredCampusContent(domain: "campus-media-v1" | "staff-credentials-v1" | "fee-collection-v1" | "campus-file-v1" | "care-photo-v1" | "growth-trail-v1" = "campus-media-v1"):PrivateCampusMedia|undefined {
  const file=process.env.CAMPUS_CONTENT_PRIVATE_KEY_FILE;
  if(!file)return;
  try {
    if(!isAbsolute(file)||!lstatSync(file).isFile()||lstatSync(file).isSymbolicLink())throw new Error();
    const encoded=readFileSync(file,"utf8").trim(),key=Buffer.from(encoded,"base64");
    if(key.length!==32||key.toString("base64")!==encoded)throw new Error();
    return new PrivateCampusMedia(key, domain);
  }catch{throw new Error("Campus content encryption configuration is unavailable.");}
}
import { InviteAuthService, parseInviteAccountsJson, type PersistedAccountOwner } from "./invite-auth.service.js";
import type { PrismaClient } from "../generated/prisma/client.js";
import { PrismaAttendanceService } from "../modules/attendance/prisma-attendance.service.js";
import { PrismaGrowthTrail } from "../modules/growth-trail/prisma-growth-trail.service.js";
import { PrismaCareRecordService } from "../modules/care-records/prisma-care-record.service.js";
import { PrismaGuardianBindingService } from "../modules/guardian-bindings/prisma-guardian-binding.service.js";
import { PrismaHealthIncidentReviewService } from "../modules/health-incidents/prisma-health-incident-review.service.js";
import { PrismaLeaveService } from "../modules/leave/prisma-leave.service.js";
import { PrismaStaffDailyService } from "../modules/staff-daily/prisma-staff-daily.service.js";
import { PrismaMonthlyFeedbackService } from "../modules/monthly-feedback/prisma-monthly-feedback.service.js";
import { PrismaChildMonthlyService } from "../modules/monthly-feedback/prisma-child-monthly.service.js";
import { PrismaStaffTaskWorkbenchService } from "../modules/tasks/prisma-staff-task-workbench.service.js";
import { PrismaCampusFilesService } from "../modules/campus-content/prisma-campus-files.service.js";
import { PrismaStaffLibraryOperations } from "../modules/staff-library/prisma-staff-library.js";
import { PrismaNoticeService } from "../modules/notices/prisma-notice.service.js";
import { PrismaParentLearningSummaryService } from "../modules/learning/prisma-parent-learning-summary.service.js";
import { PrismaLearningInstitutionSettingService } from "../modules/learning/prisma-learning-institution-setting.service.js";
import { PrismaParentLearningSessionService } from "../modules/learning/prisma-parent-learning-session.service.js";
import { PrismaMealService } from "../modules/meals/prisma-meal.service.js";
import { PrismaMealPublicationAuditService } from "../modules/audit/prisma-meal-publication-audit.service.js";
import { PrismaInstitutionService } from "../modules/institution/prisma-institution.service.js";
import type { ApiAppOptions } from "./api-tokens.js";
import { PrismaInviteSessionStore } from "./prisma-invite-session.store.js";
import { PrismaInviteAccountStore } from "./prisma-invite-account.store.js";
import { PrismaWebsiteCommunityOperations } from "./website-community.module.js";
import { PrismaWebContactOperations } from "./web-contact.module.js";
import { resolvePublicCampusScope } from "./public-campus-scope.js";
import { PrismaFeesService } from "../modules/fees/prisma-fees.service.js";
import { PrismaStudentTransferService } from "../modules/student-transfers/prisma-student-transfer.service.js";
import { PrismaParentPickupService } from "../modules/pickup/prisma-parent-pickup.service.js";
import { PrismaCampusStatisticsService } from "../modules/statistics/prisma-campus-statistics.service.js";
import { PrismaSupplyRequestService } from "../modules/supplies/prisma-supply-request.service.js";
import { TeacherAttendanceService } from "../modules/teacher-attendance/service.js";
import { PrismaPickupExceptionService } from "../modules/pickup/prisma-pickup-exception.service.js";

export function createProductionApiOptions(
  database: PrismaClient,
  inviteAccounts: ReturnType<typeof parseInviteAccountsJson>,
  owner?: PersistedAccountOwner,
): ApiAppOptions {
  const licensing = new LicensingStore(database);
  const prisma = licensedDatabase(database);
  const operationAudit=new PrismaOperationAuditService(prisma);
  const directory = configuredDirectory();
  const contentMedia = configuredCampusContent();
  const campusFileCrypto = configuredCampusContent("campus-file-v1");
  const campusMediaService=contentMedia?new PrismaCampusMediaService(prisma,contentMedia):undefined;
  const healthIncidentReviewService = new PrismaHealthIncidentReviewService(prisma);
  const noticeService = new PrismaNoticeService(prisma);
  return {
    licensing,
    licensingEntries: {
      ...(process.env.LICENSING_LEGACY_PUBLIC_REF ? {legacyPublicRef:process.env.LICENSING_LEGACY_PUBLIC_REF} : {}),
      ...(process.env.LICENSING_WECHAT_ACCESS_TOKEN_FILE ? {wechatCode:wechatCodeProvider(process.env.LICENSING_WECHAT_ACCESS_TOKEN_FILE)!} : {}),
    },
    campusOperations:new PrismaCampusOperationsService(prisma),
    campusStaffOperations:new PrismaCampusStaffOperationsService(prisma),
    platformOperations:new PrismaPlatformOperationsService(prisma),
    ...(directory?{campusGovernanceOperations:new PrismaCampusGovernanceService(prisma,directory)}:{}),
    ...(campusMediaService ? { campusContentOperations: {
      media: campusMediaService,
      ...(campusFileCrypto ? { files: new PrismaCampusFilesService(prisma, campusFileCrypto) } : {}),
      links: campusMediaService,
      activities: new PrismaCampusActivityService(prisma),
      gallery: new PrismaCampusGalleryService(prisma),
      introductions: new PrismaCampusIntroductionsService(prisma, owner?.tenant_id),
      introductionPhoto: campusMediaService.publicIntroductionPhoto.bind(campusMediaService),
    } } : {}),
    inviteAuthService: new InviteAuthService(
      inviteAccounts,
      undefined,
      new PrismaInviteSessionStore(database),
      new PrismaInviteAccountStore(prisma,directory,true),
      owner,
      true,
    ),
    guardianBindingOperations: new PrismaGuardianBindingService(
      prisma,
      new Map(
        inviteAccounts.map((account) => [
          account.identity.actor_id,
          account.binding_student_ids ?? [],
        ]),
      ),
      new Map(
        inviteAccounts.map((account) => [account.identity.actor_id, account.identity.display_name]),
      ),
    ),
    growthTrailOperations: new PrismaGrowthTrail(prisma, configuredCampusContent("growth-trail-v1")),
    careRecordOperations: new PrismaCareRecordService(prisma, undefined, configuredCampusContent("care-photo-v1")),
    attendanceOperations: new PrismaAttendanceService(prisma),
    leaveOperations: new PrismaLeaveService(prisma),
    monthlyFeedbackOperations: new PrismaMonthlyFeedbackService(prisma),
    childMonthlyOperations: new PrismaChildMonthlyService(prisma),
    staffTaskWorkbenchOperations: new PrismaStaffTaskWorkbenchService(
      prisma,
      inviteAccounts.map(({ identity, memberships }) => ({ identity, memberships })),
    ),
    staffLibraryOperations: new PrismaStaffLibraryOperations(prisma),
    staffDailyOperations: new PrismaStaffDailyService(
      prisma,
      new Map(
        inviteAccounts.map((account) => [account.identity.actor_id, account.identity.display_name]),
      ),
    ),
    staffHealthIncidentReviewOperations: healthIncidentReviewService,
    parentHealthIncidentOperations: healthIncidentReviewService,
    staffNoticeOperations: noticeService,
    parentNoticeOperations: noticeService,
    parentLearningOperations: new PrismaParentLearningSummaryService(prisma),
    staffLearningReview: new PrismaStaffLearningReviewService(prisma),
    parentLearningSessionOperations: new PrismaParentLearningSessionService(prisma),
    parentLearningPracticeEnabled: false,
    learningInstitutionSettingOperations: new PrismaLearningInstitutionSettingService(prisma),
    feesOperations: new PrismaFeesService(prisma, undefined, configuredCampusContent("fee-collection-v1")),
    studentTransferOperations: new PrismaStudentTransferService(prisma),
    parentPickupOperations: new PrismaParentPickupService(prisma),
    pickupExceptionOperations: new PrismaPickupExceptionService(prisma),
    supplyOperations: new PrismaSupplyRequestService(prisma),
    teacherAttendance: new TeacherAttendanceService(prisma),
    campusStatisticsOperations: new PrismaCampusStatisticsService(prisma),
    operationAuditOperations:operationAudit,
    auditReadGuard:context=>operationAudit.canReadLegacy(context),
    staffCredentialsOperations: new PrismaStaffCredentialsService(prisma, Date.now, configuredCampusContent("staff-credentials-v1")),
    mealService: new PrismaMealService(prisma),
    getPublicMealScope: (request) => resolvePublicCampusScope(prisma, request),
    webContactOperations: new PrismaWebContactOperations(prisma, owner?.tenant_id),
    websiteCommunityOperations: new PrismaWebsiteCommunityOperations(prisma,campusMediaService),
    ...(directory ? { campusDirectoryOperations:new PrismaCampusDirectory(prisma,directory,owner,true) } : {}),
    getPublicInstitutionScope: (request) => resolvePublicCampusScope(prisma, request),
    mealPublicationAuditService: new PrismaMealPublicationAuditService(prisma),
    institutionService: new PrismaInstitutionService(prisma),
  };
}
import {PrismaStaffLearningReviewService} from "../modules/learning/prisma-staff-learning-review.service.js";
