package com.worksphere.security;

import jakarta.annotation.PostConstruct;
import java.util.Arrays;
import java.util.Locale;
import java.util.Set;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.env.Environment;
import org.springframework.stereotype.Component;

/**
 * Ensures dev-only password reset token exposure cannot be enabled in non-development profiles.
 */
@Component
public class AuthExposureStartupValidator {

    private static final Set<String> SAFE_DEV_PROFILES = Set.of("dev", "local", "test", "default");

    private final Environment environment;
    private final boolean exposeDevResetToken;

    @Autowired
    public AuthExposureStartupValidator(
            Environment environment,
            @Value("${app.auth.expose-dev-reset-token:false}") boolean exposeDevResetToken) {
        this.environment = environment;
        this.exposeDevResetToken = exposeDevResetToken;
    }

    @PostConstruct
    public void validateForActiveProfiles() {
        String[] profiles = environment.getActiveProfiles();
        boolean nonDevProfileActive = profiles.length > 0
                && Arrays.stream(profiles)
                        .anyMatch(profile -> !SAFE_DEV_PROFILES.contains(profile.toLowerCase(Locale.ROOT)));
        if (nonDevProfileActive && exposeDevResetToken) {
            throw new IllegalStateException(
                    "DEV_EXPOSE_RESET_TOKEN must be false in non-dev profile(s): " + Arrays.toString(profiles));
        }
    }
}
