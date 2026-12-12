package com.worksphere.common.service;

import static org.assertj.core.api.Assertions.assertThatCode;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.worksphere.common.exception.TooManyRequestsException;
import java.time.Duration;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.data.redis.core.script.RedisScript;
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

    @Test
    @SuppressWarnings("unchecked")
    void enforce_usesAtomicRedisScriptWhenEnabled() {
        RateLimitService service = new RateLimitService();
        StringRedisTemplate redisTemplate = mock(StringRedisTemplate.class);
        ReflectionTestUtils.setField(service, "redisEnabled", true);
        ReflectionTestUtils.setField(service, "redisTemplate", redisTemplate);

        when(redisTemplate.execute(any(RedisScript.class), eq(List.of("worksphere:rl:ai:user-1")), eq("60000")))
                .thenReturn(1L)
                .thenReturn(2L);

        assertThatCode(() -> service.enforce("ai:user-1", 1, Duration.ofMinutes(1), "Rate limit"))
                .doesNotThrowAnyException();

        assertThatThrownBy(() -> service.enforce("ai:user-1", 1, Duration.ofMinutes(1), "Rate limit"))
                .isInstanceOf(TooManyRequestsException.class)
                .hasMessage("Rate limit");

        verify(redisTemplate, org.mockito.Mockito.times(2))
                .execute(any(RedisScript.class), eq(List.of("worksphere:rl:ai:user-1")), eq("60000"));
    }
}
