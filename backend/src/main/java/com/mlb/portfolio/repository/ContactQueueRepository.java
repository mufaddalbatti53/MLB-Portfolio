package com.mlb.portfolio.repository;

import com.mlb.portfolio.model.ContactMessage;
import java.time.Instant;
import java.util.Optional;

public interface ContactQueueRepository {
    int MAX_ATTEMPTS = 5;
    void expireExhaustedClaims(Instant now);
    boolean finish(ContactMessage claim, ContactMessage.NotificationStatus status, Instant retryAt);
    Optional<ContactMessage> changeInboxStatus(String id, ContactMessage.InboxStatus status, Instant now);
    Optional<ContactMessage> retryFailed(String id, Instant now);
    Optional<ContactMessage> claimNext(Instant now);
}

