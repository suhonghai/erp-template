package com.suesea.erp.repository;

import com.suesea.erp.domain.user.ProfileChangeRequest;
import com.suesea.erp.dto.ProfileReviewSummaryResponse;
import java.util.List;

/**
 * Query-side repository for admin-facing profile review summaries.
 */
public interface ProfileReviewQueryRepository {
    List<ProfileReviewSummaryResponse> getProfileReviewSummaries(List<ProfileChangeRequest> requests);
}
