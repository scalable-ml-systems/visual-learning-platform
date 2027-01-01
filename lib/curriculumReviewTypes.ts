export type ClaimReviewStatus = "APPROVED" | "PENDING" | "REJECTED" | "STALE";

export type ClaimAssociation = {
  lessonId: string;
  claimPath: string;
};

export type KnowledgeClaim = {
  claimId: string;
  subject: string;
  topic: string;
  gradeRange: string;
  claimType: string;
  sourceFindingClassification: "ERROR" | "REVIEW";
  sourceFindingCategory: string;
  sourceFindingReason: string;
  canonicalStatement: string;
  approvedSimplifiedWording: string;
  conditionsAndLimitations: string[];
  lessonContexts: {
    lessonId: string;
    topic: string;
    gradeLevel: number;
    curriculumStandard: string;
  }[];
  evidence: {
    referenceId: string | null;
    sourceUrl: string | null;
    sourceSection: string | null;
    supportingEvidence: string | null;
    sourceApproved: boolean;
  };
  lessonAssociations: ClaimAssociation[];
  reviewStatus: ClaimReviewStatus;
  reviewer: string | null;
  reviewDate: string | null;
  version: number;
  contentHash: string;
  reviewNotes: string;
};

export type ReviewLesson = {
  lessonId: string;
  curriculumLessonId: string;
  title: string;
  subject: string;
  curriculumUnit: string;
  gradeLevel: number;
  curriculumStandard: string;
  productionStatus: string;
  catalogStatus: string | null;
  revision: string | null;
  previewUrl: string | null;
  mediaValid: boolean;
  validationErrors: number;
  claimCount: number;
  approvedClaims: number;
  pendingClaims: number;
  rejectedClaims: number;
  staleClaims: number;
  claimApproved: boolean;
  visualReviewed: boolean;
  visualReview: { reviewer: string; timestamp: string; notes: string } | null;
  eligibleForApproval: boolean;
  blockedReasons: string[];
  claims: { claimId: string; claim: string; status: ClaimReviewStatus }[];
};

export type CurriculumReviewDashboard = {
  knowledge: {
    entries: KnowledgeClaim[];
    instructionalStatements: {
      statement: string;
      lessonAssociations: ClaimAssociation[];
    }[];
  };
  report: {
    manifestReconciliation: {
      rendered: number;
      authored: number;
      pending: number;
      needsReview: number;
      approved: number;
    };
    sourceFindings: {
      reviewOccurrences: number;
      infoOccurrences: number;
      errors: number;
      duplicateReviewOccurrences: number;
    };
    claims: {
      totalOccurrences: number;
      uniqueScientificClaims: number;
      duplicateOccurrences: number;
      instructionalStatements: number;
      reusedApprovals: number;
      claimsWithoutUrl: number;
      claimsWithoutSupportingEvidence: number;
      reusedApprovalOccurrences: number;
      statuses: Record<ClaimReviewStatus, number>;
      pendingHumanReviews: number;
      potentialReductionInRepeatedReviews: number;
      byType: Record<string, number>;
    };
    lessonReadiness: ReviewLesson[];
    productionCandidates: {
      lessonId: string;
      title: string;
      subject: string;
      curriculumUnit: string;
      gradeLevel: number;
      curriculumStandard: string;
      productionStatus: string;
      previewUrl: string;
      durationSeconds: number | null;
      technicalErrors: number;
      reviewFindings: number;
      uncheckedFindings: number;
    }[];
    lessonsEligibleForApproval: string[];
    lessonsBlockedFromApproval: { lessonId: string; reasons: string[] }[];
  };
  history: {
    event: string;
    claimId: string | null;
    lessonId: string | null;
    previousStatus: ClaimReviewStatus | null;
    newStatus: ClaimReviewStatus | null;
    reviewer: string;
    timestamp: string;
    contentVersion: number | null;
    contentHash: string | null;
    revision: string | null;
    notes: string;
  }[];
};
