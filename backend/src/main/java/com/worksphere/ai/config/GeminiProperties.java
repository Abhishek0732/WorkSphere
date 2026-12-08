package com.worksphere.ai.config;

import org.springframework.boot.context.properties.ConfigurationProperties;

/**
 * Configuration properties for Gemini AI Assistant integration.
 */
@ConfigurationProperties(prefix = "app.ai")
public record GeminiProperties(
        boolean enabled,
        String apiKey,
        String model,
        String baseUrl,
        int maxToolRounds,
        int timeoutMs
) {
}
