package com.mlb.portfolio.service;

import org.junit.jupiter.api.Test;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.web.client.RestClient;
import org.springframework.web.server.ResponseStatusException;

import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.*;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess;

class ReplyMailerTest {
    @Test
    void sendsPlainTextWithStableProviderKeyAndRequiresConfirmation() {
        var builder = RestClient.builder().baseUrl("https://api.resend.com");
        var mock = MockRestServiceServer.bindTo(builder).build();
        var mailer = new ReplyMailer("test-key", "owner@example.test", builder.build());
        mock.expect(requestTo("https://api.resend.com/emails")).andExpect(method(HttpMethod.POST))
            .andExpect(header("Authorization", "Bearer test-key")).andExpect(header("Idempotency-Key", "reply-1"))
            .andExpect(jsonPath("$.to[0]").value("visitor@example.test")).andExpect(jsonPath("$.from").value("owner@example.test"))
            .andExpect(jsonPath("$.subject").value("Re: Question")).andExpect(jsonPath("$.text").value("Thanks!"))
            .andRespond(withSuccess("{\"id\":\"receipt\"}", MediaType.APPLICATION_JSON));
        mock.expect(requestTo("https://api.resend.com/emails")).andRespond(withSuccess("{}", MediaType.APPLICATION_JSON));
        mailer.send("visitor@example.test", "Re: Question", "Thanks!", "reply-1");
        assertThrows(ResponseStatusException.class, () -> mailer.send("visitor@example.test", "Re: Question", "Hello", "reply-2"));
        mock.verify();
    }
}
