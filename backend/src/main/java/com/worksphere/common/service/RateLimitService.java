package com.worksphere.common.service;

import com.worksphere.common.exception.TooManyRequestsException;
import java.time.Duration;
import java.util.ArrayDeque;
import java.util.Deque;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import lombok.NoArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.stereotype.Service;

/**
 * Shared Redis-backed rate limiter with automatic in-memory fallback when Redis is disabled or unavailable.
 */
@Slf4j
@Service
@NoArgsConstructor
public class RateLimitService {

    private static final String KEY_PREFIX = "worksphere:rl:";

    @Autowired(required = false)
    private StringRedisTemplate redisTemplate;

    @Value("${app.redis.enabled:true}")
    private boolean redisEnabled = true;

    private final Map<String, Deque<Long>> localWindows = new ConcurrentHashMap<>();

    public void enforce(String bucketKey, int maxRequests, Duration window, String errorMessage) {
        if (maxRequests <= 0 || window == null || window.isZero() || window.isNegative()) {
            return;
        }
        if (redisEnabled && redisTemplate != null) {
            try {
                enforceViaRedis(bucketKey, maxRequests, window, errorMessage);
                return;
            } catch (TooManyRequestsException ex) {
                throw ex;
            } catch (Exception ex) {
                log.debug("Redis rate-limit unavailable ({}); falling back to local memory window", ex.getMessage());
            }
        }
        enforceLocally(bucketKey, maxRequests, window.toMillis(), errorMessage);
    }

    private void enforceViaRedis(String bucketKey, int maxRequests, Duration window, String errorMessage) {
        String redisKey = KEY_PREFIX + bucketKey;
        Long count = redisTemplate.opsForValue().increment(redisKey);
        if (count != null && count == 1L) {
            redisTemplate.expire(redisKey, window);
        }
        if (count != null && count > maxRequests) {
            throw new TooManyRequestsException(errorMessage);
        }
    }

    private void enforceLocally(String bucketKey, int maxRequests, long windowMs, String errorMessage) {
        long now = System.currentTimeMillis();
        Deque<Long> timestamps = localWindows.computeIfAbsent(bucketKey, k -> new ArrayDeque<>());
        synchronized (timestamps) {
            while (!timestamps.isEmpty() && now - timestamps.peekFirst() > windowMs) {
                timestamps.pollFirst();
            }
            if (timestamps.size() >= maxRequests) {
                throw new TooManyRequestsException(errorMessage);
            }
            timestamps.addLast(now);
        }
    }
}
