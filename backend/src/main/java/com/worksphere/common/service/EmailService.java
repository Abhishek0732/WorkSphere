package com.worksphere.common.service;

import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.NestedExceptionUtils;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.stereotype.Service;
import org.springframework.util.StringUtils;

/**
 * Dispatches transactional auth emails (verification & password reset) over SMTP when configured,
 * with a non-failing fallback when running without an SMTP server.
 */
@Slf4j
@Service
public class EmailService {

    @Autowired(required = false)
    private JavaMailSender mailSender;

    @Value("${spring.mail.host:}")
    private String mailHost;

    @Value("${app.mail.from:no-reply@worksphere.io}")
    private String fromAddress;

    @Value("${app.mail.frontend-url:http://localhost:5173}")
    private String frontendUrl;

    public void sendVerificationEmail(String toEmail, String recipientName, String rawToken) {
        String link = buildFrontendLink("/verify-email", rawToken);
        String name = StringUtils.hasText(recipientName) ? recipientName.trim() : "there";
        String subject = "Verify your WorkSphere email address";
        String body = """
                Hi %s,

                Welcome to WorkSphere! Please verify your email address by opening the link below:

                %s

                This link expires in 24 hours. If you did not create a WorkSphere account, you can safely ignore this message.

                — WorkSphere Team
                """.formatted(name, link);

        dispatchOrLog(toEmail, subject, body, "verification");
    }

    public void sendPasswordResetEmail(String toEmail, String recipientName, String rawToken) {
        String link = buildFrontendLink("/reset-password", rawToken);
        String name = StringUtils.hasText(recipientName) ? recipientName.trim() : "there";
        String subject = "Reset your WorkSphere password";
        String body = """
                Hi %s,

                We received a request to reset your WorkSphere password. Open the link below to set a new password:

                %s

                This link expires in 30 minutes. If you did not request this, you can safely ignore this email.

                — WorkSphere Team
                """.formatted(name, link);

        dispatchOrLog(toEmail, subject, body, "password reset");
    }

    private String buildFrontendLink(String path, String rawToken) {
        String base = StringUtils.hasText(frontendUrl) ? frontendUrl.trim().replaceAll("/+$", "") : "http://localhost:5173";
        return base + path + "?token=" + URLEncoder.encode(rawToken, StandardCharsets.UTF_8);
    }

    private void dispatchOrLog(String toEmail, String subject, String body, String purpose) {
        if (mailSender != null && StringUtils.hasText(mailHost)) {
            try {
                SimpleMailMessage msg = new SimpleMailMessage();
                if (StringUtils.hasText(fromAddress)) {
                    msg.setFrom(fromAddress.trim());
                }
                msg.setTo(toEmail);
                msg.setSubject(subject);
                msg.setText(body);
                mailSender.send(msg);
                log.info("Sent {} email to {}", purpose, toEmail);
                return;
            } catch (Exception ex) {
                Throwable root = NestedExceptionUtils.getMostSpecificCause(ex);
                log.error("Failed to send {} email to {}: {} (cause: {})", purpose, toEmail, ex.getMessage(), root.getMessage(), ex);
                return;
            }
        }
        log.info("SMTP disabled (MAIL_HOST not configured); generated {} email for {}", purpose, toEmail);
    }
}
