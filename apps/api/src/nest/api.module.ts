import { LicensingModule } from "./licensing.module.js";
import { businessScope, scopedTrusted } from "./licensing-guard.js";
import {CampusOperationsModule} from "./campus-operations.module.js";
import {CampusGovernanceModule} from "./campus-governance.module.js";
import {CampusStaffOperationsModule} from "./campus-staff-operations.module.js";
import {PlatformOperationsModule} from "./platform-operations.module.js";
import {CampusContentModule} from "./campus-content.module.js";
import {OperationAuditModule} from "./operation-audit.module.js";
import { StaffCredentialsModule } from "./staff-credentials.module.js";
import { resolveAuthContext } from "@student-care/auth";
import { CampusDirectoryModule } from "./campus-directory.module.js";
import { restrictCampusAuth } from "./campus-scope.js";
import { Module, type DynamicModule } from "@nestjs/common";
import { AuditService } from "../modules/audit/audit.service.js";
import { HealthModule } from "./health.module.js";
import type { ApiAppOptions } from "./api-tokens.js";
import { IdentityModule } from "./identity.module.js";
import { InstitutionService } from "../modules/institution/institution.service.js";
import { AdminInstitutionModule } from "./admin-institution.module.js";
import { PublicInstitutionModule } from "./public-institution.module.js";
import { AdminAuditModule } from "./admin-audit.module.js";
import { PublicActivitiesModule } from "./public-activities.module.js";
import { PublicContentModule } from "./public-content.module.js";
import { PublicMealsModule } from "./public-meals.module.js";
import { AdminMealsModule } from "./admin-meals.module.js";
import { PublicTeachersModule } from "./public-teachers.module.js";
import { StaffGuidesModule } from "./staff-guides.module.js";
import { StaffResourcesModule } from "./staff-resources.module.js";
import { FileService } from "../modules/files/file.service.js";
import { PartnerLinkService } from "../modules/partner-links/partner-link.service.js";
import { FilesModule } from "./files.module.js";
import { PartnerLinksModule } from "./partner-links.module.js";
import { GuardianBindingModule } from "./guardian-binding.module.js";
import { GrowthTrailModule } from "./growth-trail.module.js";
import { CareRecordModule } from "./care-record.module.js";
import { AttendanceModule } from "./attendance.module.js";
import { LeaveModule } from "./leave.module.js";
import { ParentGovernanceModule } from "./parent-governance.module.js";
import { ParentPickupModule } from "./parent-pickup.module.js";
import { CampusStatisticsModule } from "./campus-statistics.module.js";
import { SupplyRequestModule } from "./supply-request.module.js";
import { TeacherAttendanceModule } from "./teacher-attendance.module.js";
import { PickupExceptionModule } from "./pickup-exception.module.js";
import { StaffTaskWorkbenchModule } from "./staff-task-workbench.module.js";
import { StaffLibraryModule } from "./staff-library.module.js";
import { StaffHealthIncidentReviewModule } from "./staff-health-incident-review.module.js";
import { StaffDailyModule } from "./staff-daily.module.js";
import { MonthlyFeedbackModule } from "./monthly-feedback.module.js";
import { ChildMonthlyModule } from "./child-monthly.module.js";
import { ParentHealthIncidentModule } from "./parent-health-incident.module.js";
import { StaffNoticesModule } from "./staff-notices.module.js";
import { ParentNoticesModule } from "./parent-notices.module.js";
import { ParentLearningModule } from "./parent-learning.module.js";
import { ParentLearningSessionModule } from "./parent-learning-session.module.js";
import { LearningInstitutionSettingModule } from "./learning-institution-setting.module.js";
import { FeesModule } from "./fees.module.js";
import { WebsiteCommunityModule } from "./website-community.module.js";
import { WebContactModule } from "./web-contact.module.js";
import { StudentTransfersModule } from "./student-transfers.module.js";

@Module({})
export class ApiModule {
  public static register(options: ApiAppOptions = {}): DynamicModule {
    if (
      options.parentGovernanceOperations !== undefined &&
      options.parentHealthIncidentOperations !== undefined
    )
      throw new Error("Parent health incident routes must have one operations provider.");
    if (
      options.parentGovernanceOperations !== undefined &&
      options.parentNoticeOperations !== undefined
    )
      throw new Error("Parent notices routes must have one operations provider.");
    if (
      options.parentGovernanceOperations !== undefined &&
      options.parentLearningOperations !== undefined
    )
      throw new Error("Parent learning routes must have one operations provider.");
    const baseTrusted: NonNullable<ApiAppOptions["getTrustedAuthResult"]> = options.getTrustedAuthResult ??
      ((request) => options.inviteAuthService?.getTrustedAuthResult(request));
    const rawTrusted = options.licensing ? scopedTrusted(baseTrusted) : baseTrusted;
    const authOptions: ApiAppOptions = { ...options, getTrustedAuthResult: options.campusDirectoryOperations
      ? async request => {
          const raw=await rawTrusted(request),auth=resolveAuthContext(raw);
          if(!auth.ok)return undefined;
          let selection:unknown=request.headers["x-campus-selection"];
          if(selection===undefined){
            const scopes=auth.context.memberships.filter(m=>m.status==="ACTIVE").flatMap(m=>m.campus_ids.map(campusId=>({tenantId:m.tenant_id,campusId})));
            selection=(await options.campusDirectoryOperations!.campuses(scopes))[0]?.id??"UNAVAILABLE";
          }
          return restrictCampusAuth(raw,selection);
        }
      : rawTrusted };
    const auditService = options.auditService ?? new AuditService();
    const auditOptions = { ...authOptions, auditService };
    const institutionOptions =
      authOptions.institutionService === undefined
        ? { ...authOptions, institutionService: new InstitutionService() }
        : authOptions;
    const fileOptions =
      authOptions.fileService === undefined
        ? { ...auditOptions, fileService: new FileService(undefined, { auditService, ...(options.licensing?{readDeadline:()=>businessScope.getStore()?.licenseEndsAt}:{}) }) }
        : auditOptions;
    const partnerLinkOptions = {
      ...auditOptions,
      partnerLinkService:
        authOptions.partnerLinkService ?? new PartnerLinkService(undefined, { auditService }),
    };
    return {
      module: ApiModule,
      imports: [
        HealthModule,
        ...(options.licensing ? [LicensingModule.register(options.licensing,baseTrusted,options.licensingEntries,options.inviteAuthService)] : []),
        IdentityModule.register(authOptions),
        ...(authOptions.campusDirectoryOperations ? [CampusDirectoryModule.register(authOptions,rawTrusted)] : []),
        ...(authOptions.learningInstitutionSettingOperations
          ? [LearningInstitutionSettingModule.register(authOptions)]
          : []),
        ...(authOptions.feesOperations ? [FeesModule.register(authOptions)] : []),
        ...(authOptions.studentTransferOperations
          ? [StudentTransfersModule.register(authOptions)]
          : []),
        AdminAuditModule.register(auditOptions),
        AdminInstitutionModule.register(institutionOptions),
        PublicInstitutionModule.register(institutionOptions),
        PublicActivitiesModule.register(authOptions),
        ...(authOptions.campusContentOperations ? [CampusContentModule.register(authOptions)] : []),
        ...(authOptions.campusOperations ? [CampusOperationsModule.register(authOptions)] : []),
        ...(authOptions.campusGovernanceOperations ? [CampusGovernanceModule.register(authOptions)] : []),
        ...(authOptions.campusStaffOperations ? [CampusStaffOperationsModule.register(authOptions)] : []),
        ...(authOptions.staffLearningReview ? [StaffLearningReviewModule.register(authOptions)] : []),
        ...(authOptions.platformOperations ? [PlatformOperationsModule.register(authOptions)] : []),
        PublicContentModule.register(authOptions),
        PublicMealsModule.register(authOptions),
        ...(authOptions.websiteCommunityOperations ? [WebsiteCommunityModule.register(authOptions)] : []),
        ...(authOptions.webContactOperations ? [WebContactModule.register(authOptions)] : []),
        AdminMealsModule.register(authOptions),
        PublicTeachersModule.register(authOptions),
        StaffGuidesModule.register(authOptions),
        StaffResourcesModule.register(authOptions),
        ...(authOptions.staffLibraryOperations ? [StaffLibraryModule.register(authOptions)] : []),
        FilesModule.register(fileOptions),
        PartnerLinksModule.register(partnerLinkOptions),
        GuardianBindingModule.register(authOptions),
        GrowthTrailModule.register(authOptions),
        CareRecordModule.register(authOptions),
        AttendanceModule.register(authOptions),
        LeaveModule.register(authOptions),
        StaffDailyModule.register(authOptions),
        MonthlyFeedbackModule.register(authOptions),
        ChildMonthlyModule.register(authOptions),
        ...(authOptions.parentGovernanceOperations
          ? [ParentGovernanceModule.register(authOptions)]
          : []),
        ...(authOptions.parentPickupOperations ? [ParentPickupModule.register(authOptions)] : []),
        ...(authOptions.pickupExceptionOperations ? [PickupExceptionModule.register(authOptions)] : []),
        ...(authOptions.supplyOperations ? [SupplyRequestModule.register(authOptions)] : []),
        ...(authOptions.teacherAttendance ? [TeacherAttendanceModule.register(authOptions,rawTrusted)] : []),
        ...(authOptions.campusStatisticsOperations ? [CampusStatisticsModule.register(authOptions)] : []),
        ...(authOptions.operationAuditOperations ? [OperationAuditModule.register(authOptions)] : []),
        ...(authOptions.staffCredentialsOperations ? [StaffCredentialsModule.register(authOptions)] : []),
        ...(authOptions.parentLearningOperations
          ? [ParentLearningModule.register(authOptions)]
          : []),
        ...(authOptions.parentLearningSessionOperations
          ? [ParentLearningSessionModule.register(authOptions)]
          : []),
        ...(authOptions.parentHealthIncidentOperations
          ? [ParentHealthIncidentModule.register(authOptions)]
          : []),
        ...(authOptions.staffNoticeOperations ? [StaffNoticesModule.register(authOptions)] : []),
        ...(authOptions.parentNoticeOperations ? [ParentNoticesModule.register(authOptions)] : []),
        ...(authOptions.staffTaskWorkbenchOperations
          ? [StaffTaskWorkbenchModule.register(authOptions)]
          : []),
        ...(authOptions.staffHealthIncidentReviewOperations
          ? [StaffHealthIncidentReviewModule.register(authOptions)]
          : []),
      ],
    };
  }
}
import {StaffLearningReviewModule} from "./staff-learning-review.module.js";
