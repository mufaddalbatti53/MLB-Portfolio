package com.mlb.portfolio.repository;

import com.mlb.portfolio.model.ContactMessage;
import com.mlb.portfolio.model.ContactMessage.NotificationStatus;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.Optional;
import org.springframework.data.domain.Sort;
import org.springframework.data.mongodb.core.FindAndModifyOptions;
import org.springframework.data.mongodb.core.MongoTemplate;
import org.springframework.data.mongodb.core.query.Criteria;
import org.springframework.data.mongodb.core.query.Query;
import org.springframework.data.mongodb.core.query.Update;
import org.springframework.stereotype.Repository;

@Repository
public class MongoContactQueueRepository implements ContactQueueRepository {
    private final MongoTemplate mongo;
    public MongoContactQueueRepository(MongoTemplate mongo) { this.mongo = mongo; }

    @Override
    public void expireExhaustedClaims(Instant now) {
        Criteria expired = Criteria.where("notificationStatus").is(NotificationStatus.PROCESSING)
            .and("notificationLeaseUntil").lte(now).and("notificationAttempts").gte(MAX_ATTEMPTS);
        mongo.updateMulti(Query.query(expired), new Update().set("notificationStatus", NotificationStatus.FAILED)
            .unset("nextNotificationAt").unset("notificationLeaseUntil"), ContactMessage.class);
    }

    @Override
    public boolean finish(ContactMessage claim, NotificationStatus status, Instant retryAt) {
        Criteria owner = Criteria.where("id").is(claim.getId())
            .and("notificationStatus").is(NotificationStatus.PROCESSING)
            .and("notificationLeaseUntil").is(claim.getNotificationLeaseUntil())
            .and("notificationAttempts").is(claim.getNotificationAttempts());
        Update update = new Update().set("notificationStatus", status).unset("notificationLeaseUntil");
        if (retryAt == null) update.unset("nextNotificationAt");
        else update.set("nextNotificationAt", retryAt);
        return mongo.updateFirst(Query.query(owner), update, ContactMessage.class).getModifiedCount() == 1;
    }

    @Override
    public Optional<ContactMessage> changeInboxStatus(String id, ContactMessage.InboxStatus status, Instant now) {
        return updateMessage(Criteria.where("id").is(id), new Update().set("inboxStatus", status).set("reviewedAt", now));
    }

    @Override
    public Optional<ContactMessage> retryFailed(String id, Instant now) {
        Criteria failed = Criteria.where("id").is(id).and("notificationStatus").is(NotificationStatus.FAILED);
        return updateMessage(failed, new Update().set("notificationStatus", NotificationStatus.PENDING)
            .set("notificationAttempts", 0).set("nextNotificationAt", now).unset("notificationLeaseUntil"));
    }

    private Optional<ContactMessage> updateMessage(Criteria criteria, Update update) {
        return Optional.ofNullable(mongo.findAndModify(Query.query(criteria), update,
            FindAndModifyOptions.options().returnNew(true), ContactMessage.class));
    }

    @Override
    public Optional<ContactMessage> claimNext(Instant now) {
        Criteria due = new Criteria().orOperator(
            new Criteria().andOperator(
                Criteria.where("notificationStatus").in(NotificationStatus.PENDING, NotificationStatus.FAILED),
                Criteria.where("nextNotificationAt").lte(now)),
            new Criteria().andOperator(
                Criteria.where("notificationStatus").is(NotificationStatus.PROCESSING),
                Criteria.where("notificationLeaseUntil").lte(now)));
        Query query = new Query(new Criteria().andOperator(
            due, Criteria.where("notificationAttempts").lt(MAX_ATTEMPTS)))
            .with(Sort.by(Sort.Direction.ASC, "createdAt"));
        Update update = new Update()
            .set("notificationStatus", NotificationStatus.PROCESSING)
            .set("notificationLeaseUntil", now.plus(2, ChronoUnit.MINUTES))
            .inc("notificationAttempts", 1);
        return Optional.ofNullable(mongo.findAndModify(query, update,
            FindAndModifyOptions.options().returnNew(true), ContactMessage.class));
    }
}

