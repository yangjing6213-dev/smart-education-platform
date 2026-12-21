import type { BlockKind, ContentType, ContentVisibility } from "./content.js";

export * from "./content.js";
export * from "./care-record.js";
export * from "./child-monthly.js";
export * from "./audit.js";
export * from "./attendance.js";
export * from "./consent.js";
export * from "./errors.js";
export * from "./files.js";
export * from "./finance.js";
export * from "./health-incident.js";
export * from "./identity.js";
export * from "./learning-session.js";
export * from "./leave.js";
export * from "./media-asset.js";
export * from "./monthly-feedback.js";
export * from "./notice.js";
export * from "./operational-statistics.js";
export * from "./partner-links.js";
export * from "./requests.js";
export * from "./resource-library.js";
export * from "./staff-daily.js";
export * from "./report-fields.js";
export * from "./staff-tasks.js";
export * from "./supply-request.js";
export * from "./student-transfer.js";

export interface PublicContentBlock {
  readonly kind: BlockKind;
  readonly text: string;
  readonly href?: string;
}

export interface PublicContentProjection {
  readonly id: string;
  readonly content_key: string;
  readonly type: ContentType;
  readonly title: string;
  readonly version: number;
  readonly visibility: ContentVisibility;
  readonly summary: string;
  readonly blocks: readonly PublicContentBlock[];
  readonly published_at: string;
}

export * from "./web-contact.js";
export * from "./website-role.js";
export * from "./growth-trail.js";
export * from "./website-session.js";

export * from "./website-community.js";

export * from "./campus-directory.js";
export * from "./campus-points.js";

export * from "./website-campus.js";
export * from "./pickup-exception.js";
export * from "./supply-workflow.js";
export * from "./campus-statistics.js";

export * from "./staff-credentials.js";

export * from "./operation-audit.js";

export * from "./campus-content.js";
export * from "./campus-files.js";
export * from "./workbench-draft.js";
export * from "./campus-gallery.js";
export * from "./campus-operations.js";
export * from "./campus-governance.js";
export * from "./campus-staff-operations.js";
export * from "./platform-operations.js";
export * from "./learning-review.js";
export * from "./managed-account-edit.js";
export * from "./teacher-attendance.js";

export * from "./fee-collections.js";
export * from "./organization-logo.js";
