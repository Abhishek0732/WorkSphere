package com.worksphere.security;

import jakarta.annotation.PostConstruct;
import java.util.Arrays;
import java.util.Locale;
import java.util.Set;
import lombok.RequiredArgsConstructor;
import org.springframework.core.env.Environment;
import org.springframework.stereotype.Component;
import org.springframework.util.StringUtils;

/**
 * Prevents non-development profiles from booting with the committed fallback JWT secret or an empty secret.
 */
@Component
@RequiredArgsConstructor
public class JwtSecretStartupValidator {

    public static final String DEV_DEFAULT_SECRET =
            "d29ya3NwaGVyZS1kZXYtand0LXNlY3JldC1rZXktbXVzdC1iZS1hdC1sZWFzdC0yNTYtYml0cy1sb25n";
    private static final Set<String> SAFE_DEV_PROFILES = Set.of("dev", "local", "test", "default");

    private final Environment environment;
    private final JwtProperties jwtProperties;

    @PostConstruct
    public void validateSecretForActiveProfiles() {
        String[] profiles = environment.getActiveProfiles();
        boolean nonDevProfileActive = profiles.length > 0
                && Arrays.stream(profiles)
                        .anyMatch(profile -> !SAFE_DEV_PROFILES.contains(profile.toLowerCase(Locale.ROOT)));
        if (!nonDevProfileActive) {
            return;
        }

        String secret = jwtProperties.secret();
        if (!StringUtils.hasText(secret) || DEV_DEFAULT_SECRET.equals(secret.trim())) {
            throw new IllegalStateException(
                    "JWT_SECRET must be set to a strong non-default value when running non-dev profile(s): "
                            + Arrays.toString(profiles));
        }
    }
}
