package com.mlb.portfolio;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.mlb.portfolio.model.ContactMessage;
import com.mlb.portfolio.model.ContactMessage.InboxStatus;
import com.mlb.portfolio.model.ContactMessage.NotificationStatus;
import com.mlb.portfolio.model.Project;
import com.mlb.portfolio.repository.ContactMessageRepository;
import com.mlb.portfolio.repository.ContactQueueRepository;
import com.mlb.portfolio.repository.ProjectRepository;
import com.mlb.portfolio.service.AdminContentService;
import com.mlb.portfolio.service.ReplyMailer;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import static org.mockito.Mockito.verify;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.web.server.ResponseStatusException;

import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
@AutoConfigureMockMvc
@EnabledIfEnvironmentVariable(named = "MLB_INTEGRATION_TESTS", matches = "true")
class PortfolioIntegrationTest {
    private static final String PASSWORD = UUID.randomUUID().toString();

    @DynamicPropertySource
    static void settings(DynamicPropertyRegistry properties) {
        String database = "portfolio_test_" + UUID.randomUUID().toString().replace("-", "");
        properties.add("spring.data.mongodb.uri", () -> "mongodb://localhost:27017/" + database + "?replicaSet=rs0");
        String hash = new BCryptPasswordEncoder(12).encode(PASSWORD);
        properties.add("mlb.security.admin-password-hash", () -> hash);
        properties.add("mlb.security.admin-username", () -> "integration-owner");
        properties.add("mlb.seed.enabled", () -> "false");
        properties.add("mlb.mail.enabled", () -> "false");
    }

    @MockitoBean ReplyMailer mailer;
    @Autowired MockMvc mvc;
    @Autowired ObjectMapper json;
    @Autowired ContactMessageRepository messages;
    @Autowired ContactQueueRepository queue;
    @Autowired ProjectRepository projects;
    @Autowired AdminContentService admin;

    @Test
    void visitorReceiptCanBeFoundAndArchivedByTheOwner() throws Exception {
        String body = mvc.perform(post("/api/v1/contact").contentType(MediaType.APPLICATION_JSON)
            .content("""
                {"name":"QA Visitor","email":"qa@example.com","subject":"Project inquiry",
                 "message":"Please share the project details.","privacyAccepted":true}
                """)).andExpect(status().isAccepted()).andReturn().getResponse().getContentAsString();
        String reference = json.readTree(body).required("referenceId").asText();
        String login = mvc.perform(post("/api/v1/auth/login").contentType(MediaType.APPLICATION_JSON)
            .content(json.writeValueAsString(java.util.Map.of("username", "integration-owner", "password", PASSWORD))))
            .andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
        String bearer = "Bearer " + json.readTree(login).required("token").asText();
        String inbox = mvc.perform(get("/api/v1/admin/messages").header("Authorization", bearer))
            .andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
        JsonNode item = json.readTree(inbox).required("content").findParents("referenceId").stream()
            .filter(row -> reference.equals(row.path("referenceId").asText())).findFirst().orElseThrow();
        String id = item.required("id").asText();
        String key = UUID.randomUUID().toString();
        String route = "/api/v1/admin/messages/" + id + "/replies/" + key;
        String draft = "{\"text\":\"Thanks for asking.\"}";
        mvc.perform(put(route).contentType(MediaType.APPLICATION_JSON).content(draft)).andExpect(status().is4xxClientError());
        mvc.perform(put(route).header("Authorization", bearer).contentType(MediaType.APPLICATION_JSON)
            .content("{\"text\":\" \"}")).andExpect(status().isBadRequest());
        for (int attempt = 0; attempt < 2; attempt++) {
            mvc.perform(put(route).header("Authorization", bearer).contentType(MediaType.APPLICATION_JSON).content(draft))
                .andExpect(status().isOk()).andExpect(jsonPath("$.acceptedAt").isNotEmpty());
        }
        verify(mailer).send("qa@example.com", "Re: Project inquiry", "Thanks for asking.", "portfolio/" + id + "/" + key);
        assertEquals(1, messages.findById(id).orElseThrow().getReplies().size());
        mvc.perform(put(route).header("Authorization", bearer).contentType(MediaType.APPLICATION_JSON)
            .content("{\"text\":\"Different reply\"}")).andExpect(status().isConflict());
        mvc.perform(patch("/api/v1/admin/messages/" + id).header("Authorization", bearer)
            .contentType(MediaType.APPLICATION_JSON).content("{\"inboxStatus\":\"ARCHIVED\"}"))
            .andExpect(status().isOk()).andExpect(jsonPath("$.inboxStatus").value("ARCHIVED"));
        assertEquals(InboxStatus.ARCHIVED, messages.findById(id).orElseThrow().getInboxStatus());
    }

    @Test
    void finalExpiredDeliveryCanBeRetriedWithoutLosingInboxChanges() {
        Instant now = Instant.parse("2020-01-01T00:00:00Z");
        ContactMessage entry = new ContactMessage(UUID.randomUUID().toString(), "Visitor", "qa@example.com",
            "Queue test", "Hello", now, Instant.now().plusSeconds(3600));
        entry.setNotificationAttempts(4);
        messages.save(entry);
        ContactMessage stale = queue.claimNext(now).orElseThrow();
        Instant later = now.plusSeconds(125);
        queue.expireExhaustedClaims(later);
        assertEquals(NotificationStatus.FAILED, messages.findById(entry.getId()).orElseThrow().getNotificationStatus());
        queue.retryFailed(entry.getId(), later).orElseThrow();
        ContactMessage fresh = queue.claimNext(later).orElseThrow();
        queue.changeInboxStatus(entry.getId(), InboxStatus.ARCHIVED, later).orElseThrow();
        assertFalse(queue.finish(stale, NotificationStatus.FAILED, null));
        assertTrue(queue.finish(fresh, NotificationStatus.SENT, null));
        ContactMessage saved = messages.findById(entry.getId()).orElseThrow();
        assertEquals(InboxStatus.ARCHIVED, saved.getInboxStatus());
        assertEquals(NotificationStatus.SENT, saved.getNotificationStatus());
    }

    @Test
    void projectOrderIsCommittedTogether() {
        Project first = new Project();
        first.setSlug("first");
        first.setSortOrder(7);
        Project second = new Project();
        second.setSlug("second");
        second.setSortOrder(13);
        projects.saveAll(List.of(first, second));
        assertThrows(ResponseStatusException.class, () -> admin.reorder(List.of(first.getId(), "missing")));
        assertEquals(7, projects.findById(first.getId()).orElseThrow().getSortOrder());
        admin.reorder(List.of(second.getId(), first.getId()));
        assertEquals(10, projects.findById(second.getId()).orElseThrow().getSortOrder());
        assertEquals(20, projects.findById(first.getId()).orElseThrow().getSortOrder());
    }
}
