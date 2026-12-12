package com.worksphere.common.service;

import static org.assertj.core.api.Assertions.assertThatCode;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.worksphere.common.exception.TooManyRequestsException;
import java.time.Duration;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;

class RateLimitServiceTest {

    @Test
    void enforce_blocksRequestsBeyondWindowQuota() {
        RateLimitService service = new RateLimitService();
        ReflectionTestUtils.setField(service, "redisEnabled", false);

        assertThatCode(() -> service.enforce("auth:login:ip:1.2.3.4", 2, Duration.ofMinutes(1), "Too fast"))
                .doesNotThrowAnyException();
        assertThatCode(() -> service.enforce("auth:login:ip:1.2.3.4", 2, Duration.ofMinutes(1), "Too fast"))
                .doesNotThrowAnyException();

        assertThatThrownBy(() -> service.enforce("auth:login:ip:1.2.3.4", 2, Duration.ofMinutes(1), "Too fast"))
                .isInstanceOf(TooManyRequestsException.class)
                .hasMessage("Too fast");
    }
}
