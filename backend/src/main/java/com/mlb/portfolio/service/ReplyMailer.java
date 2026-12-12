package com.mlb.portfolio.service;

import java.time.Duration;
import java.util.List;
import java.util.Map;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;
import org.springframework.web.server.ResponseStatusException;

@Component
public class ReplyMailer {
    private final RestClient client;
    private final String key;
    private final String from;

    @Autowired
    public ReplyMailer(@Value("${mlb.replies.api-key:}") String key, @Value("${mlb.replies.from:}") String from) {
        this(key, from, createClient());
    }

    ReplyMailer(String key, String from, RestClient client) {
        this.key = key.trim();
        this.from = from.trim();
        this.client = client;
        org.slf4j.LoggerFactory.getLogger(ReplyMailer.class).info("Inbox reply provider configured: {}", !this.key.isBlank() && !this.from.isBlank());
    }

    private static RestClient createClient() {
        var factory = new SimpleClientHttpRequestFactory();
        factory.setConnectTimeout(Duration.ofSeconds(3));
        factory.setReadTimeout(Duration.ofSeconds(7));
        return RestClient.builder().requestFactory(factory).baseUrl("https://api.resend.com").build();
    }

    public void requireConfigured() {
        if (key.isBlank() || from.isBlank()) {
            throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE,
                "Set RESEND_API_KEY and RESEND_FROM on the backend to enable replies.");
        }
    }

    public void send(String recipient, String subject, String text, String requestKey) {
        try {
            var receipt = client.post().uri("/emails")
                .headers(headers -> headers.setBearerAuth(key))
                .header("Idempotency-Key", requestKey)
                .contentType(MediaType.APPLICATION_JSON)
                .body(Map.of("from", from, "to", List.of(recipient), "subject", subject, "text", text))
                .retrieve().body(Receipt.class);
            if (receipt != null && receipt.id() != null && !receipt.id().isBlank()) return;
        } catch (RestClientException ex) {
            throw unavailable();
        }
        throw unavailable();
    }

    private ResponseStatusException unavailable() {
        return new ResponseStatusException(HttpStatus.BAD_GATEWAY,
            "Resend did not confirm this reply. Check the sending settings or retry this same reply.");
    }

    private record Receipt(String id) {}
}
