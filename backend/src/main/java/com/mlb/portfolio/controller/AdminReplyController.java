package com.mlb.portfolio.controller;

import com.mlb.portfolio.model.ContactMessage;
import com.mlb.portfolio.model.ContactMessage.Reply;
import com.mlb.portfolio.service.ReplyMailer;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import java.time.Duration;
import java.time.Instant;
import java.util.UUID;
import org.springframework.data.mongodb.core.MongoTemplate;
import org.springframework.data.mongodb.core.query.Criteria;
import org.springframework.data.mongodb.core.query.Query;
import org.springframework.data.mongodb.core.query.Update;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/v1/admin/messages")
public class AdminReplyController {
    private final MongoTemplate mongo;
    private final ReplyMailer mailer;

    public AdminReplyController(MongoTemplate mongo, ReplyMailer mailer) {
        this.mongo = mongo;
        this.mailer = mailer;
    }

    public record Draft(@NotBlank @Size(max=5000) String text) {}

    @PutMapping("/{id}/replies/{key}")
    public Reply send(@PathVariable String id, @PathVariable UUID key, @Valid @RequestBody Draft draft) {
        String token = key.toString();
        String text = draft.text().strip();
        ContactMessage message = requireMessage(id);
        Reply reply = find(message, token);
        if (reply == null) {
            mailer.requireConfigured();
            var pending = new Reply(token, text, Instant.now(), null);
            var unique = Criteria.where("id").is(id).and("replies.key").ne(token);
            long claimed = mongo.updateFirst(Query.query(unique), new Update().push("replies", pending), ContactMessage.class).getModifiedCount();
            reply = claimed == 1 ? pending : find(requireMessage(id), token);
        }
        if (reply == null || !reply.text().equals(text)) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "This reply already has different text.");
        }
        if (reply.acceptedAt() != null) return reply;
        if (reply.createdAt().plus(Duration.ofHours(23)).isBefore(Instant.now())) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Check this reply in Resend before starting a new reply.");
        }
        mailer.requireConfigured();
        String subject = message.getSubject() == null || message.getSubject().isBlank()
            ? "Portfolio enquiry" : message.getSubject().replaceAll("[\\r\\n]+", " ");
        mailer.send(message.getEmail(), "Re: " + subject, reply.text(), "portfolio/" + id + "/" + token);
        Instant now = Instant.now();
        var match = Criteria.where("id").is(id).and("replies.key").is(token);
        mongo.updateFirst(Query.query(match), new Update().set("replies.$.acceptedAt", now), ContactMessage.class);
        return new Reply(token, text, reply.createdAt(), now);
    }

    private Reply find(ContactMessage message, String key) {
        return message.getReplies().stream().filter(reply -> key.equals(reply.key())).findFirst().orElse(null);
    }

    private ContactMessage requireMessage(String id) {
        var message = mongo.findById(id, ContactMessage.class);
        if (message == null) throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Inbox message no longer exists.");
        return message;
    }
}
