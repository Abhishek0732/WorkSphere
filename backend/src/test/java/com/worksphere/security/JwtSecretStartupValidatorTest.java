package com.worksphere.security;

import static org.assertj.core.api.Assertions.assertThatCode;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import org.junit.jupiter.api.Test;
import org.springframework.mock.env.MockEnvironment;

class JwtSecretStartupValidatorTest {

    @Test
    void validateSecret_allowsFallbackSecretInDevAndTestProfiles() {
        MockEnvironment devEnv = new MockEnvironment().withProperty("dummy", "1");
        JwtProperties fallbackProps = new JwtProperties(JwtSecretStartupValidator.DEV_DEFAULT_SECRET, 900_000L, 604_800_000L);

        assertThatCode(() -> new JwtSecretStartupValidator(devEnv, fallbackProps).validateSecretForActiveProfiles())
                .doesNotThrowAnyException();

        MockEnvironment testEnv = new MockEnvironment();
        testEnv.setActiveProfiles("test");
        assertThatCode(() -> new JwtSecretStartupValidator(testEnv, fallbackProps).validateSecretForActiveProfiles())
                .doesNotThrowAnyException();
    }

    @Test
    void validateSecret_rejectsFallbackOrBlankSecretInProdProfile() {
        MockEnvironment prodEnv = new MockEnvironment();
        prodEnv.setActiveProfiles("prod");

        JwtProperties fallbackProps = new JwtProperties(JwtSecretStartupValidator.DEV_DEFAULT_SECRET, 900_000L, 604_800_000L);
        assertThatThrownBy(() -> new JwtSecretStartupValidator(prodEnv, fallbackProps).validateSecretForActiveProfiles())
                .isInstanceOf(IllegalStateException.class)
                .hasMessageContaining("JWT_SECRET");

        JwtProperties blankProps = new JwtProperties("   ", 900_000L, 604_800_000L);
        assertThatThrownBy(() -> new JwtSecretStartupValidator(prodEnv, blankProps).validateSecretForActiveProfiles())
                .isInstanceOf(IllegalStateException.class);
    }

    @Test
    void validateSecret_allowsCustomStrongSecretInProdProfile() {
        MockEnvironment prodEnv = new MockEnvironment();
        prodEnv.setActiveProfiles("prod");

        JwtProperties strongProps = new JwtProperties(
                "my-production-super-strong-256-bit-random-signing-secret-value-1234",
                900_000L,
                604_800_000L
        );
        assertThatCode(() -> new JwtSecretStartupValidator(prodEnv, strongProps).validateSecretForActiveProfiles())
                .doesNotThrowAnyException();
    }
}
