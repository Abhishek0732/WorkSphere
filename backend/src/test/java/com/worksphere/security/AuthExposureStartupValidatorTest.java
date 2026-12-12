package com.worksphere.security;

import static org.assertj.core.api.Assertions.assertThatCode;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import org.junit.jupiter.api.Test;
import org.springframework.mock.env.MockEnvironment;

class AuthExposureStartupValidatorTest {

    @Test
    void validate_allowsExposedResetTokenInDevOrTestProfiles() {
        MockEnvironment devEnv = new MockEnvironment();
        assertThatCode(() -> new AuthExposureStartupValidator(devEnv, true).validateForActiveProfiles())
                .doesNotThrowAnyException();

        MockEnvironment testEnv = new MockEnvironment();
        testEnv.setActiveProfiles("test");
        assertThatCode(() -> new AuthExposureStartupValidator(testEnv, true).validateForActiveProfiles())
                .doesNotThrowAnyException();
    }

    @Test
    void validate_rejectsExposedResetTokenInProdProfile() {
        MockEnvironment prodEnv = new MockEnvironment();
        prodEnv.setActiveProfiles("prod");

        assertThatThrownBy(() -> new AuthExposureStartupValidator(prodEnv, true).validateForActiveProfiles())
                .isInstanceOf(IllegalStateException.class)
                .hasMessageContaining("DEV_EXPOSE_RESET_TOKEN");

        assertThatCode(() -> new AuthExposureStartupValidator(prodEnv, false).validateForActiveProfiles())
                .doesNotThrowAnyException();
    }
}
